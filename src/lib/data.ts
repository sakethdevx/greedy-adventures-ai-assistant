import raw from "@/data/greedy-adventures.json";
import { SiteDataSchema, type Destination, type Experience, type SiteData } from "./types";

/**
 * The single dataset the homepage, the assistant and the DB seed all read.
 * It is produced only by the scrape-greedy skill and validated here on load.
 * Server-side only: never import this into a client component (it is ~90 KB).
 */
export const site: SiteData = SiteDataSchema.parse(raw);

const FLAGS = "https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags";
const ICONS = "https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/regular";

/** Square flag (tiles, reels) or 4:3 flag (cards). */
export function flagUrl(countryCode: string, shape: "1x1" | "4x3" = "1x1"): string {
  return `${FLAGS}/${shape}/${countryCode.toLowerCase()}.svg`;
}

export function iconUrl(name: string): string {
  return `${ICONS}/${name}.svg`;
}

/** A page on the real site, opened in a new tab. Only the homepage is cloned. */
export function siteUrl(path: string): string {
  return new URL(path, site.meta.site).toString();
}

export function destinationBySlug(slug: string): Destination | undefined {
  return site.destinations.find((d) => d.slug === slug);
}

export function experiencesByCategory(category: Experience["category"]): Experience[] {
  return site.experiences.filter((e) => e.category === category);
}

/** The cheapest package of an experience, as published (never converted). */
export function startingPackage(experience: Experience) {
  return [...experience.packages].sort((a, b) => a.priceAmount - b.priceAmount)[0];
}
