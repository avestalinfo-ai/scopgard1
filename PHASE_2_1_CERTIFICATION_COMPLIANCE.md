# Phase 2.1 — Certification Expiry Alerts + Compliance Reporting

Ships on top of Phase 1 (Cloud Core + HR module). Same rule as before: **runs
with zero setup in demo mode**, upgrades automatically once Supabase is
configured.

## What shipped

1. **Certification taxonomy** — `certifications.category` (NACE, NDT,
   welding, rigging, ISO, HSE, other) plus a requirement-template pattern:
   a certification row with `employee_id = null` and a populated
   `required_for_roles` array declares "role X must hold cert Y" — managed
   from the new **Role Requirements** panel at the top of the Skills &
   Certifications tab (admin/quality_inspector/risk_manager only).
2. **Automated expiry notifications**:
   - `supabase/functions/certification-expiry-check` — a Deno Edge Function,
     scheduled daily via `pg_cron` + `pg_net` (see its README.md for the
     exact SQL and deploy commands). Scans for 90/60/30/7-day thresholds,
     dedupes via `certification_notification_log`, writes to `notifications`,
     and emails via Resend (chosen over Postmark/Supabase SMTP — tradeoffs
     explained in that README).
   - **Notification bell** in the header (`src/components/hr/NotificationBell.tsx`)
     — unread badge, dropdown, mark-read / mark-all-read.
   - Demo mode: `computeDemoNotifications()` derives the same alerts
     client-side from local data so the bell isn't empty during a demo.
3. **Compliance Dashboard** (new HR sub-tab) — org-wide %, breakdown by
   department/role/site, at-risk list (≤30 days), category filter.
4. **Audit-ready PDF export** — `generateComplianceReport()`
   (`src/utils/complianceReportGenerator.ts`), landscape A4, two sections:
   per-employee compliance detail (sorted non-compliant first) and a full
   certification appendix. Follows the same jsPDF visual pattern as the
   existing invoice generator.
5. **RLS**: requirement-template rows are readable by any authenticated user
   (so any employee's UI can show what's required of their own role); actual
   certification instances stay restricted to
   admin/quality_inspector/risk_manager/field_supervisor or the employee
   themselves. `certification_notification_log` has RLS enabled with **no**
   policies — only the Edge Function's service-role key can touch it.

## Files added/changed

```
supabase/
  migrations/20260705000000_phase2_1_certification_compliance.sql   (new, incremental)
  schema.sql                                                          (updated for fresh installs)
  functions/certification-expiry-check/index.ts                     (new)
  functions/certification-expiry-check/README.md                    (new)
src/
  types/index.ts                        (+ category, requiredForRoles, AppNotification)
  data/defaults.ts                      (+ requirement-template seed data)
  utils/complianceEngine.ts             (new — pure calculation helpers)
  utils/complianceReportGenerator.ts    (new — PDF export)
  lib/supabase/notificationService.ts   (new)
  lib/supabase/hrService.ts             (updated upsertCertification)
  components/hr/NotificationBell.tsx    (new)
  components/hr/ComplianceDashboard.tsx (new)
  components/hr/SkillsCertifications.tsx (rewritten — category + templates)
  components/hr/HRHub.tsx               (+ Compliance sub-tab)
  components/layout/Header.tsx          (+ bell)
  store/index.ts                        (+ notifications state/actions)
```

## Deploy (in addition to Phase 1's setup)

```bash
supabase db push   # applies 20260705000000_phase2_1_certification_compliance.sql
supabase functions deploy certification-expiry-check --no-verify-jwt
supabase secrets set RESEND_API_KEY=re_xxx NOTIFY_FROM_EMAIL=alerts@yourdomain.com
# then run the pg_cron schedule SQL in functions/certification-expiry-check/README.md
```

If you skip the Resend key, everything still works — notifications still
land in-app, the function just logs "email skipped" instead of sending one.

## Test plan (minimum 3 roles)

| # | Role | Scenario | Expected result |
|---|---|---|---|
| 1 | **admin** | Open Skills & Certifications → Role Requirements → add "IRATA Rope Access L1" required for `field_operator`. Open Compliance Dashboard. | Requirement appears in the panel; Compliance Dashboard recalculates — any `field_operator` without a valid IRATA cert shows as non-compliant, dragging down their department/site %. |
| 2 | **admin** | Click "Export Compliance Report (PDF)". | PDF downloads with org-wide % in the header band, a per-employee detail table (non-compliant rows first), and a full certification appendix on a later page. |
| 3 | **field_operator** (e.g. Grace Bassey) | Log in, open Skills & Certifications. | Sees only their own certification instances (not the full roster); Role Requirements panel is hidden (view-only role, no manage permission). |
| 4 | **field_operator** with a cert expiring in ≤30 days | Open the app, check the header bell. | Unread badge shows a count; dropdown shows a "Certification expiring…" notification with the correct days-left; clicking it marks it read and the badge decrements. |
| 5 | **quality_inspector** | Open Compliance Dashboard. | Full org-wide breakdown visible (role has `manageCertifications` + `viewHR`); at-risk list shows all employees system-wide, not just their own. |
| 6 | **viewer** (no HR permissions) | Try to open the HR tab. | HR tab is hidden entirely from navigation (existing Phase 1 permission gate — `viewHR`/`manageHR`/`requestLeave`/`signOff` all false for `viewer`). |
| 7 | **admin**, cloud mode configured | Manually trigger the Edge Function via `curl` (see its README). | Response JSON lists processed certifications; a row appears in `notifications` for the affected employee (and their supervisor/risk_manager/admin if within 30 days); re-running immediately produces `processed: 0` for the same certs (dedupe log working). |
| 8 | **admin**, demo mode (no Supabase configured) | Open the app fresh, check the bell. | Notifications appear immediately from local sample data (Segun Alade's NACE cert is seeded as `expiring_soon`) with no network calls — confirms the demo-mode fallback works standalone. |
