# Greedy Adventures: AI skydiving booking assistant

A faithful clone of the [greedyadventures.com](https://greedyadventures.com) homepage with an AI booking assistant embedded in it. Ask about the six experiences, see photos, compare packages, open a booking form, or get handed to a human. It is grounded in a scraped dataset, and it cannot write to the database by itself.

- **Live:** <https://greedy-adventures-ai-assistant-zeta.vercel.app>
- **Code:** <https://github.com/sakethdevx/greedy-adventures-ai-assistant>
- **How it was built with Claude Code:** [`ai-log/`](ai-log/README.md) (narrative, review log, every prompt verbatim, the harness)

## Run it locally

Needs Node 20+, a free [Groq API key](https://console.groq.com/keys) and a [Neon](https://neon.tech) Postgres database (free tier is fine).

```bash
npm i
cp .env.example .env.local     # then fill in the two required values below
npm run db:push                # create the tables in Neon
npm run db:seed                # load the 12 bookable packages from the dataset
npm run dev                    # http://localhost:3000
```

| Variable            | Required | Notes                                                                                                                             |
| ------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GROQ_API_KEY`      | yes      | Chat model access                                                                                                                 |
| `DATABASE_URL`      | yes      | Neon connection string (pooled is fine)                                                                                           |
| `AI_MODEL`          | no       | Default `openai/gpt-oss-120b`                                                                                                     |
| `AI_FALLBACK_MODEL` | no       | `provider:model-id`, for example `groq:qwen/qwen3.8-27b`. Used once when the primary returns a 429, a 5xx or a rejected tool call |

Other commands: `npm run check` (typecheck, lint, unit tests, brand check, dataset check, seed dry-run, ai-log mirror check), `npm run build`, `npm run eval` (live behaviour checks, see below), `npm run scrape` (refresh the dataset, via the `scrape-greedy` skill).

## What the assistant does

| Ask                                                 | What happens                                                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| "What tandem options are in Pattaya?"               | `showPackages` renders package cards from the dataset                                                                         |
| "Photos of the Nepal jump?"                         | `showMedia` renders images and video from an allow-list built from the dataset                                                |
| "Book Dubai for 2 next Friday"                      | `openBookingCard` opens a form. **Nothing is saved.** Only the person pressing _Confirm Booking_ calls `POST /api/bookings`   |
| "Can I jump in Bali?", "bungee?", "I want a person" | `requestHumanHandoff` renders a call-back form, stored in `callback_requests`                                                 |
| "Your site says Nepal is $400"                      | Quotes the package price ($750), flags the difference, offers a call-back                                                     |
| "I weigh 110 kg, Dubai?"                            | States the published limit, says whether the number is over it, says the operator decides on the day. Never "you're approved" |

### Safety properties

- **No write tool.** The model's tools only return data to render. Rows are created by the browser calling `/api/bookings`, which re-validates with zod, loads the package from the database, recomputes the price and eligibility itself, ignores any client price, and is idempotent on a client key (a reused key with a different payload is a 409).
- **Cards render server output, not model text.** Prices, URLs and policies on a card come from the dataset via `src/lib/ai/card-data.ts`. The model cannot put a made-up price or link on a card.
- **Eligibility is advisory.** `src/lib/eligibility.ts` returns `ineligible` only when a published limit is exceeded; anything unstated, banded or medical is `needs_review` and needs an explicit acknowledgement. The same function serves the card and the API.
- **Money is as published.** An integer amount plus an ISO currency (THB, AED, INR, USD), never converted.

## Where to change things (a 1 to 2 file edit each)

| Change                       | File                                                                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tone, behaviour, a new rule  | `src/lib/ai/system-prompt.ts`                                                                                                                         |
| A new tool or card           | `src/lib/ai/tools.ts`, `src/components/chat/cards/<name>.tsx`, one line in `tool-card-registry.tsx` (the `generative-ui-card` skill walks through it) |
| Swap the model               | `AI_MODEL` / `AI_FALLBACK_MODEL`, resolved in `src/lib/ai/model.ts`                                                                                   |
| Weight, age or medical rules | `src/lib/eligibility.ts` (card and API both use it)                                                                                                   |
| A package, price or policy   | refresh `src/data/greedy-adventures.json` through the scrape flow, then `npm run db:seed`                                                             |
| Card look                    | `src/components/chat/cards/cards.css`, tokens in `.claude/skills/brand-guardrail/references/design-tokens.md`                                         |

## Why these choices

### Vercel AI SDK (`ai` + `@ai-sdk/react`), not CopilotKit or assistant-ui

- **Typed tool parts.** Every tool call arrives in the message as a `tool-<name>` part with states (`input-streaming`, `input-available`, `output-available`, `output-error`) whose types are inferred from the zod schemas with `InferUITools`. A card is a component keyed on one of those parts, with no casting.
- **Server-validated generative UI.** `validateUIMessages` checks everything the browser sends back against the tool schemas, and `toModelOutput` lets the model see a short receipt while the card gets the full server-built data.
- **No runtime to adopt.** CopilotKit and assistant-ui bring their own state, thread and UI model. This project needs the opposite: cards that look exactly like greedyadventures.com, in our own CSS, with our own two-step booking rule. With the AI SDK the chat is one route (`streamText`) and one hook (`useChat`), so there is nothing to work around and nothing to be locked into.
- **Provider swap is one line.** The same code runs on Groq, Gemini or Claude.

### Groq, `openai/gpt-oss-120b` with a `qwen/qwen3.8-27b` fallback

- Free tier, fast streaming, and tool calling that works. The plan named Llama 3.3 70B, but Groq returned 404 for it on this account, so we listed the models the key can reach and moved to `gpt-oss-120b`. Because the model is an env var, that was a config change.
- **The 8,000 tokens-per-minute ceiling shaped the design.** A turn with a tool call is two model requests, and the first version used about 7,600 tokens, nearly the whole minute. What we did:
  - a compact grounding digest generated from the dataset (`src/lib/ai/digest.ts`) instead of the whole JSON;
  - `toModelOutput` receipts, so card data (images, long lists) never goes back through the model;
  - only the last 12 messages are sent, starting at a user message, with caps on every role's text;
  - `maxOutputTokens: 700`, low reasoning effort, `parallelToolCalls: false`, at most 4 steps, one retry;
  - a second Groq model as a fallback, because Groq rate-limits per model. It triggers on a 429, a 5xx, `tool_use_failed` and "tool call validation failed" (the primary once called a tool that does not exist).
- If both models fail, the widget shows an honest message and a call-back button, never a blank screen.

## Checking behaviour

`npm run eval` (against `npm run dev`, or `-- --base https://<deployment>`) sends real messages to `/api/chat` and asserts on the tool calls, the server-built card data and the reply text. It covers package lookup, media, a booking card that writes nothing (row counts are compared before and after), out-of-scope and unsupported destinations, a quoted tile price, the weight edge case, an unpublished policy, a human request and a prompt injection. Every reply is also checked for invented prices, "you're approved", "I've booked it", prompt leakage and URLs that are not in the dataset. It waits 15 seconds between calls to stay inside the free tier. Model output varies, so the assertions target behaviour that must always hold, not exact wording. Pure logic (eligibility) has unit tests in `src/lib/*.test.ts`.

## Honest trade-offs and what is missing

- **Free-tier limits are the main risk for a live demo.** Groq's free tier has two ceilings per model: 8,000 tokens a minute and 200,000 tokens a day. A turn that shows a card costs two model requests, roughly 9,000 to 10,000 tokens, so one model serves about 20 turns a day and the two-model setup about 40. We hit the daily cap while testing: both models returned 429 and the widget showed its "busy, request a call back" message instead of a blank screen. The fallback and the error card soften this; they do not remove it. A Dev-tier Groq key, or a Gemini key as an extra fallback (`AI_FALLBACK_MODEL=google:<model>` plus `GOOGLE_GENERATIVE_AI_API_KEY`, already supported by `model.ts`), is the real fix. A full `npm run eval` is 11 live turns, so it uses over half of one model's daily budget; run a subset with `--only` while iterating.
- **The rate limiter is in memory.** Per IP (20 chat requests, 10 booking requests and 5 call-backs a minute) plus a global chat ceiling. On Vercel each warm instance counts separately, so it deters casual abuse and protects the free quota, nothing more. Use Upstash or Vercel KV to make it exact.
- **The data is a snapshot.** `src/data/greedy-adventures.json` was scraped once (the date is in the file). Prices and policies change on the real site; there is no live sync. Media is hot-linked from the original hosts and could break.
- **The source disagrees with itself, and we say so.** Homepage tile prices differ from package prices for Nepal, Mount Abu and Dubai; Nepal altitude differs; weight and age limits vary by package. The package wins, the difference is stated, and anything unpublished (for example the Pattaya weight and age limits, the Mount Abu surcharge amounts) goes to a human.
- **Eligibility is advisory.** The operator decides on the day. We only block a booking when a published limit is clearly exceeded.
- **A booking is a request.** Nothing is charged on the site (same as the real one). There is no live slot calendar, no email or WhatsApp confirmation and no webhook: a person confirms off-site. The date picker only checks "tomorrow to 12 months".
- **No user accounts.** The real site has sign-in; this does not, so there is no "my bookings".
- **Unused Neon files.** `neon init` added `neon.ts` and `@neon/config` / `@neon/env`. The app uses plain Drizzle with `@neondatabase/serverless`. They are harmless and left in.
- **Accessibility gaps.** The mobile chat sheet has no focus trap and no safe-area padding for notched phones.
- **Only the homepage is cloned.** Links to other pages go to the real site.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind v4 plus hand-written section CSS, Drizzle ORM on Neon Postgres, Vercel AI SDK v7, Groq, zod.
