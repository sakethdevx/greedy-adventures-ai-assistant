import "server-only";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import { site } from "@/lib/data";
import {
  HANDOFF_REASONS,
  type HandoffOutput,
  type MediaItem,
  type OpenBookingOutput,
  type ShowMediaOutput,
  type ShowPackagesOutput,
} from "@/lib/card-types";
import { allPackages, buildBookingCard, packageCardData } from "./card-data";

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
      .filter((c) => [...slugs].some((s) => c.id === `price-${s}-tile-vs-package`))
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

export const showMedia = tool({
  description:
    "Show photos and videos of ONE experience in the chat. Use when the user asks to see photos, videos, footage or what a jump looks like.",
  inputSchema: z.object({
    experienceSlug: z.enum(EXPERIENCE_SLUGS).describe("Experience slug from the data"),
    kind: z.enum(["photos", "videos", "both"]).default("both"),
    limit: z.number().int().min(1).max(6).default(4),
  }),
  execute: async ({ experienceSlug, kind, limit }): Promise<ShowMediaOutput> => {
    const e = site.experiences.find((x) => x.slug === experienceSlug);
    if (!e) return { status: "none", experienceTitle: experienceSlug };

    // Only URLs that exist in the dataset can be shown: gallery plus highlight media, no duplicates.
    const seen = new Set<string>();
    const all: MediaItem[] = [...e.gallery, ...e.highlights.map((h) => h.media)].filter((m) => {
      if (seen.has(m.url)) return false;
      seen.add(m.url);
      return true;
    });
    const wanted = all.filter(
      (m) => kind === "both" || (kind === "photos" ? m.type === "image" : m.type === "video"),
    );
    if (wanted.length === 0) return { status: "none", experienceTitle: e.title };

    return {
      status: "ok",
      experienceTitle: e.title,
      sourceUrl: e.source,
      items: wanted.slice(0, limit),
    };
  },
  toModelOutput: ({ output }) => ({
    type: "text",
    value:
      output.status === "ok"
        ? `Shown to the user: ${output.items.filter((m) => m.type === "image").length} photos and ${output.items.filter((m) => m.type === "video").length} videos of ${output.experienceTitle}.`
        : `The data has no ${output.experienceTitle} media of that kind. Say so plainly and offer a call back.`,
  }),
});

export const openBookingCard = tool({
  description:
    "Open the booking form card so the user can fill in and confirm a booking request. It does NOT book anything: only the user pressing Confirm Booking does. Use when the user wants to book, and you know the package (or at least the experience). Pass travelDate (YYYY-MM-DD) and participants only if the user stated them.",
  inputSchema: z.object({
    packageId: z.enum(PACKAGE_IDS).optional(),
    experienceSlug: z
      .enum(EXPERIENCE_SLUGS)
      .optional()
      .describe("Use when only the experience is known"),
    travelDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    participants: z.number().int().min(1).max(10).optional(),
  }),
  // Read-only on purpose: this returns data for the card and never writes to the database.
  execute: async (input): Promise<OpenBookingOutput> => buildBookingCard(input),
  toModelOutput: ({ output }) => ({
    type: "text",
    value:
      output.status === "ready"
        ? `Booking form shown for ${output.experienceTitle}${
            output.selectedId
              ? ` (${output.selectedId})`
              : " (person still chooses a package in the form)"
          }. Nothing is booked until the person presses Confirm Booking.${
            output.prefillNotes.length ? ` ${output.prefillNotes.join(" ")}` : ""
          }`
        : "No booking form was opened because no package was identified. Show packages with showPackages, or ask which one.",
  }),
});

export const requestHumanHandoff = tool({
  description:
    "Show the call-back request form so a real person can follow up. Use when the data is silent, out of scope or conflicting, the destination is coming soon (Indonesia, Russia), a weight or medical edge case needs the operator, or the user asks for a human. It sends nothing by itself: the user fills in and submits the form.",
  inputSchema: z.object({
    reason: z.enum(HANDOFF_REASONS),
    topic: z.string().max(200).describe("What the call back is about, in a few words"),
    userQuestion: z
      .string()
      .max(500)
      .optional()
      .describe("The user's question, to prefill the form"),
  }),
  // Read-only, like every tool here: it renders a form and writes nothing.
  execute: async ({ reason, topic, userQuestion }): Promise<HandoffOutput> => ({
    status: "ready",
    reason,
    topic,
    question: userQuestion ?? topic,
    activities: site.experiences.map((e) => e.title),
  }),
  toModelOutput: ({ output }) => ({
    type: "text",
    value:
      `The call-back form is now shown (reason: ${output.reason}). Now reply in two or three short sentences. First say plainly what you could not answer from the data and why, in your own words. ` +
      (output.reason === "weight_or_medical_edge_case"
        ? "If the data publishes a weight limit for that package, state it in kg and say whether the number the user gave is over or under it; if it publishes none, say plainly that no limit is published for that package and do not name one. Either way, say the operator decides on the day. "
        : "") +
      (output.reason === "source_conflict"
        ? "Quote the package-page price and say the homepage figure differs. "
        : "") +
      "Then say they can leave their number in the form and a person will call them back. Do not promise a time and do not invent contact details.",
  }),
});

export const tools = {
  showPackages,
  showMedia,
  openBookingCard,
  requestHumanHandoff,
  getPackageDetails,
};

export type ChatTools = InferUITools<typeof tools>;
export type ChatMessage = UIMessage<never, never, ChatTools>;
