import { z } from "zod";

/**
 * Authoritative schema for src/data/greedy-adventures.json.
 * Human description: .claude/skills/scrape-greedy/references/data-schema.md
 *
 * Rules:
 * - Anything the site does not publish is `null` with `status: "unstated"`. Never guess.
 * - Money is an integer amount plus an explicit ISO currency, exactly as published.
 *   `priceText` is verbatim; `priceAmount` + `currency` are parsed from it and must agree.
 */

const url = z.string().url();
const isoDate = z.string().datetime();

export const CurrencySchema = z.enum(["THB", "AED", "INR", "USD"]);
export type Currency = z.infer<typeof CurrencySchema>;

export const MediaSchema = z.object({
  type: z.enum(["image", "video"]),
  url,
  alt: z.string(),
});
export type Media = z.infer<typeof MediaSchema>;

export const DestinationSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  country: z.string().min(1),
  countryCode: z.string().length(2),
  status: z.enum(["live", "coming_soon"]),
  tagline: z.string().nullable(),
  tileImageUrl: url,
  tileImageAlt: z.string(),
  /** As shown on the homepage tile. May conflict with the package page. */
  tileAltitudeText: z.string().nullable(),
  /** As shown on the homepage tile. May conflict with the package page. */
  tileFromPriceText: z.string().nullable(),
  source: url,
});
export type Destination = z.infer<typeof DestinationSchema>;

const StatedSchema = z.enum(["stated", "unstated"]);

export const WeightPolicySchema = z.object({
  status: StatedSchema,
  maxKg: z.number().nullable(),
  womenMaxKg: z.number().nullable(),
  menMaxKg: z.number().nullable(),
  maxBmi: z.number().nullable(),
  womenMaxBmi: z.number().nullable(),
  menMaxBmi: z.number().nullable(),
  includesClothing: z.boolean().nullable(),
  surchargeBands: z.array(
    z.object({
      fromKg: z.number(),
      toKg: z.number(),
      amountText: z.string().nullable(),
    }),
  ),
  text: z.string().nullable(),
});
export type WeightPolicy = z.infer<typeof WeightPolicySchema>;

export const PolicySchema = z.object({
  weight: WeightPolicySchema,
  age: z.object({
    status: StatedSchema,
    minAge: z.number().nullable(),
    guardianConsentBelow: z.number().nullable(),
    text: z.string().nullable(),
  }),
  medical: z.object({
    status: StatedSchema,
    text: z.string().nullable(),
  }),
  insurance: z.object({
    status: z.enum(["included", "not_provided", "unstated"]),
    text: z.string().nullable(),
  }),
});
export type Policy = z.infer<typeof PolicySchema>;

export const PackageSchema = z.object({
  /** Stable, used as the DB primary key: `${shortExperience}--${variantSlug}`. */
  id: z.string().regex(/^[a-z0-9-]+--[a-z0-9-]+$/),
  name: z.string().min(1),
  summary: z.string().nullable(),
  priceAmount: z.number().int().positive(),
  currency: CurrencySchema,
  priceUnit: z.string().nullable(),
  /** Verbatim as displayed, for example "฿9,500". */
  priceText: z.string().min(1),
  includes: z.array(z.string()),
  badge: z.string().nullable(),
  imageUrl: url.nullable(),
});
export type Package = z.infer<typeof PackageSchema>;

export const ExperienceSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  destinationSlug: z.string().min(1),
  category: z.enum(["tandem", "course"]),
  operator: z.string().nullable(),
  durationText: z.string().nullable(),
  difficulty: z.string().nullable(),
  altitudeFt: z.number().int().nullable(),
  freefallSecondsApprox: z.number().int().nullable(),
  facts: z.array(z.string()),
  /** Phosphor icon name for each fact (same order as `facts`), null when the page shows none. */
  factIcons: z.array(z.string().nullable()),
  /** Image and alt used by this experience's card on the real homepage (differs from the page hero). */
  cardImageUrl: url,
  cardImageAlt: z.string(),
  summary: z.string().nullable(),
  description: z.string().nullable(),
  heroImageUrl: url.nullable(),
  gallery: z.array(MediaSchema),
  highlights: z.array(z.object({ caption: z.string(), media: MediaSchema })),
  itinerary: z.array(
    z.object({
      title: z.string(),
      body: z.string().nullable(),
      imageUrl: url.nullable(),
    }),
  ),
  included: z.array(z.string()),
  notIncluded: z.array(z.string()),
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })),
  policy: PolicySchema,
  packages: z.array(PackageSchema).min(1),
  source: url,
});
export type Experience = z.infer<typeof ExperienceSchema>;

export const ReelSchema = z.object({
  id: z.string().min(1),
  country: z.string(),
  countryCode: z.string().length(2),
  label: z.string(),
  caption: z.string().nullable(),
  videoUrl: url,
  posterUrl: url,
});
export type Reel = z.infer<typeof ReelSchema>;

export const PostSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  excerpt: z.string().nullable(),
  tag: z.string().nullable(),
  /** ISO date (YYYY-MM-DD) from the post's <time dateTime>. */
  publishedAt: z.string().nullable(),
  readMinutes: z.number().int().nullable(),
  coverUrl: url,
  coverAlt: z.string(),
  url,
});
export type Post = z.infer<typeof PostSchema>;

export const WhyCardSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  tone: z.enum(["sky", "sun", "mint", "lilac"]),
});
export type WhyCard = z.infer<typeof WhyCardSchema>;

const PolicyDocSchema = z.object({
  source: url,
  updated: z.string().nullable(),
  sections: z.array(z.object({ heading: z.string(), body: z.string() })),
});

const TermsSchema = PolicyDocSchema.extend({
  /** Parsed from the Terms "Requirements" clause, kept for conflict detection. */
  tandemMaxKg: z.number().nullable(),
  tandemMinAge: z.number().nullable(),
});

export const ConflictSchema = z.object({
  id: z.string(),
  summary: z.string(),
  values: z.array(z.string()),
  rule: z.string(),
});
export type Conflict = z.infer<typeof ConflictSchema>;

export const SiteDataSchema = z.object({
  meta: z.object({
    site: url,
    scrapedAt: isoDate,
    scraper: z.string(),
    schemaVersion: z.literal(1),
    /** HEAD-check of every absolute URL in this file, run by the scraper. */
    mediaCheck: z.object({
      checkedAt: isoDate,
      total: z.number().int(),
      ok: z.number().int(),
      failed: z.array(z.object({ url, status: z.string() })),
    }),
  }),
  brand: z.object({
    logoUrl: url,
    heroImageUrl: url,
    heroImageAlt: z.string(),
    finaleImageUrl: url,
  }),
  destinations: z.array(DestinationSchema).min(1),
  experiences: z.array(ExperienceSchema).min(1),
  reels: z.array(ReelSchema),
  posts: z.array(PostSchema),
  whyCards: z.array(WhyCardSchema),
  homepage: z.object({
    /** Order of the blog stories the real homepage features. */
    featuredPostSlugs: z.array(z.string()),
  }),
  policies: z.object({
    terms: TermsSchema,
    cancellations: PolicyDocSchema,
    payment: z.string().nullable(),
    contact: z.object({
      phone: z.string().nullable(),
      email: z.string().nullable(),
      channels: z.array(z.string()),
    }),
  }),
  conflicts: z.array(ConflictSchema),
});
export type SiteData = z.infer<typeof SiteDataSchema>;
