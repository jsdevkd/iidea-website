// POST /razorpay-webhook — configured in Razorpay Dashboard → Webhooks.
// Events: payment.captured, order.paid, payment.failed, refund.processed
//
// Source of truth for enrollment. Returns non-2xx on transient failures so
// Razorpay retries; returns 200 for anything we've already handled.
import { db, loadCohort } from "../_shared/db.ts";
import { verifyWebhookSignature } from "../_shared/razorpay.ts";
import { fulfil, markPaid } from "../_shared/fulfil.ts";
import { cancelRegistrant, zoomConfigured } from "../_shared/zoom.ts";

const ok = (msg = "ok") => new Response(msg, { status: 200 });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  if (!Deno.env.get("RAZORPAY_WEBHOOK_SECRET")) return new Response("webhook not configured", { status: 503 });

  const raw = await req.text();
  const signature = req.headers.get("X-Razorpay-Signature") ?? "";
  if (!signature || !(await verifyWebhookSignature(raw, signature))) {
    return new Response("invalid signature", { status: 401 });
  }

  // deno-lint-ignore no-explicit-any
  let event: any;
  try { event = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }

  const eventId = req.headers.get("X-Razorpay-Event-Id") ?? `${event.event}:${event.created_at}:${crypto.randomUUID()}`;

  // ── Log + dedupe ───────────────────────────────────────────────────────────
  const { data: existing } = await db.from("payment_events").select("id, processed_at").eq("event_id", eventId).maybeSingle();
  if (existing?.processed_at) return ok("duplicate");
  if (!existing) {
    const { error } = await db.from("payment_events").insert({ event_id: eventId, event_type: event.event, payload: event });
    if (error && error.code !== "23505") return new Response("db error", { status: 500 });
  }

  try {
    const payment = event.payload?.payment?.entity;

    switch (event.event) {
      case "payment.captured":
      case "order.paid": {
        if (!payment?.order_id) break;
        const { data: e } = await db.from("enrollments").select("id").eq("razorpay_order_id", payment.order_id).maybeSingle();
        if (!e) break; // not one of ours (e.g. another product on the same Razorpay account)
        const paid = await markPaid(payment.order_id, payment.id, payment.amount);
        await fulfil(paid);
        break;
      }

      case "payment.failed": {
        if (!payment?.order_id) break;
        // Only a pending checkout becomes failed; the learner can still retry and pay.
        await db.from("enrollments").update({ status: "failed" })
          .eq("razorpay_order_id", payment.order_id).eq("status", "pending");
        break;
      }

      case "refund.processed": {
        const refund = event.payload?.refund?.entity;
        if (!refund?.payment_id) break;
        const { data: e } = await db.from("enrollments")
          .select("id, cohort_id, amount_paise, zoom_registrant_id, learner:learners(email)")
          .eq("razorpay_payment_id", refund.payment_id).maybeSingle();
        if (!e) break;
        // Partial refunds keep the seat; a full refund releases it.
        if (refund.amount < e.amount_paise) break;
        await db.from("enrollments").update({ status: "refunded" }).eq("id", e.id);

        const cohort = await loadCohort({ id: e.cohort_id });
        if (cohort?.zoom_meeting_id && e.zoom_registrant_id && zoomConfigured()) {
          try {
            await cancelRegistrant({
              kind: cohort.zoom_kind, meetingId: cohort.zoom_meeting_id,
              // deno-lint-ignore no-explicit-any
              registrantId: e.zoom_registrant_id, email: (e.learner as any).email,
            });
            await db.from("enrollments").update({ zoom_status: "cancelled" }).eq("id", e.id);
          } catch (err) {
            console.error("zoom cancel failed", e.id, err);
          }
        }
        break;
      }
    }

    await db.from("payment_events").update({ processed_at: new Date().toISOString(), error: null }).eq("event_id", eventId);
    return ok();
  } catch (err) {
    console.error("webhook processing failed", eventId, err);
    await db.from("payment_events").update({ error: String(err).slice(0, 1000) }).eq("event_id", eventId);
    return new Response("retry", { status: 500 }); // Razorpay retries with backoff
  }
});
