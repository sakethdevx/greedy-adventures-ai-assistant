import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { bookings, packages, type BookingRow } from "@/db/schema";
import {
  BookingRequestSchema,
  bookingTotal,
  type BookingConfirmation,
  type BookingRequest,
} from "@/lib/booking";
import { evaluateEligibility, type EligibilityPolicy } from "@/lib/eligibility";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

/**
 * POST /api/bookings: the ONLY place a booking is written, and it runs only when a person
 * clicks Confirm Booking. The assistant has no tool that reaches here or the database.
 *
 * It trusts nothing from the browser except what the person typed:
 *  - re-validates the whole body with zod (honeypot, ranges, date window)
 *  - loads the package from the database and recomputes price and eligibility from it
 *    (any price the client sends is not even part of the schema)
 *  - is idempotent on `idempotencyKey`: a double click or retry returns the same booking
 */

// 31 unambiguous characters (no 0/O, 1/I/L): GA-7K2M9Q
const REF_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function newRef(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `GA-${Array.from(bytes, (b) => REF_CHARS[b % REF_CHARS.length]).join("")}`;
}

const isUniqueViolation = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status });

function confirmation(
  row: BookingRow,
  pkg: { name: string; experienceTitle: string },
  duplicate: boolean,
): BookingConfirmation {
  return {
    ref: row.ref,
    status: row.status,
    packageId: row.packageId,
    packageName: pkg.name,
    experienceTitle: pkg.experienceTitle,
    travelDate: row.travelDate,
    participants: row.participants,
    priceTotal: row.priceTotal,
    currency: row.currency as BookingConfirmation["currency"],
    eligibility: row.eligibility,
    duplicate,
  };
}

export async function POST(request: Request) {
  const limited = rateLimit(`bookings:${clientIp(request)}`, { limit: 10, windowMs: 60_000 });
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "bad_request");
  }

  const parsed = BookingRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, "invalid", {
      issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
    });
  }
  const req = parsed.data;

  try {
    const db = getDb();

    // A repeat of an earlier Confirm (double click, retry after a lost response).
    const existing = await findByKey(req.idempotencyKey);
    if (existing) return repeat(existing, req);

    const [pkg] = await db.select().from(packages).where(eq(packages.id, req.packageId)).limit(1);
    if (!pkg) return fail(404, "package_not_found");
    if (!pkg.active) return fail(409, "package_unavailable");

    // Recomputed here from the stored policy. The card's version is only a hint.
    const policy: EligibilityPolicy = {
      weight: pkg.weightPolicy,
      minAge: pkg.minAge,
      guardianConsentBelow: pkg.guardianConsentBelow,
      medicalNote: pkg.medicalNote,
    };
    const eligibility = evaluateEligibility(policy, req.jumpers);
    if (eligibility.status === "ineligible") return fail(422, "ineligible", { eligibility });
    if (eligibility.status === "needs_review" && !req.acknowledgedReview) {
      return fail(409, "needs_acknowledgement", { eligibility });
    }

    const values = {
      packageId: pkg.id,
      travelDate: req.travelDate,
      participants: req.participants,
      leadName: req.lead.name,
      leadEmail: req.lead.email,
      leadPhone: req.lead.phone,
      jumpers: req.jumpers,
      eligibility,
      // Server-side snapshot: stored price x headcount. Never client-supplied.
      priceTotal: bookingTotal(pkg.priceAmount, req.participants),
      currency: pkg.currency,
      idempotencyKey: req.idempotencyKey,
    };

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const [row] = await db
          .insert(bookings)
          .values({ ...values, ref: newRef() })
          .onConflictDoNothing({ target: bookings.idempotencyKey })
          .returning();
        if (row) return Response.json(confirmation(row, pkg, false), { status: 201 });
        // Lost a race with an identical Confirm: return the winner.
        const winner = await findByKey(req.idempotencyKey);
        if (winner) return repeat(winner, req);
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Either a concurrent identical Confirm won, or the reference collided (about 1 in
        // 900 million). Return the winner if there is one, otherwise try a new reference.
        const winner = await findByKey(req.idempotencyKey);
        if (winner) return repeat(winner, req);
      }
    }
    return fail(503, "try_again");
  } catch (error) {
    console.error("booking failed:", error);
    return fail(500, "server_error");
  }
}

/**
 * A repeated key must mean the same booking. If the details differ, the key was reused for a
 * different request: refuse instead of showing someone another booking's data.
 */
function repeat(stored: StoredBooking, req: BookingRequest): Response {
  const same =
    stored.confirmation.packageId === req.packageId &&
    stored.confirmation.travelDate === req.travelDate &&
    stored.confirmation.participants === req.participants &&
    stored.leadEmail === req.lead.email &&
    stored.leadPhone === req.lead.phone;
  return same
    ? Response.json(stored.confirmation, { status: 200 })
    : fail(409, "idempotency_key_reused");
}

interface StoredBooking {
  confirmation: BookingConfirmation;
  leadEmail: string;
  leadPhone: string;
}

async function findByKey(key: string): Promise<StoredBooking | null> {
  const db = getDb();
  const [row] = await db
    .select({ booking: bookings, name: packages.name, experienceTitle: packages.experienceTitle })
    .from(bookings)
    .innerJoin(packages, eq(packages.id, bookings.packageId))
    .where(eq(bookings.idempotencyKey, key))
    .limit(1);
  return row
    ? {
        confirmation: confirmation(row.booking, row, true),
        leadEmail: row.booking.leadEmail,
        leadPhone: row.booking.leadPhone,
      }
    : null;
}
