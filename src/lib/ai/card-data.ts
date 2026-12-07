import "server-only";
import { site } from "@/lib/data";
import { bookableWindow, isBookableDate, MAX_PARTICIPANTS } from "@/lib/booking";
import type { BookingOption, OpenBookingOutput, PackageCardData } from "@/lib/card-types";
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

export function bookingOption(experience: Experience, pkg: Package): BookingOption {
  const destination = site.destinations.find((d) => d.slug === experience.destinationSlug);
  const { policy } = experience;
  return {
    id: pkg.id,
    name: pkg.name,
    experienceSlug: experience.slug,
    experienceTitle: experience.title,
    destination: destination?.name ?? experience.destinationSlug,
    country: destination?.country ?? "",
    countryCode: destination?.countryCode ?? "",
    priceAmount: pkg.priceAmount,
    currency: pkg.currency,
    priceText: pkg.priceText,
    priceUnit: pkg.priceUnit,
    durationText: experience.durationText,
    inclusions: pkg.includes.slice(0, 6),
    policy: {
      weight: policy.weight,
      minAge: policy.age.minAge,
      guardianConsentBelow: policy.age.guardianConsentBelow,
      medicalNote: policy.medical.status === "stated" ? policy.medical.text : null,
    },
    weightText: policy.weight.status === "stated" ? policy.weight.text : null,
    ageText: policy.age.status === "stated" ? policy.age.text : null,
    insurance: policy.insurance.status,
    sourceUrl: experience.source,
  };
}

/**
 * Data for the booking card. Read-only: it never touches the database. Shared by the
 * openBookingCard tool (model-triggered) and GET /api/booking-card (the Select button).
 */
export function buildBookingCard(input: {
  packageId?: string;
  experienceSlug?: string;
  travelDate?: string;
  participants?: number;
}): OpenBookingOutput {
  const byPackage = input.packageId
    ? allPackages().find((p) => p.pkg.id === input.packageId)
    : undefined;
  const experience =
    byPackage?.experience ?? site.experiences.find((e) => e.slug === input.experienceSlug);
  if (!experience) return { status: "needs_package" };

  const prefillNotes: string[] = [];
  let travelDate: string | null = null;
  if (input.travelDate) {
    // The picker offers tomorrow onwards, so prefill by the same rule (the server alone tolerates today).
    if (isBookableDate(input.travelDate) && input.travelDate >= bookableWindow().min) {
      travelDate = input.travelDate;
    } else {
      const { min, max } = bookableWindow();
      prefillNotes.push(
        `The date ${input.travelDate} was not used: bookable dates run from ${min} to ${max}. Ask the person to pick a date in the form.`,
      );
    }
  }

  let participants = input.participants ?? 1;
  if (participants > MAX_PARTICIPANTS) {
    prefillNotes.push(`Groups are limited to ${MAX_PARTICIPANTS} people per request.`);
    participants = MAX_PARTICIPANTS;
  }

  const { terms, payment } = site.policies;
  const termsNote =
    terms.tandemMaxKg != null && terms.tandemMinAge != null
      ? `General Terms: tandem weight limit ${terms.tandemMaxKg} kg and minimum age ${terms.tandemMinAge}, unless the package page publishes its own limit, which then applies.`
      : null;

  return {
    status: "ready",
    experienceTitle: experience.title,
    options: experience.packages.map((p) => bookingOption(experience, p)),
    selectedId:
      byPackage?.pkg.id ?? (experience.packages.length === 1 ? experience.packages[0].id : null),
    prefill: { travelDate, participants },
    prefillNotes,
    termsNote,
    paymentNote: payment,
    confirmNote:
      site.whyCards.find((c) => /confirmed on whatsapp/i.test(c.subtitle))?.subtitle ?? null,
  };
}
