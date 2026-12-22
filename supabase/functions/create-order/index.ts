// POST /create-order
// Body: { cohort, name, email, phone, consent, utm?, referrer?, landing_path?, website? }
// Saves the learner, holds a seat for 20 minutes and returns a Razorpay order
// for Standard Checkout. The price always comes from the database.
import { closedReason, db, loadCohort, seatsTaken } from "../_shared/db.ts";
import { handleError, isAllowedOrigin, json, preflight, PublicError } from "../_shared/http.ts";
import { createOrder, keyId, razorpayConfigured } from "../_shared/razorpay.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function clean(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/\s+/g, " ");
  return s ? s.slice(0, max) : null;
}

/** Accepts 10-digit Indian mobiles (with or without +91 / 0) or any +E.164 number. */
function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(digits)) {
    return digits.startsWith("+91") && !/^\+91[6-9]\d{9}$/.test(digits) ? null : digits;
  }
  const local = digits.replace(/^(\+?91|0)/, "");
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  try {
    if (req.method !== "POST") throw new PublicError("Method not allowed", 405);
    if (!isAllowedOrigin(req)) throw new PublicError("Forbidden", 403);
    if (!razorpayConfigured()) {
      throw new PublicError("Online payment is being set up. Please WhatsApp us on +91 6260000646 to reserve your seat.", 503);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new PublicError("Invalid request");

    // Honeypot: humans never see this field. Pretend success-ish without creating anything.
    if (clean(body.website, 200)) throw new PublicError("Please try again.");

    const slug = clean(body.cohort, 80) ?? "";
    const name = clean(body.name, 80);
    const email = clean(body.email, 254)?.toLowerCase() ?? null;
    const phone = normalisePhone(String(body.phone ?? ""));

    if (!name || name.length < 2) throw new PublicError("Please enter your full name.");
    if (!email || !EMAIL_RE.test(email)) throw new PublicError("Please enter a valid email address.");
    if (!phone) throw new PublicError("Please enter a valid WhatsApp number.");
    if (body.consent !== true) throw new PublicError("Please accept the Terms and Privacy Policy to continue.");

    const cohort = await loadCohort({ slug });
    if (!cohort) throw new PublicError("This batch could not be found.", 404);
    const closed = closedReason(cohort, await seatsTaken(cohort.id));
    if (closed) throw new PublicError(closed, 409);

    // ── Learner (unique by email; latest name/phone wins) ────────────────────
    const { data: learner, error: lErr } = await db
      .from("learners")
      .upsert({ email, full_name: name, phone }, { onConflict: "email" })
      .select("id")
      .single();
    if (lErr) throw lErr;

    const { data: existing } = await db
      .from("enrollments").select("id")
      .eq("learner_id", learner.id).eq("cohort_id", cohort.id).eq("status", "paid")
      .maybeSingle();
    if (existing) {
      throw new PublicError("You're already registered for this batch. Check your email for the confirmation.", 409);
    }

    // ── Razorpay order ───────────────────────────────────────────────────────
    const utm = (typeof body.utm === "object" && body.utm) || {};
    const utmSource = clean(utm.source, 100);
    const order = await createOrder({
      amount: cohort.price_paise,
      currency: cohort.currency,
      receipt: `sem_${Date.now().toString(36)}_${crypto.randomUUID().slice(0, 6)}`,
      notes: {
        cohort: cohort.slug,
        learner_email: email,
        learner_phone: phone,
        utm_source: utmSource ?? "direct",
      },
    });

    const { error: eErr } = await db.from("enrollments").insert({
      learner_id: learner.id,
      cohort_id: cohort.id,
      amount_paise: cohort.price_paise,
      currency: cohort.currency,
      razorpay_order_id: order.id,
      utm_source: utmSource,
      utm_medium: clean(utm.medium, 100),
      utm_campaign: clean(utm.campaign, 150),
      utm_content: clean(utm.content, 150),
      utm_term: clean(utm.term, 150),
      referrer: clean(body.referrer, 500),
      landing_path: clean(body.landing_path, 500),
      consent_at: new Date().toISOString(),
    });
    if (eErr) throw eErr;

    return json(req, {
      key_id: keyId(),
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      name: "iIDEA",
      description: `${cohort.seminar.title} · ${cohort.name}`,
      prefill: { name, email, contact: phone },
    });
  } catch (err) {
    return handleError(req, err);
  }
});
