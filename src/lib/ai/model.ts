import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import type {
  LanguageModelV4,
  LanguageModelV4Middleware,
  LanguageModelV4StreamPart,
} from "@ai-sdk/provider";
import { defaultSettingsMiddleware, wrapLanguageModel } from "ai";

/**
 * Single place that decides which model answers the chat.
 *
 *   AI_MODEL           primary model. "openai/gpt-oss-120b" or "provider:model-id".
 *   AI_FALLBACK_MODEL  optional "provider:model-id". Used for ONE retry when the primary
 *                      hits a rate limit (429), a 5xx, or Groq rejecting a malformed tool call
 *                      (`tool_use_failed` / "tool call validation failed").
 *
 * Supported providers: groq (default when no prefix), google.
 * Unset AI_FALLBACK_MODEL means no fallback and the primary's error propagates as before.
 */

const DEFAULT_PRIMARY = "openai/gpt-oss-120b";

/**
 * Reasoning models spend tokens thinking before they answer, and the Groq free tier allows only
 * a few thousand tokens per minute. Keep thinking minimal; the digest already holds the facts.
 * Each model gets the value its family accepts, so a fallback never inherits a bad setting.
 */
function groqWithDefaults(id: string): LanguageModelV4 {
  const reasoningEffort = /gpt-oss/i.test(id) ? "low" : /qwen/i.test(id) ? "none" : undefined;
  const model = groq(id);
  if (!reasoningEffort) return model;
  return wrapLanguageModel({
    model,
    middleware: defaultSettingsMiddleware({
      settings: { providerOptions: { groq: { reasoningEffort } } },
    }),
  });
}

const PROVIDERS: Record<string, (modelId: string) => LanguageModelV4> = {
  groq: groqWithDefaults,
  google: (id) => google(id),
};

/** "groq:openai/gpt-oss-120b" -> model. A bare id is treated as a Groq model id. */
export function resolveModel(spec: string): LanguageModelV4 {
  const trimmed = spec.trim();
  const colon = trimmed.indexOf(":");
  const providerName = colon === -1 ? "groq" : trimmed.slice(0, colon);
  const modelId = colon === -1 ? trimmed : trimmed.slice(colon + 1);

  const make = PROVIDERS[providerName];
  if (!make || !modelId) {
    throw new Error(
      `Invalid model spec "${spec}". Expected "<provider>:<model-id>" with provider one of: ${Object.keys(PROVIDERS).join(", ")}.`,
    );
  }
  return make(modelId);
}

function safeText(value: unknown): string {
  if (typeof value === "string") return value;
  // Error.message is non-enumerable, so JSON.stringify(new Error("x")) is "{}".
  const message = value instanceof Error ? `${value.name}: ${value.message} ` : "";
  try {
    return message + (JSON.stringify(value) ?? "");
  } catch {
    return message + String(value);
  }
}

/** True for failures where trying a different model is likely to help. */
export function isFallbackWorthy(error: unknown, depth = 0): boolean {
  if (error == null || depth > 3) return false;
  const e = error as { statusCode?: number; cause?: unknown };
  if (typeof e.statusCode === "number" && (e.statusCode === 429 || e.statusCode >= 500)) {
    return true;
  }
  if (
    /tool_use_failed|tool call validation failed|rate[_ ]limit|too many requests/i.test(
      safeText(error),
    )
  ) {
    return true;
  }
  return isFallbackWorthy(e.cause, depth + 1);
}

/** Chunks that carry no model output yet, so we can still switch models after seeing them. */
function isPreamble(part: LanguageModelV4StreamPart): boolean {
  return part.type === "stream-start" || part.type === "response-metadata" || part.type === "raw";
}

export function createFallbackMiddleware(fallback: LanguageModelV4): LanguageModelV4Middleware {
  return {
    specificationVersion: "v4",

    wrapGenerate: async ({ doGenerate, params }) => {
      try {
        return await doGenerate();
      } catch (error) {
        if (!isFallbackWorthy(error)) throw error;
        return fallback.doGenerate(params);
      }
    },

    wrapStream: async ({ doStream, params }) => {
      let primary: Awaited<ReturnType<typeof doStream>>;
      try {
        primary = await doStream();
      } catch (error) {
        if (!isFallbackWorthy(error)) throw error;
        return fallback.doStream(params);
      }

      // Peek until the first chunk that carries output. A retryable error before that point
      // is invisible to the user, so we can swap models cleanly. After that we commit.
      const reader = primary.stream.getReader();
      const buffered: LanguageModelV4StreamPart[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.type === "error" && isFallbackWorthy(value.error)) {
          void reader.cancel().catch(() => undefined);
          return fallback.doStream(params);
        }
        buffered.push(value);
        if (!isPreamble(value)) break;
      }

      const stream = new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          for (const part of buffered) controller.enqueue(part);
        },
        async pull(controller) {
          const { done, value } = await reader.read();
          if (done) controller.close();
          else controller.enqueue(value);
        },
        cancel: (reason) => reader.cancel(reason),
      });
      return { ...primary, stream };
    },
  };
}

export function hasFallbackModel(): boolean {
  return Boolean(process.env.AI_FALLBACK_MODEL?.trim());
}

/** The model to hand to streamText. Wrapped with the fallback only when one is configured. */
export function getChatModel(): LanguageModelV4 {
  const primary = resolveModel(process.env.AI_MODEL?.trim() || DEFAULT_PRIMARY);
  const fallbackSpec = process.env.AI_FALLBACK_MODEL?.trim();
  if (!fallbackSpec) return primary;
  return wrapLanguageModel({
    model: primary,
    middleware: createFallbackMiddleware(resolveModel(fallbackSpec)),
  });
}
