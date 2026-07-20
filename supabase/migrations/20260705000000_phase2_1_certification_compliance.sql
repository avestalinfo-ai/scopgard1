-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Phase 2.1: Certification Expiry Alerts + Compliance Reporting
-- Incremental migration on top of Phase 1 (20260704000000_phase1_cloud_core_hr.sql)
-- Safe to re-run.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Certification taxonomy ───────────────────────────────────────────────
alter table certifications
  add column if not exists category text not null default 'other';

do $$ begin
  alter table certifications
    add constraint certifications_category_check
    check (category in ('NACE','NDT','welding','rigging','ISO','HSE','other'));
exception when duplicate_object then null; end $$;

alter table certifications
  add column if not exists required_for_roles app_role[] not null default '{}';

-- Requirement-template rows (employee_id is null) describe what's mandatory
-- per role; instance rows (employee_id set) are an individual's actual cert.
alter table certifications alter column employee_id drop not null;

do $$ begin
  alter table certifications
    add constraint certifications_template_or_instance
    check ((employee_id is null) or (cardinality(required_for_roles) = 0));
exception when duplicate_object then null; end $$;

-- ─── 2. Notifications ─────────────────────────────────────────────────────────
create table if not exists notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  body text not null,
  severity text not null default 'info' check (severity in ('info','warning','critical')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on notifications(user_id, read_at);

create table if not exists certification_notification_log (
  certification_id uuid references certifications(id) on delete cascade,
  threshold_days int not null,
  sent_at timestamptz not null default now(),
  primary key (certification_id, threshold_days)
);

alter table notifications enable row level security;
alter table certification_notification_log enable row level security;

drop policy if exists "notifications_select_own" on notifications;
create policy "notifications_select_own" on notifications
  for select using (auth.uid() = user_id);

drop policy if exists "notifications_update_own_read_state" on notifications;
create policy "notifications_update_own_read_state" on notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- certification_notification_log: RLS enabled, no policies granted to
-- anon/authenticated — only the Edge Function's service-role key (which
-- bypasses RLS) may read/write it.

-- ─── 3. Updated certifications RLS (template rows readable by everyone) ──────
drop policy if exists "certs_select_hr_or_self" on certifications;
create policy "certs_select_hr_or_self" on certifications
  for select using (
    employee_id is null
    or current_role_id() in ('admin','quality_inspector','risk_manager','field_supervisor')
    or exists (select 1 from employees e where e.id = certifications.employee_id and e.user_id = auth.uid())
  );

-- ─── 4. Compliance helper view ────────────────────────────────────────────────
-- One row per (employee, required certification), showing whether they hold
-- a currently-valid instance of it. Used by the Compliance Dashboard and the
-- audit PDF export so the "who's missing what" logic lives in one place.
create or replace view certification_compliance as
select
  e.id as employee_id,
  e.name as employee_name,
  e.role_id,
  e.department,
  e.site_location,
  req.id as requirement_id,
  req.name as required_cert_name,
  req.category,
  inst.id as held_certification_id,
  inst.expiry_date,
  inst.status as held_status,
  coalesce(inst.status = 'valid', false) as is_compliant
from employees e
join certifications req
  on req.employee_id is null
  and e.role_id = any(req.required_for_roles)
left join lateral (
  select c.* from certifications c
  where c.employee_id = e.id and c.name = req.name
  order by c.expiry_date desc nulls last
  limit 1
) inst on true;

-- ═══════════════════════════════════════════════════════════════════════════
-- Next: deploy the certification-expiry-check Edge Function (see
-- supabase/functions/certification-expiry-check/README.md) and schedule it
-- with pg_cron — see README_CLOUD.md section "Phase 2.1 deployment".
-- ═══════════════════════════════════════════════════════════════════════════
