import { getDb } from "@/db";
import { callbackRequests } from "@/db/schema";
import { CallbackRequestSchema } from "@/lib/callbacks";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

/**
 * POST /api/callbacks: the real site's "Request a call back" form, from the contact dialog
 * ("site") and from the assistant's handoff card ("chat"). Only a person submitting the form
 * reaches this; the assistant cannot write here either.
 */
export async function POST(request: Request) {
  const limited = rateLimit(`callbacks:${clientIp(request)}`, { limit: 5, windowMs: 60_000 });
  if (!limited.ok) return tooManyRequests(limited.retryAfterSec);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }

  const parsed = CallbackRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "invalid",
        issues: parsed.error.issues.map((i) => ({ path: i.path, message: i.message })),
      },
      { status: 400 },
    );
  }

  // `website` is the honeypot (validated empty above) and is not stored.
  const { website: _website, ...fields } = parsed.data;
  void _website;

  try {
    await getDb().insert(callbackRequests).values(fields);
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("callback failed:", error);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
