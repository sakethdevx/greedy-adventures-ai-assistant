---
name: brand-guardrail
description: Enforce the exact greedyadventures.com look and block AI slop whenever you create or edit ANY UI in this repo, including React components, JSX, CSS, Tailwind classes, the homepage sections, the chat widget and chat cards. Triggers on work under src/components, src/app, globals.css, or any request to style, restyle, add or tweak a component. Bans purple or orange gradients, sparkle icons, emoji UI and generic SaaS chat templates.
---

# brand-guardrail

The clone must be indistinguishable in feel from greedyadventures.com, and the chat widget must look like it was built by the same team. Generic "AI product" styling is the failure mode this skill exists to prevent.

## Workflow
1. **Read `references/design-tokens.md` first**, every time. Do not style from memory or taste.
2. Build with the tokens: Tailwind theme names (`text-ink`, `bg-mist`, `border-line`, and so on), the real radii (16 cards, 20 tiles and the panel, 999 pills), the real type scale, the real spacing. If a value you need is not in the tokens file, look at the live site's CSS before inventing one, and add it to the tokens file with evidence.
3. For chat UI, follow the "Chat widget" section: reuse the course-card and button styling at a narrower width. Never reach for a stock chat template.
4. Run `npm run check:brand`. Fix every hit. Do not silence a rule. The only escape hatch is a `brand-allow-gradient` comment for a gradient that exists on the live site.
5. Before a phase commit, invoke the `design-auditor` subagent for the judgement calls the script cannot make (fidelity to tokens, spacing, type scale, URL grounding).

## Hard bans (summary; full list in the tokens file)
- No purple/violet/indigo/fuchsia/pink/orange gradients. No gradient at all except the site's documented ones.
- No sparkle or magic icons. No emoji as UI.
- No generic chat chrome: gradient headers, robot/bot avatar blobs, "AI Assistant" badges, "How can I help you today?".
- Purple and orange exist on the real site only as **flat tinted icon tiles** on the Why cards. Do not extend them to anything else.
- No hex colours that are not in the tokens file.

## Why this skill exists
Evaluators look for strict adherence to the target brand and for the absence of default AI aesthetics. The PostToolUse hook runs `check:brand` after edits under `src/` so violations surface immediately, but the hook only sees patterns. This skill carries the intent.
