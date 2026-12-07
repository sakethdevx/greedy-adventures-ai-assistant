import "server-only";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import { site } from "@/lib/data";

/**
 * The assistant's tools. Each `execute` is READ-ONLY and builds its output from
 * src/data/greedy-adventures.json, so cards render server-produced facts, never model-typed
 * prices or URLs. There is deliberately NO tool that writes to the database: a booking is
 * created only when the user clicks Confirm Booking, which POSTs to /api/bookings.
 */

type Ids = [string, ...string[]];

const EXPERIENCE_SLUGS = site.experiences.map((e) => e.slug) as Ids;

const clip = (text: string | null, max: number): string | null => {
  if (!text) return null;
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

export const getPackageDetails = tool({
  description:
    "Read the FAQs, itinerary and published weight, age, medical and insurance text for ONE experience, to answer a detailed question accurately. Shows nothing to the user.",
  inputSchema: z.object({
    experienceSlug: z.enum(EXPERIENCE_SLUGS).describe("Experience slug from the data"),
  }),
  execute: async ({ experienceSlug }) => {
    const e = site.experiences.find((x) => x.slug === experienceSlug);
    if (!e) return { status: "not_found" as const };
    return {
      status: "ok" as const,
      title: e.title,
      operator: e.operator,
      summary: clip(e.summary, 400),
      facts: e.facts,
      itinerary: e.itinerary.map((s) => ({ title: s.title, body: clip(s.body, 200) })),
      included: e.included,
      notIncluded: e.notIncluded,
      policy: {
        weight: e.policy.weight.status === "stated" ? e.policy.weight.text : null,
        age: e.policy.age.status === "stated" ? e.policy.age.text : null,
        medical: e.policy.medical.status === "stated" ? e.policy.medical.text : null,
        insurance: e.policy.insurance.status,
      },
      faqs: e.faqs.map((f) => ({ question: f.question, answer: clip(f.answer, 500) })),
      source: e.source,
    };
  },
});

export const tools = {
  getPackageDetails,
};

export type ChatTools = InferUITools<typeof tools>;
export type ChatMessage = UIMessage<never, never, ChatTools>;
