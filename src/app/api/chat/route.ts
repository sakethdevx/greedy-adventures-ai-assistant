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
const MAX_ASSISTANT_TEXT = 4000;
/** Whole request, tool outputs included (cards send their data back with the history). */
const MAX_BODY_CHARS = 120_000;
/** Only the most recent turns reach the model: keeps each request inside the token budget. */
const MAX_MODEL_MESSAGES = 12;

const BodySchema = z.object({ messages: z.array(z.unknown()).min(1).max(MAX_MESSAGES) });

const json = (status: number, error: string, message: string) =>
  Response.json({ error, message }, { status });

export async function POST(request: Request) {
  const limited = rateLimit(`chat:${clientIp(request)}`, { limit: 20, windowMs: 60_000 });
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);
  // A global ceiling on top of the per-IP one, to protect the free model quota.
  const global = rateLimit("chat:global", { limit: 120, windowMs: 60_000 });
  if (!global.ok) return tooManyRequests(global.retryAfterSec);

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_CHARS)
      return json(413, "too_large", "That conversation is too long.");
    body = JSON.parse(raw);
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
    const cap = m.role === "user" ? MAX_USER_TEXT : MAX_ASSISTANT_TEXT;
    for (const part of m.parts) {
      if (part.type === "text" && part.text.length > cap) {
        return json(400, "too_long", `Please keep each message under ${MAX_USER_TEXT} characters.`);
      }
    }
  }

  // Keep the latest turns, starting at a user message so no tool call loses its context.
  let recent = messages.slice(-MAX_MODEL_MESSAGES);
  const firstUser = recent.findIndex((m) => m.role === "user");
  if (firstUser > 0) recent = recent.slice(firstUser);

  const result = streamText({
    model: getChatModel(),
    instructions: buildInstructions(),
    messages: await convertToModelMessages(recent, { tools }),
    tools,
    // Low temperature and one tool at a time keep tool calls well-formed.
    temperature: 0.2,
    providerOptions: { groq: { parallelToolCalls: false } },
    // Bounds each request's token estimate against the free tier's tokens-per-minute limit.
    maxOutputTokens: 700,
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
