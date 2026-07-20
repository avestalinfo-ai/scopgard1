# Certification Expiry Check — Edge Function

Scans `certifications` daily for instances expiring in 90/60/30/7 days,
writes rows to `notifications`, and emails the employee (+ their supervisor
and risk_manager/admin once inside 30 days) via Resend.

## Why Resend over Postmark (or Supabase's built-in SMTP)

- **Supabase's built-in SMTP** is meant for *auth* emails (confirmations,
  magic links) and is rate-limited in a way that isn't meant for
  transactional/bulk notification traffic — using it here risks throttling
  your login emails too.
- **Resend** has a generous free tier (3,000 emails/month), a simple single
  HTTP-call API (no SDK needed in a Deno Edge Function), and first-class
  support for the "from a verified domain" pattern EPC clients expect.
- **Postmark** is equally solid and arguably more mature for deliverability
  at scale, but costs from the first email (no free tier) and requires a
  bounce/complaint webhook setup for full compliance — more setup for a
  Phase 2.1 feature. If you already use Postmark for other transactional
  mail, swap the `sendEmail()` function in `index.ts` — the interface is a
  single `fetch()` call either way.

## Deploy

```bash
# From the project root (one-time CLI setup)
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF

# Apply the Phase 2.1 migration first (adds notifications, category, etc.)
supabase db push

# Deploy the function
supabase functions deploy certification-expiry-check --no-verify-jwt

# Set secrets (Resend is optional — omit it and the function still logs +
# writes in-app notifications, it just skips email sends)
supabase secrets set RESEND_API_KEY=re_your_key_here
supabase secrets set NOTIFY_FROM_EMAIL=alerts@yourdomain.com
```

## Schedule it (daily, via pg_cron + pg_net)

Run this once in the SQL Editor (requires the `pg_cron` and `pg_net`
extensions, both available on all Supabase plans):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'certification-expiry-check-daily',
  '0 6 * * *',  -- 06:00 UTC every day — adjust to your team's timezone
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/certification-expiry-check',
    headers := jsonb_build_object(
      'Authorization', 'Bearer YOUR-SERVICE-ROLE-KEY',
      'Content-Type', 'application/json'
    )
  );
  $$
);
```

Replace `YOUR-PROJECT-REF` and `YOUR-SERVICE-ROLE-KEY` (Project Settings →
API → `service_role` secret — never expose this key client-side).

To verify it's scheduled: `select * from cron.job;`
To see run history: `select * from cron.job_run_details order by start_time desc limit 20;`

## Manual test (without waiting for the cron)

```bash
curl -X POST https://YOUR-PROJECT-REF.supabase.co/functions/v1/certification-expiry-check \
  -H "Authorization: Bearer YOUR-SERVICE-ROLE-KEY"
```

Response shape:
```json
{ "ok": true, "processed": 2, "results": [ { "certificationId": "...", "employee": "Segun Alade", "daysLeft": 58, "threshold": 60, "notified": 2 } ] }
```
