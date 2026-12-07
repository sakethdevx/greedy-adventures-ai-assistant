/**
 * check:data: validates src/data/greedy-adventures.json without touching the network.
 *
 * - zod schema, expected counts (6 destinations, 6 experiences, 12 packages)
 * - referential integrity (destinations, featured posts, unique ids)
 * - priceText agrees with priceAmount + currency, and appears verbatim in the saved raw page
 *   (the raw check runs only where data/raw exists; it is gitignored evidence)
 * - every media URL is on an allowed host, and the scraper's own HTTP check found no failures
 *
 * Pass --online to additionally HEAD every media URL again.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parsePriceText } from "../src/lib/money";
import { SiteDataSchema } from "../src/lib/types";

const FILE = "src/data/greedy-adventures.json";
const EXPECTED = { destinations: 6, experiences: 6, packages: 12 };
const ALLOWED_HOSTS = new Set([
  "greedyadventures.com",
  "v2studio.greedyadventures.com",
  "images.unsplash.com",
  "cdn.jsdelivr.net",
]);

const problems: string[] = [];
const notes: string[] = [];
const bad = (m: string) => problems.push(m);

function mediaUrls(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) value.forEach((v) => mediaUrls(v, into));
  else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const isMedia = obj.type === "image" || obj.type === "video";
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^https?:\/\//.test(v)) {
        if (/Url$/.test(k) || (k === "url" && isMedia)) into.add(v);
      } else mediaUrls(v, into);
    }
  }
}

async function main() {
  const raw: unknown = JSON.parse(await readFile(FILE, "utf8"));
  const parsed = SiteDataSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues.slice(0, 15)) bad(`schema: ${i.path.join(".")}: ${i.message}`);
    return finish();
  }
  const data = parsed.data;

  const packages = data.experiences.flatMap((e) => e.packages.map((p) => ({ e, p })));
  if (data.destinations.length !== EXPECTED.destinations)
    bad(`expected ${EXPECTED.destinations} destinations, found ${data.destinations.length}`);
  if (data.experiences.length !== EXPECTED.experiences)
    bad(`expected ${EXPECTED.experiences} experiences, found ${data.experiences.length}`);
  if (packages.length !== EXPECTED.packages)
    bad(`expected ${EXPECTED.packages} packages, found ${packages.length}`);

  const ids = packages.map(({ p }) => p.id);
  if (new Set(ids).size !== ids.length) bad("duplicate package ids");
  if (new Set(data.experiences.map((e) => e.slug)).size !== data.experiences.length)
    bad("duplicate experience slugs");

  const destSlugs = new Set(data.destinations.map((d) => d.slug));
  for (const e of data.experiences) {
    if (!destSlugs.has(e.destinationSlug)) bad(`${e.slug}: unknown destination ${e.destinationSlug}`);
  }
  for (const d of data.destinations) {
    const n = data.experiences.filter((e) => e.destinationSlug === d.slug).length;
    if (d.status === "live" && n === 0) bad(`${d.slug}: live destination without experiences`);
    if (d.status === "coming_soon" && n > 0) bad(`${d.slug}: coming soon but has experiences`);
  }
  const postSlugs = new Set(data.posts.map((p) => p.slug));
  for (const s of data.homepage.featuredPostSlugs) {
    if (!postSlugs.has(s)) bad(`featured post ${s} is not in posts`);
  }

  for (const { e, p } of packages) {
    try {
      const parsedPrice = parsePriceText(p.priceText);
      if (parsedPrice.amount !== p.priceAmount || parsedPrice.currency !== p.currency)
        bad(`${p.id}: priceText "${p.priceText}" disagrees with ${p.priceAmount} ${p.currency}`);
    } catch (err) {
      bad(`${p.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
    const w = e.policy.weight;
    if (w.status === "stated" && [w.maxKg, w.womenMaxKg, w.menMaxKg].every((v) => v === null))
      bad(`${e.slug}: weight policy "stated" without a limit`);
    if (w.status === "unstated" && [w.maxKg, w.womenMaxKg, w.menMaxKg].some((v) => v !== null))
      bad(`${e.slug}: weight policy "unstated" but carries a limit`);
  }

  if (data.policies.terms.tandemMaxKg === null) bad("Terms: tandem weight limit not parsed");
  if (data.policies.terms.tandemMinAge === null) bad("Terms: tandem minimum age not parsed");

  const urls = new Set<string>();
  mediaUrls(data, urls);
  for (const u of urls) {
    const host = new URL(u).hostname;
    if (!ALLOWED_HOSTS.has(host)) bad(`media URL on a disallowed host: ${u}`);
  }
  const mc = data.meta.mediaCheck;
  if (mc.total === 0) bad("media were never HTTP-verified (scrape ran with --skip-verify)");
  for (const f of mc.failed) bad(`scraper found a broken media URL (${f.status}): ${f.url}`);

  // Price strings must appear verbatim in the page they were scraped from.
  const rawDir = "data/raw";
  if (existsSync(rawDir)) {
    let checked = 0;
    for (const e of data.experiences) {
      const file = path.join(rawDir, new URL(e.source).pathname.slice(1).replace(/\//g, "_") + ".html");
      if (!existsSync(file)) continue;
      // The site separates currency and amount with a non-breaking space; compare modulo whitespace.
      const html = (await readFile(file, "utf8")).replace(/[\s\u00a0]+/g, " ");
      for (const p of e.packages) {
        checked++;
        if (!html.includes(p.priceText.replace(/[\s\u00a0]+/g, " ")))
          bad(`${p.id}: "${p.priceText}" not found in ${file}`);
      }
    }
    notes.push(`raw page price check: ${checked} prices`);
  } else {
    notes.push("raw page price check skipped (data/raw not present)");
  }

  if (process.argv.includes("--online")) {
    let failed = 0;
    for (const u of urls) {
      const res = await fetch(u, { method: "HEAD" }).catch(() => null);
      if (!res || res.status !== 200) {
        failed++;
        bad(`HEAD ${res?.status ?? "error"}: ${u}`);
      }
    }
    notes.push(`online HEAD check: ${urls.size - failed}/${urls.size} OK`);
  }

  notes.unshift(
    `${data.destinations.length} destinations, ${data.experiences.length} experiences, ${packages.length} packages, ${urls.size} media URLs (scraper: ${mc.ok}/${mc.total} OK)`,
  );
  finish();
}

function finish() {
  if (problems.length > 0) {
    console.error(`check:data FAILED (${problems.length})`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("check:data OK");
  for (const n of notes) console.log(`  ${n}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
