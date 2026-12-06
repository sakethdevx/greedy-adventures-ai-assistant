/**
 * REFERENCE TEMPLATE for the `generative-ui-card` skill.
 * Not compiled: `.claude/` is excluded from tsc and eslint.
 *
 * Copy to src/components/chat/cards/<tool-name>-card.tsx, then:
 *   1. rename YourTool / "tool-yourTool" (must match the key in the `tools` object in tools.ts)
 *   2. render your data inside <CardShell>
 *   3. register it in src/components/chat/tool-card-registry.tsx
 *
 * Styling uses the brand tokens (see brand-guardrail/references/design-tokens.md):
 * ink, ink-2, muted, mist, line. Radii: 16 for cards, 999 for pills.
 */
"use client";

import type { ReactNode } from "react";
import type { ChatMessage } from "@/lib/ai/tools"; // = UIMessage<never, UIDataTypes, InferUITools<typeof tools>>

type YourToolPart = Extract<ChatMessage["parts"][number], { type: "tool-yourTool" }>;

/** Shared shell: matches the homepage `.course` card. Move into cards/card-shell.tsx once it exists. */
function CardShell({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="w-full overflow-hidden rounded-2xl border border-line bg-white text-ink">
      {title ? (
        <h3 className="px-4 pt-3.5 text-[15.5px] font-semibold leading-[1.3] tracking-[-0.01em]">{title}</h3>
      ) : null}
      <div className="px-4 pb-4 pt-2 text-[13px] leading-[1.35] text-ink-2">{children}</div>
    </section>
  );
}

export function YourToolCard({ part }: { part: YourToolPart }) {
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      // The model is still choosing arguments, or the server tool is still executing.
      return (
        <CardShell>
          <div className="h-16 animate-pulse rounded-lg bg-mist" aria-busy="true" aria-label="Loading" />
        </CardShell>
      );

    case "output-error":
      return (
        <CardShell title="Something went wrong">
          <p className="text-muted">{part.errorText}</p>
          {/* If the failure is unrecoverable, offer the human handoff instead of a dead end. */}
        </CardShell>
      );

    case "output-available": {
      // `part.output` is typed from the tool's execute() return value. Render ONLY this data,
      // never text the model typed: that is how prices and URLs stay grounded.
      const data = part.output;
      return (
        <CardShell title="Replace me">
          <pre className="whitespace-pre-wrap">{JSON.stringify(data, null, 2)}</pre>
        </CardShell>
      );
    }

    default:
      // approval-requested / approval-responded are not used in this app.
      return null;
  }
}
