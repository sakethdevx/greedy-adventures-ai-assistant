---
name: generative-ui-card
description: Add or change a Vercel AI SDK tool-rendered chat card in this repo (a React component that renders inside the chat stream when the model calls a tool). Use when adding a new tool or card, changing what showPackages/showMedia/openBookingCard/requestHumanHandoff render, or implementing a live feature request such as "add a weather card", "add a compare-packages card" or "show an FAQ card". Follows the project's registry pattern so it takes minutes.
---

# generative-ui-card

A card is: **a tool** (`src/lib/ai/tools.ts`) → **server-produced data** → **a component** (`src/components/chat/cards/`) → **a registry entry** → **one line in the prompt**. Nothing else changes.

> AI SDK is **v7**. Tool parts in `message.parts` are typed `tool-<toolName>` with `state` of `input-streaming | input-available | output-available | output-error` (plus approval states). Confirm against `node_modules/ai/docs/04-ai-sdk-ui/04-generative-user-interfaces.mdx` if anything looks off.

## Steps
1. **Tool** in `src/lib/ai/tools.ts`:
   - `tool({ description, inputSchema: z.object({...}), execute })`. Keep the description to one clear sentence about *when* to call it, because Llama on Groq picks tools from it.
   - Constrain inputs with `z.enum(...)` built from the JSON (`EXPERIENCE_SLUGS`, `PACKAGE_IDS`) so the model cannot invent ids.
   - `execute` is **read-only** and builds its output from `src/data/greedy-adventures.json` via `src/lib/data.ts`. The output is what the card renders: prices, URLs and policies come from here, never from the model's text.
   - **Never write to the DB in `execute`.** Persistence is only the user's button click calling an API route (see CLAUDE.md, two-step booking).
   - Add it to the exported `tools` object. Types flow through `InferUITools<typeof tools>`.
2. **Component** at `src/components/chat/cards/<name>-card.tsx`: copy `references/card-template.tsx`. Handle all four states. Use the `.course`-style shell and tokens (`brand-guardrail`).
3. **Register** it in `src/components/chat/tool-card-registry.tsx`: `"tool-<toolName>": YourCard`. The message list never needs a `switch` edit.
4. **Prompt**: add one line in `src/lib/ai/system-prompt.ts` saying when to use the tool. If the model should *stop talking and just show the card*, say that too.
5. **Verify**:
   - `npm run check` (typecheck, lint, brand check).
   - Add a case to `scripts/eval-chat.ts` (a user message that should trigger the tool, and one near-miss that should not).
   - Click through it in `npm run dev`: loading state, success state, error state, mobile width.
   - Invoke `design-auditor` if you touched styling.

## Card design rules
- Card width fits the panel (about 320–360px). Same radii and border as `.course` (`rounded-2xl border border-line bg-white`).
- Actions the user takes (select package, confirm) call **callbacks passed down**, or `sendMessage` for follow-up chat turns. They never mutate server data from the model's side.
- Show the published currency and unit exactly as in the data.
- If the card might show something uncertain (policy, eligibility), include the "advisory, the operator decides on the day" note and a path to `requestHumanHandoff`.
- No sparkle icons, emoji, gradients (except documented), or bot avatars.

## Live-interview tip
For "add X card" requests: say the 5 steps out loud as you do them. The structure is the point of the exercise.
