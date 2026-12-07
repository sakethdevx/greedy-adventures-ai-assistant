import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { Eligibility, Jumper } from "@/lib/booking";
import type { Media, WeightPolicy } from "@/lib/types";

/**
 * One row per bookable package (12 today), flattened from src/data/greedy-adventures.json by
 * `npm run db:seed`. The booking route loads the package from here and recomputes price and
 * eligibility server-side; it never trusts a price from the browser or the model.
 */
export const packages = pgTable("packages", {
  /** `${shortExperience}--${variantSlug}`, for example `sea-view-pattaya--eco`. */
  id: text("id").primaryKey(),
  experienceSlug: text("experience_slug").notNull(),
  experienceTitle: text("experience_title").notNull(),
  destination: text("destination").notNull(),
  country: text("country").notNull(),
  countryCode: char("country_code", { length: 2 }).notNull(),
  category: text("category", { enum: ["tandem", "course"] }).notNull(),
  name: text("name").notNull(),
  summary: text("summary"),
  /** Integer amount in the published currency. Never converted. */
  priceAmount: integer("price_amount").notNull(),
  currency: char("currency", { length: 3, enum: ["THB", "AED", "INR", "USD"] }).notNull(),
  /** Verbatim as displayed on the site, for example "฿9,500". */
  priceText: text("price_text").notNull(),
  priceUnit: text("price_unit"),
  durationText: text("duration_text"),
  altitudeFt: integer("altitude_ft"),
  inclusions: text("inclusions").array().notNull(),
  exclusions: text("exclusions").array().notNull(),
  heroImageUrl: text("hero_image_url"),
  gallery: jsonb("gallery").$type<Media[]>().notNull(),
  weightPolicy: jsonb("weight_policy").$type<WeightPolicy>().notNull(),
  minAge: integer("min_age"),
  guardianConsentBelow: integer("guardian_consent_below"),
  ageNote: text("age_note"),
  medicalNote: text("medical_note"),
  insuranceStatus: text("insurance_status", {
    enum: ["included", "not_provided", "unstated"],
  }).notNull(),
  badge: text("badge"),
  /** False once a re-scrape drops the package: it stays for old bookings but can no longer be booked. */
  active: boolean("active").notNull().default(true),
  sourceUrl: text("source_url").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

/**
 * A booking REQUEST, not a charge: the real site charges nothing online and the operator
 * confirms. Rows are written only by `/api/bookings`, which the browser calls when the user
 * clicks Confirm Booking. The assistant has no tool that can insert here.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human-friendly reference shown to the user, for example GA-7K2M9Q. */
    ref: text("ref").notNull().unique(),
    packageId: text("package_id")
      .notNull()
      .references(() => packages.id),
    travelDate: date("travel_date", { mode: "string" }).notNull(),
    participants: integer("participants").notNull(),
    leadName: text("lead_name").notNull(),
    leadEmail: text("lead_email").notNull(),
    leadPhone: text("lead_phone").notNull(),
    jumpers: jsonb("jumpers").$type<Jumper[]>().notNull(),
    /** Advisory result computed on the server from the package's published policy. */
    eligibility: jsonb("eligibility").$type<Eligibility>().notNull(),
    /** Server-side snapshot: price_amount x participants. Never client-supplied. */
    priceTotal: integer("price_total").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    status: text("status", { enum: ["requested", "confirmed", "cancelled"] })
      .notNull()
      .default("requested"),
    /** Makes Confirm idempotent: a double click or retry returns the same booking. */
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("bookings_participants_range", sql`${t.participants} between 1 and 6`),
    check("bookings_jumpers_match", sql`jsonb_array_length(${t.jumpers}) = ${t.participants}`),
  ],
);

/** The real site's "Request a call back" form: its only human channel. */
export const callbackRequests = pgTable("callback_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
  activity: text("activity"),
  question: text("question").notNull(),
  /** "site" for the contact dialog, "chat" for the assistant's handoff card. */
  source: text("source", { enum: ["site", "chat"] })
    .notNull()
    .default("site"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PackageRow = typeof packages.$inferSelect;
export type PackageInsert = typeof packages.$inferInsert;
export type BookingRow = typeof bookings.$inferSelect;
export type BookingInsert = typeof bookings.$inferInsert;
export type CallbackRow = typeof callbackRequests.$inferSelect;
export type CallbackInsert = typeof callbackRequests.$inferInsert;
