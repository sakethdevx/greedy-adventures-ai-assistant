import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bookableWindow, bookingTotal, isBookableDate } from "./booking";
import { evaluateEligibility, type EligibilityPolicy } from "./eligibility";
import type { WeightPolicy } from "./types";

const none: WeightPolicy = {
  status: "unstated",
  maxKg: null,
  womenMaxKg: null,
  menMaxKg: null,
  maxBmi: null,
  womenMaxBmi: null,
  menMaxBmi: null,
  includesClothing: null,
  surchargeBands: [],
  text: null,
};
const policy = (
  over: Omit<Partial<EligibilityPolicy>, "weight"> & { weight?: Partial<WeightPolicy> } = {},
): EligibilityPolicy => ({
  minAge: null,
  guardianConsentBelow: null,
  medicalNote: "Declare conditions.",
  ...over,
  weight: { ...none, ...over.weight },
});
const jumper = (
  over: Partial<{
    name: string;
    weightKg: number;
    age: number;
    medicalDeclared: boolean;
    notes: string;
  }> = {},
) => ({
  name: "Sam",
  weightKg: 70,
  age: 30,
  medicalDeclared: true,
  ...over,
});

describe("evaluateEligibility", () => {
  it("is ok when nothing is exceeded and everything is published", () => {
    const r = evaluateEligibility(
      policy({ minAge: 12, weight: { status: "stated", maxKg: 95, includesClothing: true } }),
      [jumper()],
    );
    assert.equal(r.status, "ok");
    assert.deepEqual(r.reasons, []);
  });

  it("blocks only when a STATED weight limit is exceeded (Nepal 95 kg)", () => {
    const p = policy({
      minAge: 12,
      weight: { status: "stated", maxKg: 95, includesClothing: true },
    });
    assert.equal(evaluateEligibility(p, [jumper({ weightKg: 95 })]).status, "ok");
    const over = evaluateEligibility(p, [jumper({ weightKg: 96 })]);
    assert.equal(over.status, "ineligible");
    assert.match(
      over.reasons.join(" "),
      /96 kg is over the published limit of 95 kg \(including clothing\)/,
    );
  });

  it("needs review, never a block, when no limit is published (Pattaya)", () => {
    const r = evaluateEligibility(policy({ medicalNote: null }), [jumper({ weightKg: 140 })]);
    assert.equal(r.status, "needs_review");
    assert.match(r.reasons.join(" "), /No weight limit is published/);
  });

  it("flags surcharge bands with the amount unpublished (Mount Abu)", () => {
    const p = policy({
      minAge: 12,
      guardianConsentBelow: 18,
      weight: {
        status: "stated",
        maxKg: 113,
        surchargeBands: [
          { fromKg: 95, toKg: 104, amountText: null },
          { fromKg: 105, toKg: 113, amountText: null },
        ],
      },
    });
    const banded = evaluateEligibility(p, [jumper({ weightKg: 100 })]);
    assert.equal(banded.status, "needs_review");
    assert.match(
      banded.reasons.join(" "),
      /95–104 kg surcharge band; the surcharge amount is not published/,
    );
    assert.equal(evaluateEligibility(p, [jumper({ weightKg: 114 })]).status, "ineligible");
    assert.equal(evaluateEligibility(p, [jumper({ weightKg: 80 })]).status, "ok");
  });

  it("applies guardian consent and minimum age", () => {
    const p = policy({
      minAge: 12,
      guardianConsentBelow: 18,
      weight: { status: "stated", maxKg: 113 },
    });
    assert.equal(evaluateEligibility(p, [jumper({ age: 11 })]).status, "ineligible");
    const minor = evaluateEligibility(p, [jumper({ age: 15 })]);
    assert.equal(minor.status, "needs_review");
    assert.match(minor.reasons.join(" "), /guardian consent/);
    assert.equal(evaluateEligibility(p, [jumper({ age: 18 })]).status, "ok");
  });

  it("handles the gendered limits and BMI (Dubai) without knowing sex or height", () => {
    const p = policy({
      weight: {
        status: "stated",
        womenMaxKg: 90,
        menMaxKg: 100,
        womenMaxBmi: 27.5,
        menMaxBmi: 30,
        includesClothing: true,
      },
    });
    const mid = evaluateEligibility(p, [jumper({ weightKg: 95 })]);
    assert.equal(mid.status, "needs_review");
    assert.match(mid.reasons.join(" "), /over the 90 kg limit that applies to women/);
    assert.equal(evaluateEligibility(p, [jumper({ weightKg: 101 })]).status, "ineligible");
    // Even a light jumper needs review because BMI cannot be checked here.
    const light = evaluateEligibility(p, [jumper({ weightKg: 60 })]);
    assert.equal(light.status, "needs_review");
    assert.match(light.reasons.join(" "), /BMI limit is published/);
  });

  it("asks for review when medical is not confirmed or a note is added", () => {
    const p = policy({ weight: { status: "stated", maxKg: 100 }, minAge: 18 });
    assert.equal(
      evaluateEligibility(p, [jumper({ medicalDeclared: false })]).status,
      "needs_review",
    );
    assert.equal(evaluateEligibility(p, [jumper({ notes: "bad knee" })]).status, "needs_review");
  });

  it("labels each jumper and keeps the worst status", () => {
    const p = policy({ minAge: 12, weight: { status: "stated", maxKg: 95 } });
    const r = evaluateEligibility(p, [
      jumper({ name: "Ana" }),
      jumper({ name: "Bo", weightKg: 120 }),
    ]);
    assert.equal(r.status, "ineligible");
    assert.match(r.reasons.join(" "), /Jumper 2 \(Bo\): 120 kg/);
  });

  it("never uses approval language", () => {
    const r = evaluateEligibility(policy(), [jumper({ medicalDeclared: false })]);
    assert.doesNotMatch(r.reasons.join(" "), /approved|you are eligible|cleared/i);
  });
});

describe("booking helpers", () => {
  const now = new Date("2026-12-07T10:00:00Z");

  it("offers tomorrow through 12 months ahead", () => {
    assert.deepEqual(bookableWindow(now), { min: "2026-12-08", max: "2027-12-07" });
  });

  it("accepts dates in the window and rejects the past, the far future and nonsense", () => {
    assert.equal(isBookableDate("2026-12-08", now), true);
    assert.equal(isBookableDate("2026-12-07", now), true);
    assert.equal(isBookableDate("2026-12-06", now), false);
    assert.equal(isBookableDate("2027-12-08", now), false);
    assert.equal(isBookableDate("2027-02-30", now), false);
    assert.equal(isBookableDate("next friday", now), false);
  });

  it("computes totals as integer amount x participants", () => {
    assert.equal(bookingTotal(9500, 3), 28500);
  });
});
