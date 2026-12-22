// Razorpay REST + signature helpers.
// Secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET

const API = "https://api.razorpay.com/v1";

export const keyId = () => Deno.env.get("RAZORPAY_KEY_ID")!;

/** False until the client's Razorpay keys are added as secrets. */
export function razorpayConfigured(): boolean {
  return Boolean(Deno.env.get("RAZORPAY_KEY_ID") && Deno.env.get("RAZORPAY_KEY_SECRET"));
}
const keySecret = () => Deno.env.get("RAZORPAY_KEY_SECRET")!;

function authHeader(): string {
  return "Basic " + btoa(`${keyId()}:${keySecret()}`);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: authHeader(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Razorpay ${method} ${path} → ${res.status}: ${JSON.stringify(data)}`);
  }
  return data as T;
}

export type RzpOrder = { id: string; amount: number; currency: string; status: string };
export type RzpPayment = {
  id: string; order_id: string; amount: number; currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  email?: string; contact?: string;
};

export function createOrder(input: {
  amount: number; currency: string; receipt: string; notes: Record<string, string>;
}): Promise<RzpOrder> {
  return call<RzpOrder>("POST", "/orders", input);
}

export function fetchPayment(paymentId: string): Promise<RzpPayment> {
  return call<RzpPayment>("GET", `/payments/${encodeURIComponent(paymentId)}`);
}

export function capturePayment(paymentId: string, amount: number, currency: string): Promise<RzpPayment> {
  return call<RzpPayment>("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency });
}

// ── Signatures ───────────────────────────────────────────────────────────────
async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export async function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  return safeEqual(await hmacHex(keySecret(), `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook_secret). */
export async function verifyWebhookSignature(rawBody: string, signature: string) {
  return safeEqual(await hmacHex(Deno.env.get("RAZORPAY_WEBHOOK_SECRET")!, rawBody), signature);
}
