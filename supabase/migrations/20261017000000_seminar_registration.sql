-- ════════════════════════════════════════════════════════════════════════════
-- iIDEA seminar registration — core schema
-- ----------------------------------------------------------------------------
-- seminars ─┬─ seminar_lessons            (the 5 lesson definitions)
--           └─ cohorts ─── cohort_sessions (dated occurrences of each lesson)
-- learners ──── enrollments ──── cohorts   (one row per checkout attempt)
-- payment_events                           (raw Razorpay webhook log)
--
-- Every table has RLS enabled and NO policies: the browser never reads or
-- writes these tables directly. Only Edge Functions (service role) touch them.
-- The Phase 2 admin panel will add staff-only policies on top.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists citext;

-- ── updated_at helper ───────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ── Seminars ────────────────────────────────────────────────────────────────
create table public.seminars (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  title          text not null,
  description    text,
  price_paise    integer not null check (price_paise > 0),
  currency       text not null default 'INR',
  gst_inclusive  boolean not null default true,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.seminar_lessons (
  id                uuid primary key default gen_random_uuid(),
  seminar_id        uuid not null references public.seminars(id) on delete cascade,
  position          smallint not null check (position > 0),
  title             text not null,
  summary           text,
  duration_minutes  integer not null default 90 check (duration_minutes > 0),
  unique (seminar_id, position)
);

-- ── Cohorts (one run of a seminar, with its own dates, seats and Zoom) ──────
create table public.cohorts (
  id                      uuid primary key default gen_random_uuid(),
  seminar_id              uuid not null references public.seminars(id) on delete restrict,
  slug                    text not null unique,
  name                    text not null,
  status                  text not null default 'draft'
                          check (status in ('draft', 'open', 'closed', 'completed')),
  seat_limit              integer not null check (seat_limit > 0),
  price_paise_override    integer check (price_paise_override > 0),
  timezone                text not null default 'Asia/Kolkata',
  registration_closes_at  timestamptz,
  zoom_kind               text not null default 'meeting' check (zoom_kind in ('meeting', 'webinar')),
  zoom_meeting_id         text,          -- recurring meeting/webinar with registration enabled
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create table public.cohort_sessions (
  id                uuid primary key default gen_random_uuid(),
  cohort_id         uuid not null references public.cohorts(id) on delete cascade,
  lesson_id         uuid not null references public.seminar_lessons(id) on delete restrict,
  starts_at         timestamptz not null,
  duration_minutes  integer not null default 90 check (duration_minutes > 0),
  zoom_occurrence_id text,
  recording_url     text,
  unique (cohort_id, lesson_id)
);

create index cohort_sessions_cohort_starts_idx on public.cohort_sessions (cohort_id, starts_at);

-- ── Learners ────────────────────────────────────────────────────────────────
create table public.learners (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  email       citext not null unique,
  phone       text not null,                       -- E.164, e.g. +919876543210
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── Enrollments (one per checkout attempt; becomes the seat once paid) ──────
create table public.enrollments (
  id                          uuid primary key default gen_random_uuid(),
  learner_id                  uuid not null references public.learners(id) on delete restrict,
  cohort_id                   uuid not null references public.cohorts(id) on delete restrict,
  status                      text not null default 'pending'
                              check (status in ('pending', 'paid', 'failed', 'refunded', 'cancelled')),
  amount_paise                integer not null check (amount_paise > 0),
  currency                    text not null default 'INR',

  razorpay_order_id           text not null unique,
  razorpay_payment_id         text unique,          -- unique = a payment can enroll only once
  paid_at                     timestamptz,

  zoom_status                 text not null default 'pending'
                              check (zoom_status in ('pending', 'registered', 'failed', 'skipped', 'cancelled')),
  zoom_registrant_id          text,
  zoom_join_url               text,
  zoom_error                  text,

  confirmation_email_sent_at  timestamptz,
  email_error                 text,
  fulfilment_claimed_at       timestamptz,          -- short lock so verify + webhook don't double-send

  -- Attribution (first touch within the browser session)
  utm_source                  text,
  utm_medium                  text,
  utm_campaign                text,
  utm_content                 text,
  utm_term                    text,
  referrer                    text,
  landing_path                text,

  consent_at                  timestamptz not null, -- DPDP: when the learner agreed to Terms/Privacy
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

-- A learner can hold only one paid seat per cohort.
create unique index enrollments_one_paid_seat_idx
  on public.enrollments (learner_id, cohort_id) where status = 'paid';
create index enrollments_cohort_status_idx on public.enrollments (cohort_id, status);

-- ── Raw webhook log (dedupe + replay + debugging) ───────────────────────────
create table public.payment_events (
  id            uuid primary key default gen_random_uuid(),
  provider      text not null default 'razorpay',
  event_id      text not null unique,               -- X-Razorpay-Event-Id
  event_type    text not null,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  error         text
);

-- ── Triggers ────────────────────────────────────────────────────────────────
create trigger seminars_updated_at    before update on public.seminars    for each row execute function public.set_updated_at();
create trigger cohorts_updated_at     before update on public.cohorts     for each row execute function public.set_updated_at();
create trigger learners_updated_at    before update on public.learners    for each row execute function public.set_updated_at();
create trigger enrollments_updated_at before update on public.enrollments for each row execute function public.set_updated_at();

-- ── Seats ───────────────────────────────────────────────────────────────────
-- Paid seats, plus checkouts started in the last 20 minutes (a soft hold so the
-- last seat isn't sold twice while two people are on the Razorpay screen).
create or replace function public.cohort_seats_taken(p_cohort_id uuid)
returns integer language sql stable as $$
  select count(*)::integer
  from public.enrollments
  where cohort_id = p_cohort_id
    and (status = 'paid'
         or (status = 'pending' and created_at > now() - interval '20 minutes'));
$$;

-- ── Payment → enrollment transition (idempotent) ────────────────────────────
-- Called by both verify-payment (browser return) and razorpay-webhook.
-- Moves the enrollment to 'paid' at most once; later calls are no-ops that
-- still return the row so the caller can finish any outstanding fulfilment.
create or replace function public.mark_enrollment_paid(
  p_order_id    text,
  p_payment_id  text,
  p_amount      integer
) returns public.enrollments
language plpgsql security definer set search_path = public as $$
declare
  e public.enrollments;
begin
  select * into e from public.enrollments where razorpay_order_id = p_order_id for update;
  if not found then
    raise exception 'enrollment not found for order %', p_order_id using errcode = 'P0002';
  end if;

  if e.status in ('paid', 'refunded', 'cancelled') then
    return e;                                   -- already settled; idempotent
  end if;

  if p_amount is not null and p_amount <> e.amount_paise then
    raise exception 'amount mismatch for order % (expected %, got %)', p_order_id, e.amount_paise, p_amount;
  end if;

  update public.enrollments
     set status = 'paid',
         razorpay_payment_id = p_payment_id,
         paid_at = now()
   where id = e.id
  returning * into e;

  return e;
end $$;

-- Claims the right to send Zoom registration + emails for ~2 minutes.
create or replace function public.claim_fulfilment(p_enrollment_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  claimed uuid;
begin
  update public.enrollments
     set fulfilment_claimed_at = now()
   where id = p_enrollment_id
     and status = 'paid'
     and (fulfilment_claimed_at is null or fulfilment_claimed_at < now() - interval '2 minutes')
  returning id into claimed;
  return claimed is not null;
end $$;

-- ── Lock it down ────────────────────────────────────────────────────────────
alter table public.seminars         enable row level security;
alter table public.seminar_lessons  enable row level security;
alter table public.cohorts          enable row level security;
alter table public.cohort_sessions  enable row level security;
alter table public.learners         enable row level security;
alter table public.enrollments      enable row level security;
alter table public.payment_events   enable row level security;

revoke all on function public.mark_enrollment_paid(text, text, integer) from public, anon, authenticated;
revoke all on function public.claim_fulfilment(uuid)                    from public, anon, authenticated;
revoke all on function public.cohort_seats_taken(uuid)                  from public, anon, authenticated;
