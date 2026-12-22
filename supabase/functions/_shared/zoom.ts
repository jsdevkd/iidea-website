// Zoom Server-to-Server OAuth + registrant management.
// Secrets: ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET
//
// The cohort's Zoom meeting must be a recurring meeting (or webinar) with
// Registration = Required, "Attendees register once and can attend any of the
// occurrences", and Approval = Automatic. Zoom then emails each registrant
// their personal join link and sends its own reminders.

let cached: { token: string; expiresAt: number } | null = null;

export function zoomConfigured(): boolean {
  return Boolean(Deno.env.get("ZOOM_ACCOUNT_ID") && Deno.env.get("ZOOM_CLIENT_ID") && Deno.env.get("ZOOM_CLIENT_SECRET"));
}

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const accountId = Deno.env.get("ZOOM_ACCOUNT_ID")!;
  const basic = btoa(`${Deno.env.get("ZOOM_CLIENT_ID")}:${Deno.env.get("ZOOM_CLIENT_SECRET")}`);
  const res = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
    { method: "POST", headers: { Authorization: `Basic ${basic}` } },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(`Zoom token → ${res.status}: ${JSON.stringify(data)}`);
  cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

async function zoom<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.zoom.us/v2${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return {} as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Zoom ${method} ${path} → ${res.status}: ${JSON.stringify(data)}`);
  return data as T;
}

function splitName(full: string): { first_name: string; last_name: string } {
  const parts = full.trim().split(/\s+/);
  const first_name = parts.shift() ?? full;
  return { first_name, last_name: parts.join(" ") || "-" };
}

export async function addRegistrant(input: {
  kind: "meeting" | "webinar"; meetingId: string; email: string; fullName: string; phone?: string;
}): Promise<{ registrantId: string; joinUrl: string }> {
  const base = input.kind === "webinar" ? "webinars" : "meetings";
  const data = await zoom<{ registrant_id?: string; id?: string | number; join_url: string }>(
    "POST",
    `/${base}/${encodeURIComponent(input.meetingId)}/registrants`,
    { email: input.email, ...splitName(input.fullName), phone: input.phone, auto_approve: true },
  );
  return { registrantId: String(data.registrant_id ?? data.id ?? ""), joinUrl: data.join_url };
}

export async function cancelRegistrant(input: {
  kind: "meeting" | "webinar"; meetingId: string; registrantId: string; email: string;
}): Promise<void> {
  const base = input.kind === "webinar" ? "webinars" : "meetings";
  await zoom("PUT", `/${base}/${encodeURIComponent(input.meetingId)}/registrants/status`, {
    action: "cancel",
    registrants: [{ id: input.registrantId, email: input.email }],
  });
}
