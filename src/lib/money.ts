import type { Currency } from "./types";

/**
 * Money is an integer amount plus an explicit ISO currency, exactly as published.
 * We never convert currencies and never format with a guessed locale: UI shows the
 * verbatim `priceText` from the dataset, and any computed total reuses the published symbol.
 */

const CURRENCY_PREFIXES: Array<[RegExp, Currency]> = [
  [/^฿/, "THB"],
  [/^AED\b/i, "AED"],
  [/^₹/, "INR"],
  [/^(US)?\$/, "USD"],
];

/** The symbol/prefix each currency is published with on the source site. */
export const PUBLISHED_PREFIX: Record<Currency, string> = {
  THB: "฿",
  AED: "AED ",
  INR: "₹",
  USD: "$",
};

/** "฿9,500" → { amount: 9500, currency: "THB" }. Throws on anything it does not recognise. */
export function parsePriceText(priceText: string): { amount: number; currency: Currency } {
  const t = priceText.replace(/\s+/g, " ").trim();
  const hit = CURRENCY_PREFIXES.find(([re]) => re.test(t));
  if (!hit) throw new Error(`Unknown currency in "${priceText}"`);
  const digits = t.replace(hit[0], "").trim();
  if (!/^\d{1,3}(,\d{3})+$|^\d+$/.test(digits)) {
    throw new Error(`Unparseable amount in "${priceText}"`);
  }
  return { amount: Number(digits.replace(/,/g, "")), currency: hit[1] };
}

/** Group digits with commas, the way the source site publishes them. No locale guessing. */
export function groupDigits(amount: number): string {
  return String(Math.trunc(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Render an amount in the published style, for example `฿12,500` or `AED 2,749`. */
export function formatPublished(amount: number, currency: Currency): string {
  return `${PUBLISHED_PREFIX[currency]}${groupDigits(amount)}`;
}
