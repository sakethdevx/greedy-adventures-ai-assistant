# `src/data/greedy-adventures.json` shape

Authoritative zod schema lives in `src/lib/types.ts` (written in the `feat(data)` slice). This file is the human description it must match. Every record carries `source` (the page URL it came from).

```jsonc
{
  "meta": {
    "site": "https://greedyadventures.com",
    "scrapedAt": "ISO-8601",
    "scraper": "scripts/scrape.ts",
    "schemaVersion": 1
  },
  "brand": {
    "logoUrl": "https://v2studio.greedyadventures.com/brand/greedy-adventures.png",
    "heroImageUrl": "https://images.unsplash.com/photo-1659901992446-832c80b26354?auto=format&fit=crop&w=2800&q=80",
    "heroImageAlt": "A camera flyer and a tandem pair in freefall high above the horizon",
    "finaleImageUrl": "https://images.unsplash.com/photo-1659221876406-31a3746f41b9?auto=format&fit=crop&w=2400&q=80"
  },
  "destinations": [{
    "slug": "pattaya", "name": "Pattaya", "country": "Thailand", "countryCode": "TH",
    "status": "live",                       // "live" | "coming_soon"
    "tagline": "Beaches, islands and open sky on the Gulf of Thailand",
    "tileImageUrl": "...", "tileImageAlt": "...",
    "tileAltitudeText": "13,000 ft",       // as shown on the homepage tile, may conflict with the package
    "tileFromPriceText": "฿9,500",         // as shown on the homepage tile, may conflict with the package
    "source": "https://greedyadventures.com/destinations/pattaya"
  }],
  "experiences": [{
    "slug": "sea-view-tandem-skydive-pattaya",
    "title": "Sea View Tandem Skydive – Pattaya",
    "destinationSlug": "pattaya",
    "category": "tandem",                   // "tandem" | "course"
    "operator": "Dropzone Thailand",        // null when unpublished
    "durationText": "4-5 hours",
    "difficulty": "Easy",                   // null when unpublished
    "altitudeFt": 13000,                    // null when unpublished
    "freefallSecondsApprox": 60,            // null when unpublished
    "facts": ["13,000 ft", "60s freefall", "No prior experience"],
    "summary": "...", "description": "...",
    "heroImageUrl": "...", "gallery": [{ "type": "image|video", "url": "...", "alt": "..." }],
    "highlights": [{ "caption": "...", "media": { "type": "video", "url": "...", "alt": "..." } }],
    "itinerary": [{ "title": "Arrival and check-in", "body": "...", "imageUrl": "..." }],
    "included": ["..."], "notIncluded": ["..."],
    "faqs": [{ "question": "...", "answer": "..." }],
    "policy": {
      "weight":  { "status": "stated|unstated", "maxKg": 95, "womenMaxKg": null, "menMaxKg": null,
                   "maxBmi": null, "womenMaxBmi": null, "menMaxBmi": null, "includesClothing": true,
                   "surchargeBands": [{ "fromKg": 95, "toKg": 104, "amountText": null }], "text": "verbatim FAQ text" },
      "age":     { "status": "stated|unstated", "minAge": 12, "guardianConsentBelow": 18, "text": "..." },
      "medical": { "status": "stated|unstated", "text": "..." },
      "insurance": { "status": "included|not_provided|unstated", "text": "..." }
    },
    "packages": [{
      "id": "sea-view-pattaya--eco",        // `${shortExperience}--${variantSlug}`, stable, used as DB pk
      "name": "ECO", "summary": "...",
      "priceAmount": 9500, "currency": "THB", "priceUnit": "per person",
      "priceText": "฿9,500",                // verbatim as displayed
      "includes": ["Tandem jump from 13,000 feet", "Certificate", "Insurance"],
      "badge": null,                        // e.g. "Most booked"
      "imageUrl": "..."
    }],
    "source": "https://greedyadventures.com/destinations/pattaya/sea-view-tandem-skydive-pattaya"
  }],
  "reels": [{ "id": "thailand_tandem", "country": "Thailand", "countryCode": "TH", "label": "Tandem jump",
              "caption": "Thumbs up at the door, then a minute of freefall.",
              "videoUrl": "https://greedyadventures.com/media/reels/thailand_tandem.mp4",
              "posterUrl": "https://greedyadventures.com/media/reels/thailand_tandem.jpg" }],
  "posts": [{ "slug": "what-is-aff-course", "title": "...", "coverUrl": "...", "coverAlt": "...",
              "url": "https://greedyadventures.com/blog/what-is-aff-course" }],
  "whyCards": [{ "title": "Vetted dropzones", "subtitle": "Licensed. Rated. Checked.", "tone": "sky" }],
  "policies": {
    "terms": { "source": "...", "updated": "November 2026", "sections": [{ "heading": "...", "body": "..." }] },
    "cancellations": { "source": "...", "updated": "November 2026", "sections": [] },
    "payment": "Nothing is charged on this website ... usually to the Operator directly on the day.",
    "contact": { "phone": null, "email": null, "channels": ["Request a call back form", "WhatsApp confirmation after booking"] }
  },
  "conflicts": [{ "id": "price-nepal-tile-vs-package", "summary": "...", "values": ["US$400 (tile)", "$750 (package)"],
                  "rule": "quote the package price and flag the tile" }]
}
```

Rules
- `null` plus `status: "unstated"` for anything the site does not publish. Never guess.
- `priceText` is verbatim; `priceAmount` + `currency` are parsed from it. They must agree.
- Every URL in this file is a grounding allowlist entry: `check:brand` and `design-auditor` treat these as the only valid absolute URLs besides the four allowed hosts.
