/**
 * scrape-greedy: builds src/data/greedy-adventures.json from the live site.
 *
 *   npm run scrape                  fetch (polite, sequential), parse, verify media, validate, write
 *   npm run scrape -- --cached      reuse data/raw/*.html instead of fetching (parser iteration)
 *   npm run scrape -- --skip-verify skip the HEAD check of media URLs
 *
 * Rules (see .claude/skills/scrape-greedy/SKILL.md):
 * - Only pages listed in sitemap.xml are fetched. One request at a time, 600 ms apart.
 * - Nothing is invented or normalised. Unpublished fields are null with status "unstated".
 * - The output file is never hand-edited. Fix this script and re-run.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { load, type Cheerio, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";
import {
  SiteDataSchema,
  type Conflict,
  type Destination,
  type Experience,
  type Package,
  type Policy,
  type Post,
  type Reel,
  type SiteData,
  type WeightPolicy,
  type WhyCard,
} from "../src/lib/types";
import { parsePriceText } from "../src/lib/money";

const SITE = "https://greedyadventures.com";
const UA = "greedy-adventures-takehome-scraper";
const RAW_DIR = "data/raw";
const OUT_FILE = "src/data/greedy-adventures.json";
const PAGE_DELAY_MS = 600;
const FLAG_BASE = "https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags";
const ICON_BASE = "https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/regular";

const argv = new Set(process.argv.slice(2));
const CACHED = argv.has("--cached");
const SKIP_VERIFY = argv.has("--skip-verify");

type Sel = Cheerio<AnyNode>;

/** Short, stable experience ids for package primary keys (falls back to the slug). */
const SHORT_EXPERIENCE: Record<string, string> = {
  "sea-view-tandem-skydive-pattaya": "sea-view-pattaya",
  "a-license-course-pattaya": "a-license-pattaya",
  "aff-course-pattaya": "aff-pattaya",
  "palm-tandem-skydive-dubai": "palm-dubai",
  "mount-abu-tandem-skydiving": "mount-abu",
  "tandem-skydive-pokhara-nepal": "pokhara-nepal",
};

// ---------------------------------------------------------------- helpers

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fail(message: string): never {
  throw new Error(`scrape: ${message}`);
}

function norm(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Text of a selection with screen-reader-only spans removed. */
function text($: CheerioAPI, el: Sel): string {
  const clone = el.clone();
  clone.find(".sr-only").remove();
  void $;
  return norm(clone.text());
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Resolve a src that may be a Next image-optimizer URL, a relative path or absolute. */
function mediaUrl(src: string | undefined): string | null {
  if (!src) return null;
  let u = new URL(src, SITE);
  if (u.pathname === "/_next/image") {
    const inner = u.searchParams.get("url");
    if (!inner) return null;
    u = new URL(inner, SITE);
  }
  return u.toString();
}

function requireMedia(src: string | undefined, what: string): string {
  const u = mediaUrl(src);
  if (!u) fail(`missing media URL for ${what}`);
  return u;
}

function countryCodeFromFlag(src: string | undefined): string {
  const m = /\/([a-z]{2})\.svg/.exec(src ?? "");
  if (!m) fail(`no flag country code in "${src ?? ""}"`);
  return m[1].toUpperCase();
}

// ---------------------------------------------------------------- fetching

let lastRequestAt = 0;

async function getPage(pathname: string): Promise<string> {
  const name = (pathname.replace(/^\//, "").replace(/\//g, "_") || "home") + ".html";
  const file = path.join(RAW_DIR, name);
  if (CACHED) {
    try {
      return await readFile(file, "utf8");
    } catch {
      // fall through to a live fetch
    }
  }
  const wait = lastRequestAt + PAGE_DELAY_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
  const res = await fetch(new URL(pathname, SITE), { headers: { "User-Agent": UA } });
  if (!res.ok) fail(`${pathname} returned HTTP ${res.status}`);
  const html = await res.text();
  await mkdir(RAW_DIR, { recursive: true });
  await writeFile(file, html, "utf8");
  console.log(`  fetched ${pathname || "/"} (${html.length} bytes)`);
  return html;
}

async function getSitemap(): Promise<string[]> {
  const file = path.join(RAW_DIR, "sitemap.xml");
  let xml: string | null = null;
  if (CACHED) xml = await readFile(file, "utf8").catch(() => null);
  if (xml === null) {
    const res = await fetch(`${SITE}/sitemap.xml`, { headers: { "User-Agent": UA } });
    if (!res.ok) fail(`sitemap.xml returned HTTP ${res.status}`);
    xml = await res.text();
    await mkdir(RAW_DIR, { recursive: true });
    await writeFile(file, xml, "utf8");
  }
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
}

// ---------------------------------------------------------------- homepage

interface HomeCourse {
  slug: string;
  href: string;
  category: "tandem" | "course";
  imageUrl: string;
  imageAlt: string;
}

function parseHome(html: string) {
  const $ = load(html);

  const brand = {
    logoUrl: requireMedia($(".nav .brand img").attr("src"), "logo"),
    heroImageUrl: requireMedia($("img.hero-bg").attr("src"), "hero image"),
    heroImageAlt: norm($("img.hero-bg").attr("alt") ?? ""),
    finaleImageUrl: requireMedia($("img.finale-bg").attr("src"), "finale image"),
  };

  const places = $("a.place")
    .map((_, a) => {
      const el = $(a);
      const href = el.attr("href") ?? "";
      const spec: Record<string, string> = {};
      el.find("dl.place-spec > div").each((__, row) => {
        spec[norm($(row).find("dt").text()).toLowerCase()] = norm($(row).find("dd").text());
      });
      return {
        slug: href.split("/").filter(Boolean).pop() ?? "",
        name: norm(el.find(".place-name").text()),
        countryCode: countryCodeFromFlag(el.find(".place-flag").attr("src")),
        tileImageUrl: requireMedia(el.find("img.place-img").attr("src"), `tile ${href}`),
        tileImageAlt: norm(el.find("img.place-img").attr("alt") ?? ""),
        tileAltitudeText: spec["altitude"] ?? null,
        tileFromPriceText: spec["from"] ?? null,
        // "Coming soon" tiles render an empty spec list; the label is drawn by CSS.
        tileSpecEmpty: Object.keys(spec).length === 0,
      };
    })
    .get();
  if (places.length === 0) fail("no destination tiles on the homepage");

  // The course cards are Suspense-streamed: each section holds a <template id="B:n"> and the real
  // cards arrive in a hidden container <div id="S:n"> linked by a $RC("B:n","S:n") call.
  const courseSections: Array<[string, "tandem" | "course"]> = [
    ["Skydiving experiences", "tandem"],
    ["Skydiving courses", "course"],
  ];
  const courses: HomeCourse[] = [];
  for (const [label, category] of courseSections) {
    const section = $(`section.courses[aria-label="${label}"]`);
    const boundary = section.find('template[id^="B:"]').attr("id");
    const target = boundary
      ? new RegExp(`\\$RC\\("${boundary}","(S:[0-9a-z]+)"\\)`).exec(html)?.[1]
      : undefined;
    const cards = target ? $(`[id="${target}"] a.course`) : section.find("a.course");
    cards.each((_, a) => {
      const href = $(a).attr("href") ?? "";
      const img = $(a).find(".course-img img").first();
      courses.push({
        slug: href.split("/").filter(Boolean).pop() ?? "",
        href,
        category,
        imageUrl: requireMedia(img.attr("src"), `card image ${href}`),
        imageAlt: norm(img.attr("alt") ?? ""),
      });
    });
  }
  if (courses.length === 0) fail("no course cards found on the homepage");

  const reels: Reel[] = $("figure.reel-card")
    .map((_, f) => {
      const el = $(f);
      const video = el.find("video");
      const videoUrl = requireMedia(video.attr("data-src") ?? video.attr("src"), "reel video");
      const id = path.basename(new URL(videoUrl).pathname, ".mp4");
      return {
        id,
        country: norm(el.find(".reel-loc").text()),
        countryCode: countryCodeFromFlag(el.find(".reel-loc img").attr("src")),
        label: norm(el.find("figcaption strong").text()),
        caption: norm(el.find("figcaption span").text()) || null,
        videoUrl,
        posterUrl: requireMedia(video.attr("poster"), `reel poster ${id}`),
      };
    })
    .get();

  const whyCards: WhyCard[] = $("ul.why-grid li.why-card")
    .map((_, li) => {
      const el = $(li);
      const tone = /\bc-(sky|sun|mint|lilac)\b/.exec(el.attr("class") ?? "")?.[1];
      if (!tone) fail("why card without a tone class");
      return {
        title: norm(el.find("h3").text()),
        subtitle: norm(el.find("p").text()),
        tone: tone as WhyCard["tone"],
      };
    })
    .get();

  const featuredPostSlugs = $("a.story-link")
    .map((_, a) => ($(a).attr("href") ?? "").split("/").filter(Boolean).pop() ?? "")
    .get();

  return { brand, places, courses, reels, whyCards, featuredPostSlugs, $ };
}

// ---------------------------------------------------------------- destination page

function parseDestinationPage(html: string) {
  const $ = load(html);
  const where = $(".dest-where");
  const country = norm(
    where
      .contents()
      .filter((_, n) => n.type === "text")
      .first()
      .text(),
  );
  return {
    country,
    tagline: norm(where.find(".dest-tagline").text()) || null,
    hasNoExperiences: $(".dest-empty").length > 0,
  };
}

// ---------------------------------------------------------------- experience page

function faqAnswer(a: Sel, $: CheerioAPI): string {
  return norm(
    a
      .find("p")
      .map((_, p) => $(p).text())
      .get()
      .join(" "),
  );
}

function parseWeight(faqs: Experience["faqs"]): WeightPolicy {
  const empty: WeightPolicy = {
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
  const faq = faqs.find((f) => /weight|bmi/i.test(f.question));
  if (!faq) return empty;
  const a = faq.answer;
  const women = /Women:\s*up to (\d+(?:\.\d+)?)\s*kg(?: and BMI (\d+(?:\.\d+)?))?/.exec(a);
  const men = /\bMen:\s*up to (\d+(?:\.\d+)?)\s*kg(?: and BMI (\d+(?:\.\d+)?))?/.exec(a);
  const max = /(?:[Mm]aximum weight is|states|limit is)\s*(\d+(?:\.\d+)?)\s*kg/.exec(a);
  const bands = /surcharge/i.test(a)
    ? [...a.matchAll(/(\d+)\s*[–-]\s*(\d+)\s*kg/g)].map((m) => ({
        fromKg: Number(m[1]),
        toKg: Number(m[2]),
        amountText: null,
      }))
    : [];
  const result: WeightPolicy = {
    status: "unstated",
    maxKg: max ? Number(max[1]) : null,
    womenMaxKg: women ? Number(women[1]) : null,
    menMaxKg: men ? Number(men[1]) : null,
    maxBmi: null,
    womenMaxBmi: women?.[2] ? Number(women[2]) : null,
    menMaxBmi: men?.[2] ? Number(men[2]) : null,
    includesClothing: /includ\w* clothing/i.test(a) ? true : null,
    surchargeBands: bands,
    text: a,
  };
  const hasLimit = [result.maxKg, result.womenMaxKg, result.menMaxKg].some((v) => v !== null);
  return { ...result, status: hasLimit ? "stated" : "unstated" };
}

function parsePolicy(
  faqs: Experience["faqs"],
  packages: Package[],
  included: string[],
): Policy {
  const ageFaq = faqs.find((f) => /\bage\b/i.test(f.question));
  const plus = ageFaq ? /(\d+)\+/.exec(ageFaq.answer) : null;
  const range = ageFaq ? /ages? (\d+)\s*[–-]\s*(\d+)/i.exec(ageFaq.answer) : null;
  const consent = ageFaq && /consent|guardian/i.test(ageFaq.answer);

  const medicalFaq = faqs.find(
    (f) => /medical|health|condition/i.test(f.question) || /medical/i.test(f.answer),
  );

  const insuranceFaq = faqs.find((f) => /insurance/i.test(f.question));
  const insuranceItem = [...included, ...packages.flatMap((p) => p.includes)].find((i) =>
    /insurance/i.test(i),
  );
  let insurance: Policy["insurance"] = { status: "unstated", text: null };
  if (insuranceFaq && /not provide|does not provide|no insurance/i.test(insuranceFaq.answer)) {
    insurance = { status: "not_provided", text: insuranceFaq.answer };
  } else if (insuranceItem) {
    insurance = { status: "included", text: insuranceItem };
  }

  return {
    weight: parseWeight(faqs),
    age: {
      status: plus || range ? "stated" : "unstated",
      minAge: plus ? Number(plus[1]) : null,
      guardianConsentBelow: range && consent ? Number(range[2]) + 1 : null,
      text: ageFaq ? ageFaq.answer : null,
    },
    medical: {
      status: medicalFaq ? "stated" : "unstated",
      text: medicalFaq ? medicalFaq.answer : null,
    },
    insurance,
  };
}

function parseExperiencePage(
  html: string,
  pagePath: string,
  meta: { destinationSlug: string; category: "tandem" | "course"; cardImageUrl: string; cardImageAlt: string },
): Experience {
  const $ = load(html);
  const main = $("main[data-page-experience]");
  if (main.length !== 1) fail(`${pagePath}: expected one hydrated experience <main>`);
  const slug = pagePath.split("/").filter(Boolean).pop() ?? "";

  const title = norm(main.find("h1.exp-title").text());
  const metaSpans = main
    .find(".exp-meta > span")
    .not(".dot")
    .map((_, s) => text($, $(s)))
    .get();
  const factItems = main.find("ul.facts > li");
  const facts = factItems.map((_, li) => norm($(li).find(".f-num").text())).get();
  const factIcons = factItems
    .map((_, li) => /regular\/([a-z0-9-]+)\.svg/.exec($(li).find(".ph").attr("style") ?? "")?.[1] ?? null)
    .get();

  // Gallery: every photo from the viewer strip, plus the hero video when present.
  const altByUrl = new Map<string, string>();
  main.find(".gallery img, .pv-stage img").each((_, img) => {
    const u = mediaUrl($(img).attr("src"));
    const alt = norm($(img).attr("alt") ?? "");
    if (u && alt) altByUrl.set(u, alt);
  });
  const stripUrls = main
    .find(".pv-strip img")
    .map((_, img) => mediaUrl($(img).attr("src")))
    .get()
    .filter((u): u is string => !!u);
  const photoUrls = [
    ...new Set(
      stripUrls.length > 0
        ? stripUrls
        : main
            .find(".gallery img")
            .map((_, img) => mediaUrl($(img).attr("src")))
            .get()
            .filter((u): u is string => !!u),
    ),
  ];
  const gallery: Experience["gallery"] = [];
  const heroVideo = main.find(".gallery .g-main video").first();
  if (heroVideo.length) {
    gallery.push({
      type: "video",
      url: requireMedia(heroVideo.attr("src"), `${slug} hero video`),
      alt: norm(heroVideo.attr("aria-label") ?? title),
    });
  }
  photoUrls.forEach((u, i) =>
    gallery.push({ type: "image", url: u, alt: altByUrl.get(u) ?? `${title}, photo ${i + 1}` }),
  );

  const og = $('meta[property="og:image"]').attr("content");
  const heroImageUrl =
    mediaUrl(og) ?? mediaUrl(heroVideo.attr("poster")) ?? photoUrls[0] ?? null;

  const highlights: Experience["highlights"] = main
    .find("section.highlights figure.hl")
    .map((_, f) => {
      const el = $(f);
      const video = el.find("video");
      const caption = norm(el.find("figcaption").text());
      if (video.length) {
        return {
          caption,
          media: {
            type: "video" as const,
            url: requireMedia(video.attr("src"), `${slug} highlight`),
            alt: norm(video.attr("aria-label") ?? caption),
          },
        };
      }
      return {
        caption,
        media: {
          type: "image" as const,
          url: requireMedia(el.find("img").attr("src"), `${slug} highlight`),
          alt: norm(el.find("img").attr("alt") ?? caption),
        },
      };
    })
    .get();

  // Inclusions, itinerary and FAQs are Suspense-streamed: on some pages they arrive in hidden
  // containers outside <main>, so these are searched document-wide (each exists once per page).
  const included = $("ul.incl li.yes")
    .map((_, li) => text($, $(li)))
    .get();
  const notIncluded = $("ul.incl li.no")
    .map((_, li) => text($, $(li)))
    .get();

  const itinerary: Experience["itinerary"] = $("ol.day > li")
    .map((_, li) => {
      const el = $(li);
      return {
        title: norm(el.find("h3").text()),
        body: norm(el.find("p").text()) || null,
        imageUrl: mediaUrl(el.find("img").attr("src")),
      };
    })
    .get();

  const faqs: Experience["faqs"] = $(".faqs > details")
    .map((_, d) => {
      const el = $(d);
      return { question: norm(el.children("summary").text()), answer: faqAnswer(el, $) };
    })
    .get();

  const packages: Package[] = main
    .find("article.pkg")
    .map((_, art) => {
      const el = $(art);
      const heading = el.find("h3").first().clone();
      const badge = norm(heading.find(".pkg-badge").text()) || null;
      heading.find(".pkg-badge").remove();
      const name = norm(heading.text());
      const priceText = norm(el.find(".pkg-price strong").text());
      const { amount, currency } = parsePriceText(priceText);
      return {
        id: `${SHORT_EXPERIENCE[slug] ?? slug}--${slugify(name)}`,
        name,
        summary: norm(el.find(".description-text").text()) || null,
        priceAmount: amount,
        currency,
        priceUnit: norm(el.find(".pkg-price span").text()) || null,
        priceText,
        includes: el
          .find(".pkg-body ul > li")
          .map((__, li) => norm($(li).text()))
          .get(),
        badge,
        imageUrl: mediaUrl(el.find(".pkg-media img").attr("src")),
      };
    })
    .get();
  if (packages.length === 0) fail(`${pagePath}: no packages found (parser out of date?)`);

  const altitude = facts.map((f) => /([\d,]{4,})\s*ft/i.exec(f)).find((m) => m);
  const freefall = facts.map((f) => /(\d+)\s*s(?:ec(?:onds)?)?\s+freefall/i.exec(f)).find((m) => m);
  const pageTitle = $("title")
    .map((_, t) => norm($(t).text()))
    .get()
    .find((t) => t.includes(" | "));
  const operatorMatch = pageTitle ? /\|\s*([^|]+)$/.exec(pageTitle) : null;

  return {
    slug,
    title,
    destinationSlug: meta.destinationSlug,
    category: meta.category,
    // Only published as a field in the page <title> ("... | Dropzone Thailand"). Otherwise null.
    operator: operatorMatch ? norm(operatorMatch[1]) : null,
    durationText: metaSpans[1] ?? null,
    difficulty: metaSpans[2] ?? null,
    altitudeFt: altitude ? Number(altitude[1].replace(/,/g, "")) : null,
    freefallSecondsApprox: freefall ? Number(freefall[1]) : null,
    facts,
    factIcons,
    cardImageUrl: meta.cardImageUrl,
    cardImageAlt: meta.cardImageAlt,
    summary: norm($('meta[name="description"]').attr("content") ?? "") || null,
    description: norm(main.find("p.exp-intro").text()) || null,
    heroImageUrl,
    gallery,
    highlights,
    itinerary,
    included,
    notIncluded,
    faqs,
    policy: parsePolicy(faqs, packages, included),
    packages,
    source: `${SITE}${pagePath}`,
  };
}

// ---------------------------------------------------------------- blog and legal

function parseBlog(html: string): Post[] {
  const $ = load(html);
  return $("a.blog-lead, ul.blog-grid a.blog-card")
    .map((_, a) => {
      const el = $(a);
      const href = el.attr("href") ?? "";
      const metaText = norm(el.find(".post-meta").text());
      const read = /(\d+)\s*min read/i.exec(metaText);
      const img = el.find("img").first();
      return {
        slug: href.split("/").filter(Boolean).pop() ?? "",
        title: norm(el.find("h2").first().text()),
        excerpt: norm(el.find(".blog-excerpt").text()) || null,
        tag: norm(el.find(".post-tag").text()) || null,
        publishedAt: el.find("time").attr("datetime") ?? null,
        readMinutes: read ? Number(read[1]) : null,
        coverUrl: requireMedia(img.attr("src"), `blog cover ${href}`),
        coverAlt: norm(img.attr("alt") ?? ""),
        url: new URL(href, SITE).toString(),
      };
    })
    .get();
}

function parseLegal(html: string, pagePath: string) {
  const $ = load(html);
  const body = $("main .legal-body");
  const sections: Array<{ heading: string; body: string }> = [];

  const intro = body
    .children("p")
    .map((_, p) => norm($(p).text()))
    .get()
    .join("\n");
  if (intro) sections.push({ heading: "Summary", body: intro });

  body.children("section").each((_, sec) => {
    const el = $(sec);
    const items = el.find(".legal-item");
    const blockText = (root: Sel) =>
      root
        .find("p, li")
        .map((__, n) => norm($(n).text()))
        .get()
        .join("\n");
    if (items.length === 0) {
      sections.push({ heading: norm(el.children("h2").text()), body: blockText(el) });
    } else {
      items.each((__, item) => {
        const it = $(item);
        sections.push({ heading: norm(it.children("h3").text()), body: blockText(it) });
      });
    }
  });

  const whole = norm(body.parent().text());
  const updated = /Last updated:?\s*([0-9]{1,2}\s+[A-Za-z]+\s+[0-9]{4}|[A-Za-z]+\s+[0-9]{4})/.exec(whole);
  return {
    source: `${SITE}${pagePath}`,
    updated: updated ? updated[1] : null,
    sections,
  };
}

function findInSections(
  sections: Array<{ heading: string; body: string }>,
  re: RegExp,
): RegExpExecArray | null {
  for (const s of sections) {
    const m = re.exec(s.body);
    if (m) return m;
  }
  return null;
}

// ---------------------------------------------------------------- verification

/**
 * Collect only media URLs: `*Url` fields and {type: image|video, url} objects.
 * Page links (`source`, a post's `url`) are deliberately skipped.
 */
function collectMediaUrls(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((v) => collectMediaUrls(v, into));
  } else if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const isMedia = obj.type === "image" || obj.type === "video";
    for (const [key, v] of Object.entries(obj)) {
      if (typeof v === "string" && /^https?:\/\//.test(v)) {
        if (/Url$/.test(key) || (key === "url" && isMedia)) into.add(v);
      } else {
        collectMediaUrls(v, into);
      }
    }
  }
}

async function checkUrl(url: string): Promise<string | null> {
  const attempt = async (method: "HEAD" | "GET") => {
    const res = await fetch(url, {
      method,
      headers: { "User-Agent": UA, ...(method === "GET" ? { Range: "bytes=0-0" } : {}) },
      redirect: "follow",
    });
    await res.body?.cancel();
    return res;
  };
  try {
    let res = await attempt("HEAD");
    if ([403, 405, 501].includes(res.status)) res = await attempt("GET");
    const type = res.headers.get("content-type") ?? "";
    if (res.status !== 200 && res.status !== 206) return `HTTP ${res.status}`;
    if (!/^(image|video)\//.test(type)) return `unexpected content-type "${type}"`;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

async function verifyMedia(urls: string[]): Promise<SiteData["meta"]["mediaCheck"]> {
  const failed: Array<{ url: string; status: string }> = [];
  let index = 0;
  const worker = async () => {
    while (index < urls.length) {
      const url = urls[index++];
      const problem = await checkUrl(url);
      if (problem) failed.push({ url, status: problem });
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return {
    checkedAt: new Date().toISOString(),
    total: urls.length,
    ok: urls.length - failed.length,
    failed: failed.sort((a, b) => a.url.localeCompare(b.url)),
  };
}

// ---------------------------------------------------------------- conflicts

function computeConflicts(data: Omit<SiteData, "conflicts" | "meta"> & { meta?: unknown }): Conflict[] {
  const out: Conflict[] = [];
  const expByDest = (slug: string) => data.experiences.filter((e) => e.destinationSlug === slug);

  for (const d of data.destinations) {
    const exps = expByDest(d.slug);
    if (exps.length === 0) continue;
    const cheapest = exps
      .flatMap((e) => e.packages.map((p) => ({ e, p })))
      .sort((a, b) => a.p.priceAmount - b.p.priceAmount)[0];
    if (d.tileFromPriceText && norm(d.tileFromPriceText) !== cheapest.p.priceText) {
      out.push({
        id: `price-${d.slug}-tile-vs-package`,
        summary: `${d.name}: homepage tile "From" price differs from the cheapest package price.`,
        values: [`${d.tileFromPriceText} (homepage tile)`, `${cheapest.p.priceText} (${cheapest.e.title}, ${cheapest.p.name})`],
        rule: "Quote the package-level price and flag the tile; never pick silently.",
      });
    }
    const pkgAlt = exps.find((e) => e.altitudeFt !== null)?.altitudeFt ?? null;
    const tileAlt = d.tileAltitudeText ? Number(d.tileAltitudeText.replace(/[^\d]/g, "")) : null;
    if (tileAlt !== null && pkgAlt !== null && tileAlt !== pkgAlt) {
      out.push({
        id: `altitude-${d.slug}-tile-vs-package`,
        summary: `${d.name}: homepage tile altitude differs from the package page.`,
        values: [`${d.tileAltitudeText} (homepage tile)`, `${pkgAlt.toLocaleString("en-US")} ft (package page)`],
        rule: "Quote the package page and flag the discrepancy.",
      });
    }
  }

  const termsMax = data.policies.terms.tandemMaxKg;
  const weightVals = data.experiences
    .filter((e) => e.category === "tandem")
    .flatMap((e) => {
      const w = e.policy.weight;
      const vals: string[] = [];
      if (w.maxKg !== null && w.maxKg !== termsMax) vals.push(`${e.title}: ${w.maxKg} kg`);
      if (w.womenMaxKg !== null) vals.push(`${e.title}: women ${w.womenMaxKg} kg / BMI ${w.womenMaxBmi ?? "n/a"}, men ${w.menMaxKg ?? "n/a"} kg / BMI ${w.menMaxBmi ?? "n/a"}`);
      return vals;
    });
  if (weightVals.length > 0) {
    out.push({
      id: "weight-terms-vs-package",
      summary: `Terms state a flat ${termsMax ?? "?"} kg tandem limit, but packages publish different limits.`,
      values: [`${termsMax ?? "?"} kg (Terms)`, ...weightVals],
      rule: "Per-package limit wins (Terms: the operator's limits are final). Eligibility is advisory only.",
    });
  }

  const termsAge = data.policies.terms.tandemMinAge;
  const ageVals = data.experiences
    .filter((e) => e.policy.age.minAge !== null && e.policy.age.minAge !== termsAge)
    .map((e) => `${e.title}: ${e.policy.age.minAge}+${e.policy.age.guardianConsentBelow ? ` (guardian consent below ${e.policy.age.guardianConsentBelow})` : ""}`);
  if (ageVals.length > 0) {
    out.push({
      id: "age-terms-vs-package",
      summary: `Terms require ${termsAge ?? "?"}+ for tandem, but a package publishes a different minimum age.`,
      values: [`${termsAge ?? "?"}+ (Terms)`, ...ageVals],
      rule: "Per-package rule wins; where a package is silent, hand off to a human.",
    });
  }

  const noIns = data.experiences.filter((e) => e.policy.insurance.status === "not_provided");
  if (noIns.length > 0) {
    out.push({
      id: "insurance-not-provided",
      summary: "Insurance is not provided for some experiences while it is included in others.",
      values: data.experiences.map((e) => `${e.title}: ${e.policy.insurance.status}`),
      rule: "State insurance per experience; never generalise.",
    });
  }

  const silent = data.experiences.filter((e) => e.policy.weight.status === "unstated");
  if (silent.length > 0) {
    out.push({
      id: "policy-silent",
      summary: "Some experience pages publish no weight limit.",
      values: silent.map((e) => `${e.title}: weight ${e.policy.weight.status}, age ${e.policy.age.status}, medical ${e.policy.medical.status}`),
      rule: "Say the page publishes none, point to the Terms (declare conditions) and offer a callback. Do not guess.",
    });
  }

  const soon = data.destinations.filter((d) => d.status === "coming_soon");
  if (soon.length > 0) {
    out.push({
      id: "not-bookable",
      summary: "Some destinations list no experiences.",
      values: soon.map((d) => `${d.name} (${d.country})`),
      rule: "Say 'coming soon, not bookable' and offer a callback.",
    });
  }

  if (!data.policies.contact.phone && !data.policies.contact.email) {
    out.push({
      id: "contact-none-published",
      summary: "The site publishes no phone number or email address.",
      values: data.policies.contact.channels,
      rule: "Never invent contact details. Offer the callback form.",
    });
  }
  return out;
}

// ---------------------------------------------------------------- main

async function main() {
  console.log(`scrape-greedy ${CACHED ? "(cached)" : "(live)"}`);
  const sitemap = await getSitemap();
  const destPaths = sitemap.filter((p) => /^\/destinations\/[^/]+$/.test(p));
  const expPaths = sitemap.filter((p) => /^\/destinations\/[^/]+\/[^/]+$/.test(p));
  for (const required of ["/", "/blog", "/terms", "/cancellations", "/privacy"]) {
    if (!sitemap.includes(required)) fail(`sitemap does not list ${required}`);
  }

  const homeHtml = await getPage("");
  const home = parseHome(homeHtml);

  const destinations: Destination[] = [];
  for (const tile of home.places) {
    const pagePath = `/destinations/${tile.slug}`;
    if (!destPaths.includes(pagePath)) fail(`tile ${tile.slug} is not in the sitemap`);
    const page = parseDestinationPage(await getPage(pagePath));
    const status = page.hasNoExperiences ? "coming_soon" : "live";
    if (tile.tileSpecEmpty !== (status === "coming_soon")) {
      console.warn(`  note: ${tile.slug} tile and destination page disagree about "coming soon"`);
    }
    destinations.push({
      slug: tile.slug,
      name: tile.name,
      country: page.country || tile.name,
      countryCode: tile.countryCode,
      status,
      tagline: page.tagline,
      tileImageUrl: tile.tileImageUrl,
      tileImageAlt: tile.tileImageAlt,
      tileAltitudeText: tile.tileAltitudeText,
      tileFromPriceText: tile.tileFromPriceText,
      source: `${SITE}${pagePath}`,
    });
  }

  const experiences: Experience[] = [];
  for (const card of home.courses) {
    const pagePath = expPaths.find((p) => p.endsWith(`/${card.slug}`));
    if (!pagePath) fail(`homepage card ${card.slug} is not in the sitemap`);
    experiences.push(
      parseExperiencePage(await getPage(pagePath), pagePath, {
        destinationSlug: pagePath.split("/")[2],
        category: card.category,
        cardImageUrl: card.imageUrl,
        cardImageAlt: card.imageAlt,
      }),
    );
  }
  for (const p of expPaths) {
    if (!experiences.some((e) => p.endsWith(`/${e.slug}`))) {
      console.warn(`  note: ${p} is in the sitemap but not on the homepage; skipped`);
    }
  }

  const posts = parseBlog(await getPage("/blog"));
  const termsHtml = await getPage("/terms");
  const terms = parseLegal(termsHtml, "/terms");
  const cancellations = parseLegal(await getPage("/cancellations"), "/cancellations");
  const privacyHtml = await getPage("/privacy");

  // Contact details: scan every fetched legal page and the homepage for anything published.
  const contactText = [privacyHtml, homeHtml, termsHtml].join(" ");
  const email = /mailto:([^"'?\s]+)/.exec(contactText)?.[1] ?? null;
  const phone = /tel:([^"'?\s]+)/.exec(contactText)?.[1] ?? null;

  const payment =
    findInSections(terms.sections, /(Nothing is charged[^\n]*)/)?.[1] ?? null;

  const base = {
    brand: home.brand,
    destinations,
    experiences,
    reels: home.reels,
    posts,
    whyCards: home.whyCards,
    homepage: { featuredPostSlugs: home.featuredPostSlugs },
    policies: {
      terms: {
        ...terms,
        tandemMaxKg: Number(findInSections(terms.sections, /(\d+)\s*kg weight limit/)?.[1] ?? NaN) || null,
        tandemMinAge: Number(findInSections(terms.sections, /must be (\d+) or older/)?.[1] ?? NaN) || null,
      },
      cancellations,
      payment,
      contact: {
        phone,
        email,
        channels: [
          "Request a call back form (name, phone, email, activity, question)",
          "WhatsApp confirmation after booking",
        ],
      },
    },
  };

  const urls = new Set<string>();
  collectMediaUrls(base, urls);
  const flagCodes = new Set([...destinations.map((d) => d.countryCode), ...home.reels.map((r) => r.countryCode)]);
  // Flags (square for tiles and reels, 4:3 for cards) and Phosphor icons are derived by the UI, not stored.
  flagCodes.forEach((cc) => {
    urls.add(`${FLAG_BASE}/1x1/${cc.toLowerCase()}.svg`);
    urls.add(`${FLAG_BASE}/4x3/${cc.toLowerCase()}.svg`);
  });
  new Set(experiences.flatMap((e) => e.factIcons.filter((i): i is string => !!i))).forEach((name) =>
    urls.add(`${ICON_BASE}/${name}.svg`),
  );
  const urlList = [...urls].sort();

  let mediaCheck: SiteData["meta"]["mediaCheck"];
  if (SKIP_VERIFY) {
    console.warn("  media verification skipped (--skip-verify)");
    mediaCheck = { checkedAt: new Date().toISOString(), total: 0, ok: 0, failed: [] };
  } else {
    console.log(`  verifying ${urlList.length} media URLs...`);
    mediaCheck = await verifyMedia(urlList);
  }

  const data: SiteData = {
    meta: {
      site: SITE,
      scrapedAt: new Date().toISOString(),
      scraper: "scripts/scrape.ts",
      schemaVersion: 1,
      mediaCheck,
    },
    ...base,
    conflicts: computeConflicts(base),
  };

  const parsed = SiteDataSchema.safeParse(data);
  if (!parsed.success) {
    console.error(JSON.stringify(parsed.error.issues.slice(0, 20), null, 2));
    fail("output failed schema validation");
  }

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(parsed.data, null, 2) + "\n", "utf8");

  const skus = data.experiences.reduce((n, e) => n + e.packages.length, 0);
  console.log(`\nWrote ${OUT_FILE}`);
  console.log(
    `  ${data.destinations.length} destinations, ${data.experiences.length} experiences, ${skus} packages, ${data.reels.length} reels, ${data.posts.length} posts`,
  );
  console.log(
    `  media: ${mediaCheck.ok}/${mediaCheck.total} URLs OK, ${mediaCheck.failed.length} failed`,
  );
  for (const f of mediaCheck.failed) console.log(`    FAIL ${f.status}  ${f.url}`);

  console.log(`\nConflicts report (${data.conflicts.length}):`);
  for (const c of data.conflicts) {
    console.log(`\n  [${c.id}] ${c.summary}`);
    for (const v of c.values) console.log(`      - ${v}`);
    console.log(`      rule: ${c.rule}`);
  }
  if (mediaCheck.failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
