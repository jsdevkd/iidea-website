// GET /seminar-info?cohort=<slug>
// Public, read-only: price, schedule and seat availability for the landing page.
import { closedReason, loadCohort, seatsTaken } from "../_shared/db.ts";
import { handleError, json, preflight, PublicError } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  try {
    if (req.method !== "GET") throw new PublicError("Method not allowed", 405);
    const slug = new URL(req.url).searchParams.get("cohort") ?? "";
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) throw new PublicError("Unknown batch", 404);

    const cohort = await loadCohort({ slug });
    if (!cohort) throw new PublicError("Unknown batch", 404);

    const taken = await seatsTaken(cohort.id);
    const res = json(req, {
      cohort: cohort.slug,
      name: cohort.name,
      title: cohort.seminar.title,
      price_paise: cohort.price_paise,
      currency: cohort.currency,
      timezone: cohort.timezone,
      seat_limit: cohort.seat_limit,
      seats_left: Math.max(0, cohort.seat_limit - taken),
      closed_reason: closedReason(cohort, taken),
      registration_closes_at: cohort.registration_closes_at,
      sessions: cohort.sessions,
    });
    res.headers.set("Cache-Control", "public, max-age=30");
    return res;
  } catch (err) {
    return handleError(req, err);
  }
});
