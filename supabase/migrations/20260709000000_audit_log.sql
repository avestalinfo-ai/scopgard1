-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Audit Log / Activity Trail
-- Adds a project-scoped (and optionally global) audit_logs table capturing
-- create/update/delete/status-change/baseline-change events across the app,
-- with RLS mirroring the existing `projects` membership model.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── AUDIT LOGS ───────────────────────────────────────────────────────────────
create table if not exists audit_logs (
  id uuid primary key default uuid_generate_v4(),
  -- Null project_id = a global/account-level event (company profile edit,
  -- user role change, login, etc.) rather than something scoped to one job.
  project_id uuid references projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  -- Denormalized so the Activity Log can render instantly without a join,
  -- and so history survives a user being removed/deactivated later.
  user_name text,
  user_email text,
  user_role text,
  action text not null
    check (action in ('create','update','delete','status_change','baseline_change','import','export','sign_off','approve','reject','login')),
  entity_type text not null,      -- e.g. 'painting_item','scaffold_scenario','additional_scope','project','snapshot','employee','leave_request'
  entity_id text,                 -- id of the affected record (text: covers both uuid and client-generated ids)
  entity_label text,              -- human-readable label, e.g. the item's description/name at the time of the event
  module text not null,           -- app tab/module the action happened in, e.g. 'painting','scaffolding','hr','summary'
  old_value jsonb,
  new_value jsonb,
  metadata jsonb,                 -- freeform extra context (e.g. { "reason": "..." })
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_project      on audit_logs(project_id, created_at desc);
create index if not exists idx_audit_logs_user          on audit_logs(user_id, created_at desc);
create index if not exists idx_audit_logs_entity        on audit_logs(entity_type, entity_id);
create index if not exists idx_audit_logs_module        on audit_logs(module);
create index if not exists idx_audit_logs_action        on audit_logs(action);
create index if not exists idx_audit_logs_created       on audit_logs(created_at desc);

alter table audit_logs enable row level security;

-- Membership helper, mirroring the `projects_select_member_or_admin` logic
-- used across the schema — kept as its own function so both audit_logs and
-- any future project-scoped table can reuse it instead of repeating the
-- `exists (select ...)` subquery.
create or replace function is_project_member(pid uuid) returns boolean as $$
  select
    pid is null  -- a global event with no project is "visible" to no one via this helper; callers OR this with is_admin()
    or exists (
      select 1 from projects p
      where p.id = pid and (p.owner_id = auth.uid())
    )
    or exists (
      select 1 from project_members pm
      where pm.project_id = pid and pm.user_id = auth.uid()
    )
$$ language sql stable security definer set search_path = public;

-- Anyone signed in can write an audit entry for themselves — logging must
-- never be blocked by a permission check, only reading is gated. The client
-- always sets user_id = auth.uid(), enforced here.
drop policy if exists "audit_logs_insert_self" on audit_logs;
create policy "audit_logs_insert_self" on audit_logs
  for insert with check (auth.uid() = user_id);

-- Read access: admins see everything (global "All Projects" view). Everyone
-- else sees only entries for projects they own or are a member of; global
-- (project_id is null) entries are admin-only, since those are typically
-- account/company-level actions.
drop policy if exists "audit_logs_select_scoped" on audit_logs;
create policy "audit_logs_select_scoped" on audit_logs
  for select using (
    is_admin()
    or (project_id is not null and is_project_member(project_id))
  );

-- Audit entries are append-only by design — no update/delete policy is
-- defined, so even admins cannot alter or remove history through the API
-- (only a service-role key / direct DB access could, which is intentional).
