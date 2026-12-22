-- Lessons rewritten for "The 19th-Century Game Designer" theme, and a new
-- December batch replacing the expired November one.
-- PLACEHOLDER CONTENT (Nov 2026): improvised until the client sends the real
-- lesson outline and dates. seminar.html's fallback copy mirrors these rows.
-- On a fresh database (seed not yet loaded) every statement here is a no-op.

-- ── Lessons (shared by every batch of this seminar) ─────────────────────────
update public.seminar_lessons l
   set title = v.title, summary = v.summary
  from public.seminars s,
       (values
         (1, 'The Dream of Total Art',        'A 19th-century composer''s vision of one work that fuses music, image, story and space, and why it was bigger than opera.'),
         (2, 'Opera as an Immersion Machine', 'Darkened halls, hidden orchestras and stage illusions: how opera tried to pull the audience inside the work.'),
         (3, 'Cinema Gets Halfway',           'Film fused image, sound and story for a mass audience, yet the viewer still watched from outside the frame.'),
         (4, 'Games Close the Gap',           'Interactivity, explorable worlds and adaptive music: how video games finally put the audience inside the work.'),
         (5, 'Designing Total Art Today',     'Use the total-art lens on your own game ideas, and see where the form could go next.')
       ) as v(position, title, summary)
 where s.slug = 'game-dev-live'
   and l.seminar_id = s.id
   and l.position = v.position;

-- ── Retire the November batch (its dates have passed) ───────────────────────
update public.cohorts set status = 'closed'
 where slug = 'game-dev-live-nov-2026' and status = 'open';

-- ── December batch: weekends, 11:00 AM IST ──────────────────────────────────
insert into public.cohorts (seminar_id, slug, name, status, seat_limit, registration_closes_at, zoom_kind, zoom_meeting_id)
select s.id, 'total-art-dec-2026', 'December 2026', 'open', 100,
       '2026-12-12 10:00:00+05:30', 'meeting', null   -- set zoom_meeting_id once the Zoom meeting exists
  from public.seminars s
 where s.slug = 'game-dev-live'
on conflict (slug) do nothing;

insert into public.cohort_sessions (cohort_id, lesson_id, starts_at, duration_minutes)
select c.id, l.id, v.starts_at::timestamptz, 90
  from public.cohorts c
  join public.seminar_lessons l on l.seminar_id = c.seminar_id
  join (values
         (1, '2026-12-12 11:00:00+05:30'),
         (2, '2026-12-13 11:00:00+05:30'),
         (3, '2026-12-19 11:00:00+05:30'),
         (4, '2026-12-20 11:00:00+05:30'),
         (5, '2026-12-26 11:00:00+05:30')
       ) as v(position, starts_at) on v.position = l.position
 where c.slug = 'total-art-dec-2026'
on conflict (cohort_id, lesson_id) do nothing;
