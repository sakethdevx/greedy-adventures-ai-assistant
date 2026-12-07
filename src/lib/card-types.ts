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
