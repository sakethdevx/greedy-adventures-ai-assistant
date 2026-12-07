"use client";

import { CallbackForm } from "@/components/shared/callback-form";
import type { ChatTools } from "@/lib/ai/tools";
import type { HandoffReason } from "@/lib/card-types";
import type { ToolCardProps } from "../tool-card-registry";
import "./cards.css";

type Part = Extract<ToolCardProps["part"], { type: "tool-requestHumanHandoff" }>;

/** Why we are offering a person, in plain words. No promises about timing. */
const WHY: Record<HandoffReason, string> = {
  out_of_scope:
    "That is outside what the published information covers, so a person should answer it.",
  user_requested_human: "Leave your details and a person will call you back.",
  source_conflict:
    "The published information disagrees with itself here, so a person should confirm it.",
  weight_or_medical_edge_case:
    "Weight and medical limits are the operator's call, so a person should talk it through with you.",
  unsupported_destination:
    "That destination is coming soon and cannot be booked yet. Leave your number and we will be in touch.",
  other: "A person can help with this better than I can.",
};

/** Renders requestHumanHandoff: the same call-back form as the contact dialog on the page. */
export function HandoffCard({ part }: { part: Part }) {
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      return (
        <div className="cc-note" role="status">
          Preparing the call-back form
        </div>
      );
    case "output-error":
      return (
        <div className="cc-note">
          Could not open the form. Use the Contact us button to request a call back.
        </div>
      );
    case "output-available": {
      const out = part.output as ChatTools["requestHumanHandoff"]["output"];
      return (
        <section className="cc-card bk" aria-label="Request a call back">
          <header className="bk-head">
            <h3>Request a call back</h3>
            <p>{WHY[out.reason]}</p>
          </header>
          <CallbackForm source="chat" activities={out.activities} defaultQuestion={out.question} />
        </section>
      );
    }
    default:
      return null;
  }
}
