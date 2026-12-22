-- Seminar renamed to "The 19th-Century Game Designer" (client copy, Nov 2026).
-- The title feeds the Razorpay checkout description and confirmation emails.
-- Slugs stay unchanged: seminar.html and existing enrollments reference them.
update public.seminars
   set title = 'The 19th-Century Game Designer',
       description = 'From opera to video games: the 150-year quest for a work of total art. A five-lesson live seminar on Zoom taught by iIDEA faculty.'
 where slug = 'game-dev-live';
