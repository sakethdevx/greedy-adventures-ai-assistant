@AGENTS.md

# Greedy Adventures: AI skydiving booking assistant

A faithful clone of the **greedyadventures.com homepage** with an embedded AI booking assistant, deployed on Vercel. This is a take-home for the Greedy Adventures Full-Stack AI Intern role. Evaluators weigh **how we work** (`ai-log/`) at least as much as the output, so the process rules below are part of the product.

The approved plan is `ai-log/plan.md`. Read it before starting a new phase.

## Stack
Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind v4 · Drizzle ORM + Neon Postgres · Vercel AI SDK **v7** (`ai`, `@ai-sdk/react`, `@ai-sdk/groq`, optional `@ai-sdk/google`) · zod · tsx for scripts.

**These versions are newer than most training data. Do not code from memory.**
- Next.js docs ship in `node_modules/next/dist/docs/`. Read the relevant guide first.
- AI SDK docs ship in `node_modules/ai/docs/`. v7 differs from v5/v6: for example `instructions` (not `system`), `isStepCount`, `toUIMessageStream` and `createUIMessageStreamResponse`. Check `04-ai-sdk-ui/04-generative-user-interfaces.mdx` and `03-chatbot-tool-usage.mdx` before touching chat code.

## Commands
`npm run dev` · `npm run build` · `npm run check` (typecheck, lint, brand check, ai-log mirror check) · `npm run check:brand` · `npm run ai-log` · `npm run ai-log:sync`. Added in later slices: `scrape`, `check:data` (joins `check`), `db:push`, `db:seed`, `eval`.
Run `npm run check` before every commit.

## Architecture (one concern per file)
```
src/data/greedy-adventures.json   single canonical dataset, produced ONLY by the scrape-greedy skill
src/lib/ai/{model,system-prompt,tools,digest}.ts   model choice, behaviour, tool schemas, compact grounding digest
src/lib/{eligibility,data,types,rate-limit}.ts     shared logic: used by BOTH the card and the API (never duplicated)
src/components/home/*             homepage sections (server components; client islands only where needed)
src/components/chat/*             widget, message list, tool-card-registry.tsx
src/components/chat/cards/*       one file per tool-rendered card
src/app/api/{chat,bookings,callbacks}/route.ts
src/db/{schema,index}.ts          packages, bookings, callback_requests
scripts/*                         tooling (scrape, seed, checks, ai-log export/sync, evals)
.claude/{skills,agents,settings.json}   the harness. Mirrored to ai-log/system/ by `npm run ai-log:sync`
```

## TypeScript conventions
- `strict` stays on. No `any`, no `@ts-ignore`; use `unknown` and narrow.
- **zod at every trust boundary**: request bodies, tool inputs, the scraped JSON. Infer types from schemas (`z.infer`). Tool types come from `InferUITools<typeof tools>`, never hand-written.
- Money is an integer amount plus an explicit ISO currency, **as published**. Never convert currencies, never format with a guessed locale.
- Server-only code (db, env, model) never imports into client components.
- Prefer small pure functions in `src/lib/` and test them. UI components stay thin.

## Grounding rules (the assistant and anything we write about the business)
1. Answer **only** from `src/data/greedy-adventures.json`. Never invent prices, dates, availability, policies, URLs, phone numbers or emails.
2. If the data is silent, out of scope, or sources conflict: **say so plainly and call `requestHumanHandoff`**. "I don't know" plus a callback card beats a confident guess.
3. Quote **package-level** prices with the published currency. The homepage tile "From" prices disagree with package prices for Nepal, Mount Abu and Dubai: the package wins and the discrepancy is flagged, never silently picked.
4. Weight, age and medical eligibility is **advisory**. The operator decides on the day. The assistant never says "you're approved".
5. Indonesia and Russia have no experiences yet: "coming soon, not bookable", then offer a callback.
6. Cards render from **server-produced tool output**, never from model-typed prices or URLs. Media URLs come only from the JSON allowlist.

## Two-step booking safety (non-negotiable)
- The model has **no tool that writes to the database**. `openBookingCard` only returns data to render a card. `requestHumanHandoff` only renders a card.
- Persistence happens **only** when the user clicks **Confirm Booking**: the browser POSTs to `/api/bookings`. That route re-validates with zod, loads the package from the DB, recomputes price and eligibility server-side, is idempotent (`idempotencyKey`), and ignores any client-supplied price.
- Never add a tool with a DB-writing `execute`. Never let model output reach SQL. If a task seems to need either, stop and ask.

## Brand rules
Match greedyadventures.com exactly. **Before creating or editing any component, CSS or Tailwind class, read `.claude/skills/brand-guardrail/references/design-tokens.md`.** Banned: purple or orange gradients, sparkle icons, emoji as UI, generic SaaS chat chrome ("How can I help you today?", gradient headers, bot-avatar blobs). `npm run check:brand` enforces this and a PostToolUse hook runs it after edits under `src/`.

## Git discipline
- One **vertical slice per commit** (a data change, one homepage section, one tool plus its card, one endpoint). Conventional commits: `feat(ui): …`, `feat(chat): …`, `docs(ai): …`, `chore: …`.
- Every commit leaves `npm run check` green and the app building.
- Run the built-in **`/code-review`** skill before each major commit (end of Phases 2, 3 and 5), and fix or consciously defer what it finds. Record findings and outcomes in `ai-log/README.md`.
- Run the **`design-auditor`** subagent after UI changes and before a phase commit.
- End commit messages with the attribution line the harness gives (`Co-Authored-By: …`). Never commit `.env*`. Never push or create a remote without asking.

## Skills and agents
| Name | Use when |
|---|---|
| `scrape-greedy` (skill) | refreshing or verifying packages, prices, media URLs or CSS tokens. It is the ONLY way `src/data/greedy-adventures.json` changes |
| `brand-guardrail` (skill) | creating or editing any UI. Auto-triggers; this file is the backup trigger |
| `generative-ui-card` (skill) | adding or changing a tool-rendered chat card (initial build and live changes) |
| `design-auditor` (agent) | read-only audit of UI against the tokens and the URL allowlist. Run `npm run check:brand` first, then invoke it |

## AI log (what evaluators read)
- `ai-log/prompts.md` is **auto-exported and unedited** by `scripts/export-ai-log.ts` on every Stop hook. Never hand-edit it.
- **Never paste secrets into prompts.** Prompts are published verbatim, and the exporter refuses to write if it sees a key. Keys live in `.env.local` only.
- `ai-log/plan.md` is the approved plan, `ai-log/system/` mirrors this file, the skills, agents and hook config, and `ai-log/README.md` explains how we started, planned and structured the code.
- Change CLAUDE.md, a skill, the agent or settings.json, then run `npm run ai-log:sync` (the Stop hook also does).

## Live-change recipes (30-minute interview)
New card or tool: follow `generative-ui-card`. Tone or behaviour: `src/lib/ai/system-prompt.ts` only. Swap model: `AI_MODEL` / `AI_FALLBACK_MODEL` env, resolved in `src/lib/ai/model.ts`. New or changed package: edit via the scrape flow, then `npm run db:seed`. Eligibility rules: `src/lib/eligibility.ts` (shared by card and API).
