import type { Eligibility, Jumper } from "./booking";
import type { WeightPolicy } from "./types";

/**
 * Advisory eligibility, shared by the booking card (live hints) and POST /api/bookings (the
 * authoritative check). One implementation, so the card can never promise something the API
 * will refuse.
 *
 * Rules:
 *  - "ineligible" ONLY when a limit the operator actually published is exceeded.
 *  - Anything unstated, banded, gender- or BMI-dependent, or medical is "needs_review".
 *  - It never approves anyone: "ok" means only that no published limit was exceeded. The
 *    operator decides on the day.
 */

export interface EligibilityPolicy {
  weight: WeightPolicy;
  minAge: number | null;
  guardianConsentBelow: number | null;
  /** Published medical text; null when the package page says nothing. */
  medicalNote: string | null;
}

export type JumperInput = Pick<Jumper, "weightKg" | "age" | "medicalDeclared"> & {
  name?: string;
  notes?: string;
};

const label = (jumper: JumperInput, index: number, total: number): string =>
  total === 1
    ? "Jumper"
    : `Jumper ${index + 1}${jumper.name?.trim() ? ` (${jumper.name.trim()})` : ""}`;

const rank = { ok: 0, needs_review: 1, ineligible: 2 } as const;

export function evaluateEligibility(
  policy: EligibilityPolicy,
  jumpers: JumperInput[],
): Eligibility {
  let status: Eligibility["status"] = "ok";
  const reasons: string[] = [];

  const flag = (next: Eligibility["status"], reason: string) => {
    if (rank[next] > rank[status]) status = next;
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  const { weight } = policy;
  const clothing = weight.includesClothing ? " (including clothing)" : "";
  const gendered = weight.womenMaxKg != null && weight.menMaxKg != null;
  const hasBmi = weight.maxBmi != null || weight.womenMaxBmi != null || weight.menMaxBmi != null;

  // Package-level notes: things the page does not say, or that need the operator.
  if (weight.status === "unstated") {
    flag(
      "needs_review",
      "No weight limit is published for this package. The operator confirms on the day.",
    );
  }
  if (policy.minAge == null && policy.guardianConsentBelow == null) {
    flag(
      "needs_review",
      "No minimum age is published for this package. The operator confirms on the day.",
    );
  }
  if (!policy.medicalNote) {
    flag(
      "needs_review",
      "No medical requirements are published for this package. The operator confirms on the day.",
    );
  }
  if (hasBmi) {
    const parts = [
      weight.maxBmi != null ? `BMI ${weight.maxBmi}` : null,
      weight.womenMaxBmi != null ? `women BMI ${weight.womenMaxBmi}` : null,
      weight.menMaxBmi != null ? `men BMI ${weight.menMaxBmi}` : null,
    ].filter(Boolean);
    flag(
      "needs_review",
      `A BMI limit is published (${parts.join(", ")}). The operator checks height and weight on the day.`,
    );
  }

  jumpers.forEach((jumper, i) => {
    const who = label(jumper, i, jumpers.length);

    // Weight
    if (weight.status === "stated") {
      const w = jumper.weightKg;
      if (weight.maxKg != null && w > weight.maxKg) {
        flag(
          "ineligible",
          `${who}: ${w} kg is over the published limit of ${weight.maxKg} kg${clothing}.`,
        );
      } else if (gendered) {
        const high = Math.max(weight.womenMaxKg!, weight.menMaxKg!);
        const low = Math.min(weight.womenMaxKg!, weight.menMaxKg!);
        if (w > high) {
          flag(
            "ineligible",
            `${who}: ${w} kg is over the highest published limit of ${high} kg${clothing}.`,
          );
        } else if (w > low) {
          flag(
            "needs_review",
            `${who}: ${w} kg is over the ${low} kg limit that applies to ${weight.womenMaxKg! < weight.menMaxKg! ? "women" : "men"}. The operator checks on the day.`,
          );
        }
      }
      const band = weight.surchargeBands.find((b) => w >= b.fromKg && w <= b.toKg);
      if (band) {
        flag(
          "needs_review",
          `${who}: ${w} kg falls in the ${band.fromKg}–${band.toKg} kg surcharge band${band.amountText ? ` (${band.amountText})` : "; the surcharge amount is not published"}.`,
        );
      }
    }

    // Age
    if (policy.minAge != null && jumper.age < policy.minAge) {
      flag("ineligible", `${who}: the published minimum age is ${policy.minAge}.`);
    } else if (policy.guardianConsentBelow != null && jumper.age < policy.guardianConsentBelow) {
      flag(
        "needs_review",
        `${who}: parental or guardian consent is required under ${policy.guardianConsentBelow}.`,
      );
    }

    // Medical
    if (!jumper.medicalDeclared) {
      flag(
        "needs_review",
        `${who}: has not confirmed they will declare any medical condition to the operator.`,
      );
    }
    if (jumper.notes?.trim()) {
      flag("needs_review", `${who}: added a note for the operator.`);
    }
  });

  return { status, reasons };
}

/** Plain-language headline for a status. Never says "approved" or "eligible". */
export function eligibilityHeadline(status: Eligibility["status"]): string {
  switch (status) {
    case "ok":
      return "No published limit is exceeded. The operator still confirms on the day.";
    case "needs_review":
      return "Needs the operator's review. You can still send the request.";
    case "ineligible":
      return "A published limit is exceeded, so this request cannot be sent.";
  }
}
