// Shared HTTP helpers: CORS allow-list + JSON responses.
//
// ALLOWED_ORIGINS is a comma-separated list, e.g.
//   https://iidea.co.in,https://www.iidea.co.in,http://localhost:8000

const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://iidea.co.in,https://www.iidea.co.in")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (allowed.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

export function isAllowedOrigin(req: Request): boolean {
  return allowed.includes(req.headers.get("Origin") ?? "");
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

export function preflight(req: Request): Response | null {
  if (req.method !== "OPTIONS") return null;
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** Error whose message is safe to show the visitor. */
export class PublicError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function handleError(req: Request, err: unknown): Response {
  if (err instanceof PublicError) return json(req, { error: err.message }, err.status);
  console.error(err);
  return json(req, { error: "Something went wrong on our side. Please try again in a minute." }, 500);
}
