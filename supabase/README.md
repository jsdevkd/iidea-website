# Seminar backend (Supabase)

Backend for `seminar.html`: registration, Razorpay payments, Zoom registration and confirmation emails. This folder is **not** deployed to `public_html`.

```
Browser ── seminar-info ──► price, dates, seats left
        ── create-order ──► learner saved, seat held 20 min, Razorpay order
        ── Razorpay Checkout (UPI / card / netbanking)
        ── verify-payment ─► signature + payment checked ─┐
Razorpay ─ razorpay-webhook ─► signature checked ────────┴► enrollment = paid (once)
                                                            ├► Zoom registrant (personal join link)
                                                            ├► confirmation email + .ics
                                                            └► staff notification email
```

Either path (browser or webhook) can complete the enrollment; both are idempotent, so duplicates are harmless and a closed tab loses nothing.

## Tables

| Table | Holds |
|---|---|
| `seminars` | Title, base price (paise) |
| `seminar_lessons` | The lesson definitions (position, title, summary) |
| `cohorts` | One run of a seminar: status, seat limit, Zoom meeting ID, optional price override |
| `cohort_sessions` | The dated lessons for a cohort |
| `learners` | Name, email (unique), WhatsApp number |
| `enrollments` | One row per checkout: payment status, Razorpay IDs, Zoom status, email status, UTM attribution, consent time |
| `payment_events` | Raw webhook log for dedupe and debugging |

RLS is on for every table with no policies, so only the Edge Functions (service role) can read or write. Staff can view data in the Supabase Table Editor until the admin panel exists.

**Useful views for staff:** in `enrollments`, filter `status = paid` for the attendee list, and `status = paid AND zoom_status <> registered` for anyone who needs adding to Zoom by hand.

## Setup

1. Install the CLI (`brew install supabase/tap/supabase`), then from `iidea-website/`:

   ```sh
   supabase link --project-ref <project-ref>
   supabase db push
   ```

2. Load the first seminar: edit `seed.sql` with the confirmed details and run it in the SQL editor.
3. Set secrets:

   ```sh
   supabase secrets set \
     ALLOWED_ORIGINS="https://iidea.co.in,https://www.iidea.co.in,http://localhost:8000" \
     RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=xxx RAZORPAY_WEBHOOK_SECRET=xxx \
     ZOOM_ACCOUNT_ID=xxx ZOOM_CLIENT_ID=xxx ZOOM_CLIENT_SECRET=xxx \
     RESEND_API_KEY=re_xxx EMAIL_FROM="iIDEA Seminars <seminars@iidea.co.in>" \
     EMAIL_REPLY_TO=admissions@iidea.co.in ADMIN_NOTIFY_EMAIL=admissions@iidea.co.in
   ```

4. Deploy: `supabase functions deploy` (uses `config.toml`, which turns JWT checks off; each function validates its own input).
5. In `assets/js/seminarPage.js`, set `API_BASE` to `https://<project-ref>.supabase.co/functions/v1`.

Until `API_BASE` is set, the page still renders and the form asks visitors to WhatsApp the team.

## Razorpay

- Dashboard → Webhooks → add `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`, set the secret, and enable `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
- Turn on automatic capture (Account & Settings → Payment capture). `verify-payment` captures authorized payments as a fallback.
- Test with `rzp_test_` keys first; switch to live keys after KYC.

## Zoom

- Create a **Server-to-Server OAuth** app (Zoom Marketplace) with scopes to add/update meeting registrants and read meetings (add report scopes later for attendance).
- Per cohort, create one **recurring meeting** (or webinar): Registration *Required*, *Attendees register once and can attend any of the occurrences*, Approval *Automatic*. Copy its meeting ID into `cohorts.zoom_meeting_id`.
- If Zoom isn't configured or the ID is empty, payments still succeed and `zoom_status` stays `pending` so staff can add the learner by hand.

## Email

Resend: verify `iidea.co.in` (adds SPF/DKIM DNS records). Confirmation emails include the schedule and an `.ics` file; Zoom sends the join link and reminders itself.

## New seminar or batch

Insert a `cohorts` row (and `cohort_sessions`) for a new batch of the same seminar; for a new seminar, add `seminars` + `seminar_lessons` first. Point the page's `data-cohort` at the new slug, or copy `seminar.html` for a different seminar.
