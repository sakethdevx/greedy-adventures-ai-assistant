import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  validateUIMessages,
} from "ai";
import { z } from "zod";
import { getChatModel } from "@/lib/ai/model";
import { buildInstructions } from "@/lib/ai/system-prompt";
import { tools, type ChatMessage } from "@/lib/ai/tools";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

// Streaming responses can run a little long on the free model tier.
export const maxDuration = 30;

const MAX_MESSAGES = 30;
const MAX_USER_TEXT = 1000;

const BodySchema = z.object({ messages: z.array(z.unknown()).min(1).max(MAX_MESSAGES) });

const json = (status: number, error: string, message: string) =>
  Response.json({ error, message }, { status });

export async function POST(request: Request) {
  const limited = rateLimit(`chat:${clientIp(request)}`, { limit: 20, windowMs: 60_000 });
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, "bad_request", "Request body must be JSON.");
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return json(400, "bad_request", "Send between 1 and 30 messages.");

  let messages: ChatMessage[];
  try {
    messages = (await validateUIMessages({
      messages: parsed.data.messages,
      tools,
    })) as ChatMessage[];
  } catch {
    return json(400, "bad_request", "Those messages are not in a format the assistant accepts.");
  }

  // Cap what a person can type; the model never sees an oversized prompt.
  for (const m of messages) {
    if (m.role !== "user") continue;
    for (const part of m.parts) {
      if (part.type === "text" && part.text.length > MAX_USER_TEXT) {
        return json(400, "too_long", `Please keep each message under ${MAX_USER_TEXT} characters.`);
      }
    }
  }

  const result = streamText({
    model: getChatModel(),
    instructions: buildInstructions(),
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    // Low temperature and one tool at a time keep tool calls well-formed.
    temperature: 0.2,
    // gpt-oss reasons before answering: "low" keeps replies fast and inside the free token budget.
    providerOptions: { groq: { parallelToolCalls: false, reasoningEffort: "low" } },
    stopWhen: isStepCount(4),
    maxRetries: 1,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // The model's private reasoning is never sent to the browser.
      sendReasoning: false,
      // Never leak provider internals (keys, request ids) to the browser.
      onError: (error) => {
        console.error("chat stream error:", error);
        return "The assistant is busy right now. Please try again in a moment, or request a call back.";
      },
    }),
  });
}
