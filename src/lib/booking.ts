import { z } from "zod";
import { PhoneSchema } from "./callbacks";

/**
 * Value shapes stored in the `bookings` table. Defined once with zod so the browser form, the
 * `/api/bookings` route (Phase 3) and the database column types all agree.
 */

export const JumperSchema = z.object({
  name: z.string().trim().min(1, "Enter the jumper's name").max(100),
  /** Whole kilograms, as the operators publish limits. */
  weightKg: z
    .number("Enter a weight in kg")
    .int("Use whole kilograms")
    .min(20, "Enter a weight between 20 and 300 kg")
    .max(300, "Enter a weight between 20 and 300 kg"),
  age: z
    .number("Enter an age")
    .int("Enter a whole number")
    .min(1, "Enter an age")
    .max(110, "Enter a valid age"),
  /** The jumper confirms they have declared any condition from the Terms (heart, respiratory, surgery, pregnancy, medication). */
  medicalDeclared: z.boolean(),
  notes: z.string().trim().max(500).optional(),
});
export type Jumper = z.infer<typeof JumperSchema>;

/**
 * Result of the advisory eligibility check, always computed on the server.
 * "ineligible" only when a stated limit is exceeded; anything unstated, banded or medical is
 * "needs_review". The operator decides on the day: this is never an approval.
 */
export const EligibilitySchema = z.object({
  status: z.enum(["ok", "needs_review", "ineligible"]),
  reasons: z.array(z.string()),
});
export type Eligibility = z.infer<typeof EligibilitySchema>;

export const BOOKING_STATUSES = ["requested", "confirmed", "cancelled"] as const;

// --- Booking request (browser -> POST /api/bookings) ---------------------------------------

export const MAX_PARTICIPANTS = 6;

/** Dates are plain YYYY-MM-DD strings (the `date` column), never timestamps. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(value: string): Date | null {
  if (!DATE_RE.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The dates the picker offers: tomorrow through 12 months out (UTC). The server accepts from
 * today (UTC) so a visitor ahead of UTC is never rejected for the date the picker gave them.
 */
export function bookableWindow(now: Date = new Date()): { min: string; max: string } {
  const tomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  const max = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 12, now.getUTCDate()));
  return { min: iso(tomorrow), max: iso(max) };
}

export function isBookableDate(value: string, now: Date = new Date()): boolean {
  const d = parseDate(value);
  if (!d) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return d >= today && iso(d) <= bookableWindow(now).max;
}

export const BookingRequestSchema = z
  .object({
    packageId: z.string().min(1).max(80),
    travelDate: z
      .string()
      .refine((v) => isBookableDate(v), "Choose a date from tomorrow to 12 months ahead"),
    participants: z.number().int().min(1).max(MAX_PARTICIPANTS),
    lead: z.object({
      name: z.string().trim().min(1, "Please enter your name").max(100),
      email: z.email("Enter a valid email").max(200),
      phone: PhoneSchema,
    }),
    jumpers: z.array(JumperSchema).min(1).max(MAX_PARTICIPANTS),
    /** The person confirmed they understand a "needs_review" result is advisory. */
    acknowledgedReview: z.boolean().default(false),
    /** One per Confirm attempt; a retry or double click returns the same booking. */
    idempotencyKey: z.uuid(),
    /** Honeypot: real people never see this field. Must stay empty. */
    website: z.string().max(0).optional(),
  })
  .refine((b) => b.jumpers.length === b.participants, {
    path: ["jumpers"],
    message: "Enter details for every jumper",
  });

export type BookingRequest = z.infer<typeof BookingRequestSchema>;
export type BookingRequestInput = z.input<typeof BookingRequestSchema>;

/** Price is per person as published; the total is always recomputed on the server. */
export function bookingTotal(priceAmount: number, participants: number): number {
  return priceAmount * participants;
}

/** Shape of a successful POST /api/bookings response. */
export interface BookingConfirmation {
  ref: string;
  status: (typeof BOOKING_STATUSES)[number];
  packageId: string;
  packageName: string;
  experienceTitle: string;
  travelDate: string;
  participants: number;
  priceTotal: number;
  currency: "THB" | "AED" | "INR" | "USD";
  eligibility: Eligibility;
  /** True when this Confirm was a repeat of one already stored. */
  duplicate: boolean;
}
