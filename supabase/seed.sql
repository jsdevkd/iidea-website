-- ════════════════════════════════════════════════════════════════════════════
-- Seed: first seminar + first cohort.
-- PLACEHOLDER CONTENT — replace title, price, lessons, dates and Zoom meeting ID
-- with the confirmed details before launch. Keep the cohort slug in sync with
-- data-cohort on seminar.html.
-- ════════════════════════════════════════════════════════════════════════════

with s as (
  insert into public.seminars (slug, title, description, price_paise, gst_inclusive)
  values (
    'game-dev-live',
    'The 19th-Century Game Designer',
    'From opera to video games: the 150-year quest for a work of total art. A five-lesson live seminar on Zoom taught by iIDEA faculty.',
    199900,   -- ₹1,999 (paise)
    true
  )
  returning id
),
l as (
  insert into public.seminar_lessons (seminar_id, position, title, summary, duration_minutes)
  select s.id, v.position, v.title, v.summary, 90
  from s, (values
    (1, 'The Dream of Total Art',        'A 19th-century composer''s vision of one work that fuses music, image, story and space, and why it was bigger than opera.'),
    (2, 'Opera as an Immersion Machine', 'Darkened halls, hidden orchestras and stage illusions: how opera tried to pull the audience inside the work.'),
    (3, 'Cinema Gets Halfway',           'Film fused image, sound and story for a mass audience, yet the viewer still watched from outside the frame.'),
    (4, 'Games Close the Gap',           'Interactivity, explorable worlds and adaptive music: how video games finally put the audience inside the work.'),
    (5, 'Designing Total Art Today',     'Use the total-art lens on your own game ideas, and see where the form could go next.')
  ) as v(position, title, summary)
  returning id, seminar_id, position
),
c as (
  insert into public.cohorts (seminar_id, slug, name, status, seat_limit, registration_closes_at, zoom_kind, zoom_meeting_id)
  select s.id, 'total-art-dec-2026', 'December 2026', 'open', 100,
         '2026-12-12 10:00:00+05:30', 'meeting', null   -- set zoom_meeting_id once the Zoom meeting exists
  from s
  returning id
)
insert into public.cohort_sessions (cohort_id, lesson_id, starts_at, duration_minutes)
select c.id, l.id, v.starts_at::timestamptz, 90
from c, l
join (values
  (1, '2026-12-12 11:00:00+05:30'),
  (2, '2026-12-13 11:00:00+05:30'),
  (3, '2026-12-19 11:00:00+05:30'),
  (4, '2026-12-20 11:00:00+05:30'),
  (5, '2026-12-26 11:00:00+05:30')
) as v(position, starts_at) on v.position = l.position;
