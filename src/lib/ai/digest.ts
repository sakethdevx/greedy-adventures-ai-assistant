import "server-only";
import { site } from "@/lib/data";
import type { Experience } from "@/lib/types";

/**
 * A compact, plain-text grounding digest of src/data/greedy-adventures.json for the system
 * prompt (a few thousand tokens, so it fits the Groq free-tier budget). It is generated from
 * the dataset on first use, never hand-written, so it cannot drift from the data.
 * Anything not in here is fetched with the `getPackageDetails` tool or handed to a human.
 */

const clip = (text: string | null, max: number): string => {
  if (!text) return "not published";
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

function experienceBlock(e: Experience): string {
  const dest = site.destinations.find((d) => d.slug === e.destinationSlug);
  const place = !dest
    ? e.destinationSlug
    : dest.name === dest.country
      ? dest.name
      : `${dest.name}, ${dest.country}`;
  const facts = [
    e.durationText,
    e.altitudeFt ? `${e.altitudeFt.toLocaleString("en-US")} ft` : null,
    e.freefallSecondsApprox ? `about ${e.freefallSecondsApprox} s freefall` : null,
    e.difficulty,
  ].filter(Boolean);

  const lines = [
    `[${e.slug}] ${e.title} (${e.category}) in ${place}.${
      e.operator ? ` Operator: ${e.operator}.` : ""
    } ${facts.join(", ")}.`,
  ];
  for (const p of e.packages) {
    lines.push(
      `  - ${p.id} "${p.name}" ${p.priceText} ${p.priceUnit ?? ""} (${p.currency}); includes: ${clip(p.includes.join("; "), 170)}`.replace(
        /\s{2,}/g,
        " ",
      ),
    );
  }
  const { weight, age, medical, insurance } = e.policy;
  lines.push(
    `  Weight: ${weight.status === "stated" ? clip(weight.text, 240) : "NOT PUBLISHED for this package"}`,
    `  Age: ${age.status === "stated" ? clip(age.text, 160) : "NOT PUBLISHED for this package"}`,
    `  Medical: ${medical.status === "stated" ? clip(medical.text, 160) : "NOT PUBLISHED for this package"}`,
    `  Insurance: ${insurance.status === "included" ? "included" : insurance.status === "not_provided" ? "NOT provided" : "not published"}`,
  );
  return lines.join("\n");
}

let cached: string | undefined;

export function buildDigest(): string {
  if (cached) return cached;

  const live = site.destinations.filter((d) => d.status === "live");
  const soon = site.destinations.filter((d) => d.status === "coming_soon");
  const { terms, cancellations, payment, contact } = site.policies;
  const cancelSummary = cancellations.sections.find((s) => s.heading === "Summary");

  const parts = [
    `SOURCE: greedyadventures.com, scraped ${site.meta.scrapedAt.slice(0, 10)}. Prices are per person in the currency published, never converted.`,
    `LIVE DESTINATIONS: ${live.map((d) => `${d.name} (${d.country}) slug ${d.slug}`).join("; ")}.`,
    `COMING SOON, NOT BOOKABLE: ${soon.map((d) => d.name).join(", ")}.`,
    "",
    "EXPERIENCES AND PACKAGES (use these ids exactly):",
    ...site.experiences.map(experienceBlock),
    "",
    "GENERAL TERMS (a package's own published limits override these; the operator's decision on the day is final):",
    `  Tandem weight limit ${terms.tandemMaxKg ?? "n/a"} kg and minimum age ${terms.tandemMinAge ?? "n/a"} in the Terms. Heart or respiratory conditions, recent surgery, pregnancy and regular medication must be declared. No alcohol or drugs.`,
    `PAYMENT: ${clip(payment, 260)}`,
    `CANCELLATIONS: ${clip(cancelSummary?.body ?? null, 520)}`,
    `CONTACT: ${
      contact.phone || contact.email
        ? [contact.phone, contact.email].filter(Boolean).join(", ")
        : "No phone number or email is published. The only human channel is the call-back request form."
    }`,
    "",
    "KNOWN CONFLICTS AND GAPS IN THE SOURCE DATA (say so plainly, never pick silently):",
    ...site.conflicts.map((c) => `  - ${c.summary} Rule: ${c.rule}`),
  ];

  cached = parts.join("\n");
  return cached;
}
