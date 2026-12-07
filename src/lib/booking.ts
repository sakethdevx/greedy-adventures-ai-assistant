import { z } from "zod";

/**
 * Value shapes stored in the `bookings` table. Defined once with zod so the browser form, the
 * `/api/bookings` route (Phase 3) and the database column types all agree.
 */

export const JumperSchema = z.object({
  name: z.string().trim().min(1).max(100),
  /** Whole kilograms, as the operators publish limits. */
  weightKg: z.number().int().min(20).max(300),
  age: z.number().int().min(1).max(110),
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
