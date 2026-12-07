import type { SiteData } from "@/lib/types";
import type { PackageInsert } from "./schema";

/**
 * Flatten the dataset into one `packages` row per bookable package. Pure, so it can be tested
 * and dry-run without a database. Everything comes straight from the scraped dataset: nothing
 * is converted, defaulted or invented here.
 */
export function buildPackageRows(data: SiteData): PackageInsert[] {
  const updatedAt = new Date(data.meta.scrapedAt);

  return data.experiences.flatMap((experience) => {
    const destination = data.destinations.find((d) => d.slug === experience.destinationSlug);
    if (!destination) {
      throw new Error(`${experience.slug}: unknown destination ${experience.destinationSlug}`);
    }
    const { policy } = experience;

    return experience.packages.map(
      (pkg): PackageInsert => ({
        id: pkg.id,
        experienceSlug: experience.slug,
        experienceTitle: experience.title,
        destination: destination.name,
        country: destination.country,
        countryCode: destination.countryCode,
        category: experience.category,
        name: pkg.name,
        summary: pkg.summary,
        priceAmount: pkg.priceAmount,
        currency: pkg.currency,
        priceText: pkg.priceText,
        priceUnit: pkg.priceUnit,
        durationText: experience.durationText,
        altitudeFt: experience.altitudeFt,
        inclusions: pkg.includes,
        exclusions: experience.notIncluded,
        heroImageUrl: pkg.imageUrl ?? experience.heroImageUrl,
        gallery: experience.gallery,
        weightPolicy: policy.weight,
        minAge: policy.age.minAge,
        guardianConsentBelow: policy.age.guardianConsentBelow,
        ageNote: policy.age.text,
        medicalNote: policy.medical.text,
        insuranceStatus: policy.insurance.status,
        badge: pkg.badge,
        sourceUrl: experience.source,
        updatedAt,
      }),
    );
  });
}
