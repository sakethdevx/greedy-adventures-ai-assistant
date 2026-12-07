import "server-only";
import { site } from "@/lib/data";
import type { PackageCardData } from "@/lib/card-types";
import type { Experience, Package } from "@/lib/types";

/** The one place that turns dataset records into card data, so cards never see model text. */
export function packageCardData(experience: Experience, pkg: Package): PackageCardData {
  const destination = site.destinations.find((d) => d.slug === experience.destinationSlug);
  return {
    id: pkg.id,
    experienceSlug: experience.slug,
    experienceTitle: experience.title,
    name: pkg.name,
    destination: destination?.name ?? experience.destinationSlug,
    country: destination?.country ?? "",
    countryCode: destination?.countryCode ?? "",
    category: experience.category,
    priceText: pkg.priceText,
    currency: pkg.currency,
    priceUnit: pkg.priceUnit,
    durationText: experience.durationText,
    // The experience photo the homepage card uses. Some package images are the real site's own
    // "no photo" placeholder, so we do not show those in the chat.
    imageUrl: experience.cardImageUrl,
    imageAlt: experience.cardImageAlt,
    highlights: pkg.includes.slice(0, 3),
    badge: pkg.badge,
    sourceUrl: experience.source,
  };
}

export function allPackages(): Array<{ experience: Experience; pkg: Package }> {
  return site.experiences.flatMap((experience) =>
    experience.packages.map((pkg) => ({ experience, pkg })),
  );
}
