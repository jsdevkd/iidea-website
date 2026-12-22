// POST /verify-payment
// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
// Called by the page when Razorpay Checkout reports success. Never trusted on
// its own: the signature is checked, and the payment is re-read from Razorpay.
// The webhook does the same work independently, so a closed tab loses nothing.
import { db } from "../_shared/db.ts";
import { handleError, isAllowedOrigin, json, preflight, PublicError } from "../_shared/http.ts";
import { capturePayment, fetchPayment, verifyCheckoutSignature } from "../_shared/razorpay.ts";
import { fulfil, markPaid } from "../_shared/fulfil.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  try {
    if (req.method !== "POST") throw new PublicError("Method not allowed", 405);
    if (!isAllowedOrigin(req)) throw new PublicError("Forbidden", 403);

    const b = await req.json().catch(() => ({}));
    const orderId = String(b.razorpay_order_id ?? "");
    const paymentId = String(b.razorpay_payment_id ?? "");
    const signature = String(b.razorpay_signature ?? "");
    if (!orderId || !paymentId || !signature) throw new PublicError("Missing payment details.");

    if (!(await verifyCheckoutSignature(orderId, paymentId, signature))) {
      throw new PublicError("We couldn't verify this payment. If money was deducted, contact us and we'll sort it out.", 400);
    }

    const { data: enrollment } = await db
      .from("enrollments").select("amount_paise, currency").eq("razorpay_order_id", orderId).maybeSingle();
    if (!enrollment) throw new PublicError("Order not found.", 404);

    // Signature proves the pair is genuine; Razorpay tells us whether money moved.
    let payment = await fetchPayment(paymentId);
    if (payment.order_id !== orderId) throw new PublicError("Payment does not match this order.", 400);
    if (payment.status === "authorized") {
      payment = await capturePayment(paymentId, enrollment.amount_paise, enrollment.currency);
    }
    if (payment.status !== "captured") {
      return json(req, { status: "pending" }, 202); // webhook will finish it
    }

    const paid = await markPaid(orderId, paymentId, payment.amount);

    // Respond right away; Zoom + email continue in the background.
    const work = fulfil(paid).catch((err) => console.error("fulfil (verify) failed", err));
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(work);
    else await work;

    return json(req, { status: "paid" });
  } catch (err) {
    return handleError(req, err);
  }
});
