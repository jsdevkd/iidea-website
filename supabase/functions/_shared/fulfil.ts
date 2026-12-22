// Payment → seat. Shared by verify-payment and razorpay-webhook, whichever
// arrives first. Safe to call any number of times for the same order:
//   1. mark_enrollment_paid() flips status to 'paid' at most once.
//   2. claim_fulfilment() gives one caller a 2-minute lock.
//   3. Each step (Zoom, email) runs only if it hasn't succeeded yet, so a
//      webhook retry finishes whatever an earlier attempt left undone.
import { db, loadCohort } from "./db.ts";
import { addRegistrant, zoomConfigured } from "./zoom.ts";
import { emailConfigured, notifyAdmins, sendConfirmation } from "./email.ts";

export type PaidEnrollment = {
  id: string; status: string; cohort_id: string; learner_id: string;
  amount_paise: number; currency: string; razorpay_payment_id: string | null;
  zoom_status: string; zoom_join_url: string | null; confirmation_email_sent_at: string | null;
  utm_source: string | null;
};

export async function markPaid(orderId: string, paymentId: string, amount: number | null): Promise<PaidEnrollment> {
  const { data, error } = await db.rpc("mark_enrollment_paid", {
    p_order_id: orderId, p_payment_id: paymentId, p_amount: amount,
  });
  if (error) throw error;
  return data as PaidEnrollment;
}

export async function fulfil(enrollment: PaidEnrollment): Promise<void> {
  if (enrollment.status !== "paid") return;
  const needsZoom = enrollment.zoom_status === "pending" || enrollment.zoom_status === "failed";
  const needsEmail = !enrollment.confirmation_email_sent_at;
  if (!needsZoom && !needsEmail) return;

  const { data: claimed, error: claimErr } = await db.rpc("claim_fulfilment", { p_enrollment_id: enrollment.id });
  if (claimErr) throw claimErr;
  if (!claimed) return; // another invocation is on it

  const cohort = await loadCohort({ id: enrollment.cohort_id });
  const { data: learner, error: lErr } = await db
    .from("learners").select("full_name, email, phone").eq("id", enrollment.learner_id).single();
  if (lErr || !cohort) throw lErr ?? new Error(`cohort ${enrollment.cohort_id} missing`);

  // ── Zoom ───────────────────────────────────────────────────────────────────
  let joinUrl = enrollment.zoom_join_url;
  let zoomStatus = enrollment.zoom_status;
  if (needsZoom) {
    if (!cohort.zoom_meeting_id || !zoomConfigured()) {
      // Not wired yet: staff add the learner by hand from the enrollments table.
      zoomStatus = "pending";
    } else {
      try {
        const r = await addRegistrant({
          kind: cohort.zoom_kind, meetingId: cohort.zoom_meeting_id,
          email: learner.email, fullName: learner.full_name, phone: learner.phone,
        });
        joinUrl = r.joinUrl;
        zoomStatus = "registered";
        await db.from("enrollments").update({
          zoom_status: "registered", zoom_registrant_id: r.registrantId, zoom_join_url: r.joinUrl, zoom_error: null,
        }).eq("id", enrollment.id);
      } catch (err) {
        console.error("zoom registration failed", enrollment.id, err);
        zoomStatus = "failed";
        await db.from("enrollments").update({ zoom_status: "failed", zoom_error: String(err).slice(0, 1000) })
          .eq("id", enrollment.id);
      }
    }
  }

  // ── Emails ─────────────────────────────────────────────────────────────────
  if (needsEmail && emailConfigured()) {
    try {
      await sendConfirmation({
        cohort, enrollmentId: enrollment.id, fullName: learner.full_name, email: learner.email,
        amountPaise: enrollment.amount_paise, currency: enrollment.currency,
        paymentId: enrollment.razorpay_payment_id ?? "", joinUrl,
      });
      await db.from("enrollments").update({ confirmation_email_sent_at: new Date().toISOString(), email_error: null })
        .eq("id", enrollment.id);
    } catch (err) {
      console.error("confirmation email failed", enrollment.id, err);
      await db.from("enrollments").update({ email_error: String(err).slice(0, 1000) }).eq("id", enrollment.id);
    }
    // Staff alert is best-effort and only sent alongside the first confirmation.
    await notifyAdmins({
      cohort, fullName: learner.full_name, email: learner.email, phone: learner.phone,
      amountPaise: enrollment.amount_paise, currency: enrollment.currency,
      utmSource: enrollment.utm_source, zoomStatus,
    }).catch((err) => console.error("admin notify failed", err));
  }

  // Release the lock so a later webhook retry can pick up anything that failed.
  await db.from("enrollments").update({ fulfilment_claimed_at: null }).eq("id", enrollment.id);
}
