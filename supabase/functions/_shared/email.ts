// Transactional email through Resend (https://resend.com).
// Secrets: RESEND_API_KEY, EMAIL_FROM (e.g. "iIDEA Seminars <seminars@iidea.co.in>"),
//          ADMIN_NOTIFY_EMAIL (optional, comma-separated), EMAIL_REPLY_TO (optional)
import type { CohortDetails, Session } from "./db.ts";

const SITE = "https://iidea.co.in";
const SUPPORT_PHONE = "+91 6260000646";

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export function formatSession(s: Session, tz: string): string {
  const d = new Date(s.starts_at);
  const date = new Intl.DateTimeFormat("en-IN", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
  return `${date}, ${time} IST`;
}

export function formatAmount(paise: number, currency: string): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(paise / 100);
}

// ── Calendar file ────────────────────────────────────────────────────────────
function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

export function buildIcs(c: CohortDetails, enrollmentId: string, joinUrl: string | null): string {
  const stamp = icsDate(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//iIDEA//Seminars//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const s of c.sessions) {
    const start = new Date(s.starts_at);
    const end = new Date(start.getTime() + s.duration_minutes * 60_000);
    const where = joinUrl ?? "Zoom (use the personal link Zoom emailed you)";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${enrollmentId}-${s.position}@iidea.co.in`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(end)}`,
      `SUMMARY:${icsText(`iIDEA · Lesson ${s.position}: ${s.title}`)}`,
      `DESCRIPTION:${icsText(`${c.seminar.title}\nJoin: ${where}`)}`,
      `LOCATION:${icsText(where)}`,
      "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Lesson starts in 30 minutes", "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// ── Send ─────────────────────────────────────────────────────────────────────
export function emailConfigured(): boolean {
  return Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("EMAIL_FROM"));
}

async function send(msg: {
  to: string[]; subject: string; html: string; text: string;
  attachments?: { filename: string; content: string }[];
}): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_FROM"),
      reply_to: Deno.env.get("EMAIL_REPLY_TO") || undefined,
      ...msg,
    }),
  });
  if (!res.ok) throw new Error(`Resend → ${res.status}: ${await res.text()}`);
}

export async function sendConfirmation(input: {
  cohort: CohortDetails; enrollmentId: string; fullName: string; email: string;
  amountPaise: number; currency: string; paymentId: string; joinUrl: string | null;
}): Promise<void> {
  const { cohort: c } = input;
  const first = input.fullName.split(/\s+/)[0];
  const rows = c.sessions.map((s) => `
    <tr>
      <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font:600 13px Arial,sans-serif;color:#4361ee;white-space:nowrap;vertical-align:top">L${s.position}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font:15px Arial,sans-serif;color:#0f172a">
        <strong>${esc(s.title)}</strong><br>
        <span style="color:#64748b;font-size:13px">${esc(formatSession(s, c.timezone))} · ${s.duration_minutes} min</span>
      </td>
    </tr>`).join("");

  const join = input.joinUrl
    ? `<p style="margin:0 0 20px"><a href="${esc(input.joinUrl)}" style="display:inline-block;background:#4361ee;color:#fff;text-decoration:none;font:700 14px Arial,sans-serif;letter-spacing:.06em;padding:14px 24px;border-radius:8px">YOUR ZOOM JOIN LINK</a></p>
       <p style="margin:0 0 20px;font:13px Arial,sans-serif;color:#64748b">This link is personal to you and works for all five lessons. Please don't share it.</p>`
    : `<p style="margin:0 0 20px;font:15px Arial,sans-serif;color:#0f172a">Zoom will email you a <strong>personal join link</strong> separately. It works for all five lessons. If it hasn't arrived within a few hours, reply to this email.</p>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f8fafc;padding:24px 12px">
  <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0">
    <tr><td style="padding:28px 28px 8px">
      <p style="margin:0 0 6px;font:700 11px Arial,sans-serif;letter-spacing:.22em;color:#4361ee">// SEAT CONFIRMED</p>
      <h1 style="margin:0 0 14px;font:800 24px Arial,sans-serif;color:#0f172a">You're in, ${esc(first)}.</h1>
      <p style="margin:0 0 20px;font:15px/1.55 Arial,sans-serif;color:#334155">Your seat for <strong>${esc(c.seminar.title)}</strong> (${esc(c.name)} batch) is confirmed. Add the attached calendar file so you don't miss a lesson.</p>
      ${join}
      <table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 20px">${rows}</table>
      <p style="margin:0 0 6px;font:13px Arial,sans-serif;color:#64748b">Paid ${esc(formatAmount(input.amountPaise, input.currency))} · Payment ID ${esc(input.paymentId)}</p>
      <p style="margin:0 0 24px;font:13px Arial,sans-serif;color:#64748b">Razorpay emails your payment receipt separately. Refund terms: <a href="${SITE}/refund-policy.html" style="color:#4361ee">${SITE}/refund-policy.html</a></p>
    </td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #e2e8f0;font:12px Arial,sans-serif;color:#94a3b8">
      iIDEA · International Institute of Design &amp; Entertainment Arts, Indore · ${SUPPORT_PHONE} (also on WhatsApp)
    </td></tr>
  </table></body></html>`;

  const text = [
    `You're in, ${first}.`,
    `Your seat for ${c.seminar.title} (${c.name}) is confirmed.`,
    input.joinUrl ? `Your personal Zoom link (all 5 lessons): ${input.joinUrl}` : "Zoom will email you a personal join link separately.",
    "",
    ...c.sessions.map((s) => `L${s.position} ${s.title}: ${formatSession(s, c.timezone)}`),
    "",
    `Paid ${formatAmount(input.amountPaise, input.currency)} · Payment ID ${input.paymentId}`,
    `Questions? ${SUPPORT_PHONE}`,
  ].join("\n");

  const ics = buildIcs(c, input.enrollmentId, input.joinUrl);
  await send({
    to: [input.email],
    subject: `Seat confirmed: ${c.seminar.title}`,
    html,
    text,
    attachments: [{ filename: "iidea-seminar.ics", content: btoa(String.fromCharCode(...new TextEncoder().encode(ics))) }],
  });
}

export async function notifyAdmins(input: {
  cohort: CohortDetails; fullName: string; email: string; phone: string;
  amountPaise: number; currency: string; utmSource: string | null; zoomStatus: string;
}): Promise<void> {
  const to = (Deno.env.get("ADMIN_NOTIFY_EMAIL") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!to.length) return;
  const lines = [
    `Seminar: ${input.cohort.seminar.title} (${input.cohort.name})`,
    `Name: ${input.fullName}`,
    `Email: ${input.email}`,
    `WhatsApp: ${input.phone}`,
    `Paid: ${formatAmount(input.amountPaise, input.currency)}`,
    `Source: ${input.utmSource ?? "direct"}`,
    `Zoom registration: ${input.zoomStatus}`,
  ];
  await send({
    to,
    subject: `New seminar enrollment: ${input.fullName}`,
    html: `<pre style="font:14px/1.6 monospace">${esc(lines.join("\n"))}</pre>`,
    text: lines.join("\n"),
  });
}
