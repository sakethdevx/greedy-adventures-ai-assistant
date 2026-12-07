import { z } from "zod";
import { buildBookingCard } from "@/lib/ai/card-data";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

/**
 * Read-only: the data for the booking card, built from the dataset. The Select button on a
 * package card calls this so opening the form is instant and costs no model tokens. It never
 * touches the database and creates nothing.
 */
const QuerySchema = z.object({ packageId: z.string().min(1).max(80) });

export async function GET(request: Request) {
  const limited = rateLimit(`booking-card:${clientIp(request)}`, { limit: 60, windowMs: 60_000 });
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);

  const parsed = QuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });

  const output = buildBookingCard({ packageId: parsed.data.packageId });
  if (output.status !== "ready") return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(output);
}
