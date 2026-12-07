---
name: scrape-greedy
description: Scrape and verify greedyadventures.com into src/data/greedy-adventures.json. Use when refreshing or checking packages, prices, inclusions, weight/age/medical policies, FAQs, media URLs (images and videos), destinations or CSS design tokens, when the site may have changed, or before answering any factual question about the business that the dataset does not cover. It is the only sanctioned way that file changes.
---

# scrape-greedy

`src/data/greedy-adventures.json` is the single source of truth for the assistant, the homepage and the database seed. It must come from the live site, never from memory or hand-editing.

## Ground rules
- Be a polite, identifiable client: `User-Agent: greedy-adventures-takehome-scraper`, one request at a time, 500 ms or more between requests, about 25 page requests in total.
- Respect `robots.txt` (`/` is allowed; `/api/`, `/bookings`, `/checkout/`, `/account`, `/sign-in` and similar are not). Only fetch the pages listed in `sitemap.xml`. HEAD-checking media URLs that the pages themselves reference is fine.
- Do not invent or normalise. If a field is not published, store `null` with `status: "unstated"`. Keep currencies, spellings and units exactly as published (`฿9,500`, `AED 2,749`, `₹35,400`).
- Never hand-edit the JSON. If it is wrong, fix `scripts/scrape.ts` and re-run.

## Workflow
1. `npm run scrape` (add `-- --cached` to re-parse `data/raw/` without hitting the site, `-- --skip-verify` to skip the HEAD check). This script:
   1. reads `https://greedyadventures.com/sitemap.xml`, then fetches the homepage, each `/destinations/*` page, each package page, `/terms`, `/cancellations`, `/privacy` and `/blog`;
   2. saves raw HTML to `data/raw/` (gitignored evidence, with a timestamp);
   3. parses the server-rendered DOM with cheerio (no RSC parsing is needed). Two things to know:
      - Suspense-streamed sections are not where their skeleton is. The homepage course cards and, on some package pages, inclusions, itinerary and FAQs arrive in hidden `<div id="S:n">` containers linked by `$RC("B:n","S:n")`. The script resolves that mapping and searches the whole document for `ul.incl`, `ol.day` and `.faqs`;
      - the homepage holds tiles (`a.place`, `a.course`, `figure.reel-card`, `.why-card`, `a.story-link`) and their "From" prices; each package page holds `article.pkg`, gallery, `section.highlights`, facts and FAQs; `/blog` holds the 7 posts; `/terms` and `/cancellations` hold the policy sections;
   4. resolves Next image-optimizer URLs (`/_next/image?url=...`) and hashed `/_next/static/immutable/media/*` blog covers to absolute URLs;
   5. HEAD-verifies **every** media URL (`*Url` fields and `{type, url}` media; expects 200 and an `image/*` or `video/*` content type) plus the flag SVGs, and records the result in `meta.mediaCheck`;
   6. validates against the zod schema in `src/lib/types.ts`;
   7. writes `src/data/greedy-adventures.json`, stamping `meta.scrapedAt` and a `source` URL on destinations, experiences and policy documents;
   8. prints a **conflicts report** (see below).
2. `npm run check:data` (part of `npm run check`): schema, counts (6 destinations, 6 experiences, 12 packages), referential integrity, allowed media hosts, no broken media, and every price string appears in the saved page text (modulo the site's non-breaking space between currency and amount). `-- --online` re-runs the HEAD check.
3. `git diff --stat src/data/greedy-adventures.json`: read the diff. A price or policy change is a business fact: say so in the commit message.
4. If prices or policies changed, run `npm run db:seed` and update `ai-log/README.md` notes.

## Known conflicts the report must keep surfacing (do not "fix" by picking a side)
| Item | Observed |
|---|---|
| Tile vs package price | Nepal US$400 vs $750 · Mount Abu ₹29,999 vs ₹35,400 · Dubai AED 2,199 vs AED 2,749 |
| Nepal altitude | tile 10,000 ft vs package "13,000 ft, as advertised" |
| Weight | Terms 100 kg flat vs Nepal 95 kg, Mount Abu 113 kg (surcharge bands 95–104, 105–113, amounts unpublished), Dubai F ≤ 90 kg / BMI 27.5, M ≤ 100 kg / BMI 30 |
| Age | Terms 18+ vs Mount Abu 12+ with guardian consent for 12–17 |
| Insurance | included in Pattaya, Dubai, Nepal; not provided in Mount Abu |
| Silent | Pattaya tandem / AFF / A License pages publish no weight, age or medical rules |
| Not bookable | Indonesia and Russia list no experiences (homepage "coming soon" tiles) |
| Contact | no public phone or email; only the "Request a call back" form and WhatsApp confirmation |

## Design tokens
When asked to verify CSS tokens, fetch the two stylesheets linked from the homepage `<head>`, extract `:root` custom properties and the `.btn`, `.hero`, `.place`, `.course`, `.finale`, `.footer`, `.fab` rules, diff against `.claude/skills/brand-guardrail/references/design-tokens.md`, and update that file if the site changed.

## Schema
See `references/data-schema.md` for the exact JSON shape.
