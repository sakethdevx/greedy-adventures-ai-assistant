import type { EligibilityPolicy } from "./eligibility";
import type { Currency, Media } from "./types";

/**
 * Shapes the tool outputs hand to chat cards. Plain data, no imports from the dataset, so
 * client components can import these types freely. Built only on the server (src/lib/ai/card-data.ts).
 */

export interface PackageCardData {
  id: string;
  experienceSlug: string;
  experienceTitle: string;
  name: string;
  destination: string;
  country: string;
  countryCode: string;
  category: "tandem" | "course";
  /** Verbatim as published, for example "฿9,500". */
  priceText: string;
  currency: Currency;
  priceUnit: string | null;
  durationText: string | null;
  imageUrl: string | null;
  imageAlt: string;
  /** The first few inclusions, as published. */
  highlights: string[];
  badge: string | null;
  sourceUrl: string;
}

export type ShowPackagesOutput =
  | { status: "ok"; packages: PackageCardData[]; notes: string[]; truncated: boolean }
  | { status: "coming_soon"; destination: string }
  | { status: "none" };

export type MediaItem = Media;

export type ShowMediaOutput =
  | { status: "ok"; experienceTitle: string; sourceUrl: string; items: MediaItem[] }
  | { status: "none"; experienceTitle: string };

export const HANDOFF_REASONS = [
  "out_of_scope",
  "user_requested_human",
  "source_conflict",
  "weight_or_medical_edge_case",
  "unsupported_destination",
  "other",
] as const;
export type HandoffReason = (typeof HANDOFF_REASONS)[number];

export interface HandoffOutput {
  status: "ready";
  reason: HandoffReason;
  topic: string;
  /** Prefill for the form's question box. */
  question: string;
  /** Experience titles from the dataset, offered as the form's activity choices. */
  activities: string[];
}

/** One bookable package inside the booking card, with the policy the advisory check needs. */
export interface BookingOption {
  id: string;
  name: string;
  experienceSlug: string;
  experienceTitle: string;
  destination: string;
  country: string;
  countryCode: string;
  priceAmount: number;
  currency: Currency;
  /** Verbatim as published, for example "฿9,500". */
  priceText: string;
  priceUnit: string | null;
  durationText: string | null;
  inclusions: string[];
  policy: EligibilityPolicy;
  /** Published policy sentences, shown next to the advisory check. */
  weightText: string | null;
  ageText: string | null;
  insurance: "included" | "not_provided" | "unstated";
  sourceUrl: string;
}

export type OpenBookingOutput =
  | {
      status: "ready";
      experienceTitle: string;
      options: BookingOption[];
      /** Null when the person still has to choose a package inside the card. */
      selectedId: string | null;
      prefill: { travelDate: string | null; participants: number };
      /** Why a requested date or headcount was not used, for the model to relay. */
      prefillNotes: string[];
      termsNote: string | null;
      paymentNote: string | null;
      /** How the date gets confirmed, from the site's own copy. */
      confirmNote: string | null;
    }
  | { status: "needs_package" };
