// Service-role Supabase client. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
// injected automatically into every Edge Function.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

export const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

export type Session = { position: number; title: string; summary: string | null; starts_at: string; duration_minutes: number };

export type CohortDetails = {
  id: string;
  slug: string;
  name: string;
  status: string;
  seat_limit: number;
  registration_closes_at: string | null;
  timezone: string;
  zoom_kind: "meeting" | "webinar";
  zoom_meeting_id: string | null;
  price_paise: number;
  currency: string;
  seminar: { id: string; slug: string; title: string; description: string | null; is_active: boolean };
  sessions: Session[];
};

/** Loads a cohort with its seminar and dated lessons, or null. */
export async function loadCohort(slugOrId: { slug?: string; id?: string }): Promise<CohortDetails | null> {
  let q = db
    .from("cohorts")
    .select(`
      id, slug, name, status, seat_limit, registration_closes_at, timezone,
      zoom_kind, zoom_meeting_id, price_paise_override,
      seminar:seminars ( id, slug, title, description, price_paise, currency, is_active ),
      cohort_sessions ( starts_at, duration_minutes, lesson:seminar_lessons ( position, title, summary ) )
    `);
  q = slugOrId.id ? q.eq("id", slugOrId.id) : q.eq("slug", slugOrId.slug!);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  if (!data) return null;

  // deno-lint-ignore no-explicit-any
  const row = data as any;
  const sessions: Session[] = (row.cohort_sessions ?? [])
    // deno-lint-ignore no-explicit-any
    .map((s: any) => ({
      position: s.lesson.position,
      title: s.lesson.title,
      summary: s.lesson.summary,
      starts_at: s.starts_at,
      duration_minutes: s.duration_minutes,
    }))
    .sort((a: Session, b: Session) => a.position - b.position);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    seat_limit: row.seat_limit,
    registration_closes_at: row.registration_closes_at,
    timezone: row.timezone,
    zoom_kind: row.zoom_kind,
    zoom_meeting_id: row.zoom_meeting_id,
    price_paise: row.price_paise_override ?? row.seminar.price_paise,
    currency: row.seminar.currency,
    seminar: {
      id: row.seminar.id,
      slug: row.seminar.slug,
      title: row.seminar.title,
      description: row.seminar.description,
      is_active: row.seminar.is_active,
    },
    sessions,
  };
}

export async function seatsTaken(cohortId: string): Promise<number> {
  const { data, error } = await db.rpc("cohort_seats_taken", { p_cohort_id: cohortId });
  if (error) throw error;
  return data as number;
}

/** Why registration is closed, or null if it's open. */
export function closedReason(c: CohortDetails, taken: number): string | null {
  if (!c.seminar.is_active || c.status !== "open") return "Registrations for this batch are closed.";
  if (c.registration_closes_at && new Date(c.registration_closes_at) <= new Date()) {
    return "Registrations for this batch are closed.";
  }
  if (taken >= c.seat_limit) return "This batch is full.";
  return null;
}
