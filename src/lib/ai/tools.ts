import "server-only";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import { site } from "@/lib/data";
import type { ShowPackagesOutput } from "@/lib/card-types";
import { allPackages, packageCardData } from "./card-data";

/**
 * The assistant's tools. Each `execute` is READ-ONLY and builds its output from
 * src/data/greedy-adventures.json, so cards render server-produced facts, never model-typed
 * prices or URLs. There is deliberately NO tool that writes to the database: a booking is
 * created only when the user clicks Confirm Booking, which POSTs to /api/bookings.
 */

type Ids = [string, ...string[]];

const EXPERIENCE_SLUGS = site.experiences.map((e) => e.slug) as Ids;
const PACKAGE_IDS = allPackages().map((p) => p.pkg.id) as Ids;
const DESTINATION_SLUGS = site.destinations.map((d) => d.slug) as Ids;
const MAX_CARDS = 6;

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

export const showPackages = tool({
  description:
    "Show package cards (photo, price, inclusions) for a destination, a category, or specific package ids. Use when the user wants to see, compare or choose options. Call it instead of listing packages in text.",
  inputSchema: z.object({
    destination: z.enum(DESTINATION_SLUGS).optional().describe("Destination slug"),
    category: z.enum(["tandem", "course"]).optional(),
    packageIds: z.array(z.enum(PACKAGE_IDS)).max(MAX_CARDS).optional(),
  }),
  execute: async ({ destination, category, packageIds }): Promise<ShowPackagesOutput> => {
    const dest = destination ? site.destinations.find((d) => d.slug === destination) : undefined;
    if (dest?.status === "coming_soon") return { status: "coming_soon", destination: dest.name };

    const matches = allPackages().filter(
      ({ experience, pkg }) =>
        (!destination || experience.destinationSlug === destination) &&
        (!category || experience.category === category) &&
        (!packageIds?.length || packageIds.includes(pkg.id)),
    );
    if (matches.length === 0) return { status: "none" };

    // The homepage tile and the package page can disagree: surface it to the model, which must
    // quote the package price and flag the difference.
    const slugs = new Set(matches.map((m) => m.experience.destinationSlug));
    const notes = site.conflicts
      .filter((c) => c.id.endsWith("tile-vs-package") && [...slugs].some((s) => c.id.includes(s)))
      .map((c) => `${c.summary} ${c.rule}`);

    return {
      status: "ok",
      packages: matches
        .slice(0, MAX_CARDS)
        .map(({ experience, pkg }) => packageCardData(experience, pkg)),
      notes,
      truncated: matches.length > MAX_CARDS,
    };
  },
  // The card carries the full data; the model only needs a short receipt of what was shown.
  toModelOutput: ({ output }) => ({
    type: "text",
    value:
      output.status === "ok"
        ? `Cards shown to the user for: ${output.packages
            .map((p) => `${p.id} (${p.priceText} ${p.priceUnit ?? ""})`.replace(/\s+\)/, ")"))
            .join(", ")}.${output.truncated ? " More packages exist." : ""}${
            output.notes.length ? ` NOTES: ${output.notes.join(" ")}` : ""
          }`
        : output.status === "coming_soon"
          ? `${output.destination} is coming soon and cannot be booked. Offer a call back.`
          : "No packages match. Say so and offer a call back.",
  }),
});

export const tools = {
  showPackages,
  getPackageDetails,
};

export type ChatTools = InferUITools<typeof tools>;
export type ChatMessage = UIMessage<never, never, ChatTools>;
