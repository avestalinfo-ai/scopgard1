-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Phase 2: Multi-tenant Organizations + Org-level RBAC
-- Run AFTER schema.sql and all prior migrations. Idempotent: safe to re-run.
--
-- ─── WHAT THIS ADDS ───────────────────────────────────────────────────────────
--   organizations   — a tenant ("company workspace"). Users create or join one.
--   org_members     — many-to-many: which users belong to which orgs, and at
--                     what org-level tier: 'super_admin' | 'admin' | 'member'.
--                     This is DELIBERATELY separate from `profiles.role`
--                     (app_role: admin/estimator/procurement/hse/etc.), which
--                     keeps driving the existing feature-level PermissionKey
--                     system client-side. org_role governs org-administrative
--                     capability (invite people, manage subscription, approve
--                     designations/baselines); app_role keeps governing what
--                     a signed-in person can DO inside a project.
--   org_invites     — pending email invitations to join an org at a given tier.
--   org_id columns  — added to projects, employees, teams, leave_requests,
--                     certifications, sign_offs, notifications, designations,
--                     usage_events. NOT added to profiles or project_members/
--                     project_snapshots: profiles are people (who can belong
--                     to more than one org via org_members), and members/
--                     snapshots inherit their org through project_id.
--
-- ─── IMPORTANT — READ BEFORE RUNNING ON A LIVE DATABASE ─────────────────────
--   1. THIS IS THE ONE INTENTIONAL BEHAVIOR CHANGE: today, `is_admin()`
--      (profiles.role = 'admin') can see and manage EVERYTHING in the
--      database — there's no tenant boundary yet, so that's fine. Once orgs
--      exist, a plain org 'admin' should only see THEIR org's data. To avoid
--      silently locking out your existing admins the moment this migration
--      runs, every profile that currently has role='admin' is granted the
--      new `is_platform_super_admin` flag below (full cross-org access,
--      equivalent to today's behavior). Review the "PLATFORM SUPER ADMIN
--      BACKFILL" step and consciously decide who should keep that flag —
--      it is powerful and meant for your own platform operators, not every
--      org's admin.
--   2. Existing rows are backfilled into one "Default Organization" so
--      nothing currently in the database becomes invisible. New rows that
--      don't explicitly set org_id are auto-assigned (via trigger) to the
--      inserting user's first org membership, so the existing client keeps
--      working without changes — but you should still plan to update the
--      client to set org_id explicitly and add an org switcher (see
--      README_CLOUD.md → "Workflow Guide → Organizations").
--   3. Run this on staging first. RLS policy changes are security-critical;
--      verify with a non-super-admin test account before rolling to prod.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── ORG ROLE ENUM ────────────────────────────────────────────────────────────
do $$ begin
  create type org_role as enum ('super_admin', 'admin', 'member');
exception when duplicate_object then null; end $$;

-- ─── ORGANIZATIONS ────────────────────────────────────────────────────────────
create table if not exists organizations (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text unique,
  owner_id uuid references profiles(id),
  subscription_tier text not null default 'free'
    check (subscription_tier in ('free','team','business','enterprise')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── ORG MEMBERS ──────────────────────────────────────────────────────────────
create table if not exists org_members (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role org_role not null default 'member',
  invited_by uuid references profiles(id),
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists idx_org_members_user on org_members(user_id);
create index if not exists idx_org_members_org on org_members(org_id);

-- Platform-level super admin — distinct from an org's 'super_admin' tier.
-- Grants cross-org visibility (e.g. Anthropic/Avescor-side platform
-- operators). Nobody has this by default; see backfill step below for the
-- one-time exception that preserves current admins' current access.
alter table profiles add column if not exists is_platform_super_admin boolean not null default false;

-- ─── ORG INVITES ──────────────────────────────────────────────────────────────
create table if not exists org_invites (
  id uuid primary key default uuid_generate_v4(),
  org_id uuid not null references organizations(id) on delete cascade,
  email text not null,
  role org_role not null default 'member',
  token uuid not null default uuid_generate_v4(),
  invited_by uuid references profiles(id),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  unique (org_id, email, status)
);

create index if not exists idx_org_invites_email on org_invites(email);
create index if not exists idx_org_invites_token on org_invites(token);

-- ─── ORG-SCOPING COLUMNS ON EXISTING TABLES ────────────────────────────────────
alter table projects            add column if not exists org_id uuid references organizations(id);
alter table employees           add column if not exists org_id uuid references organizations(id);
alter table teams               add column if not exists org_id uuid references organizations(id);
alter table leave_requests      add column if not exists org_id uuid references organizations(id);
alter table certifications      add column if not exists org_id uuid references organizations(id);
alter table sign_offs           add column if not exists org_id uuid references organizations(id);
alter table notifications       add column if not exists org_id uuid references organizations(id);
alter table usage_events        add column if not exists org_id uuid references organizations(id);
alter table public.designations add column if not exists org_id uuid references organizations(id);

create index if not exists idx_projects_org       on projects(org_id);
create index if not exists idx_employees_org      on employees(org_id);
create index if not exists idx_teams_org          on teams(org_id);
create index if not exists idx_leave_org          on leave_requests(org_id);
create index if not exists idx_certifications_org on certifications(org_id);
create index if not exists idx_signoffs_org       on sign_offs(org_id);
create index if not exists idx_notifications_org  on notifications(org_id);
create index if not exists idx_usage_events_org   on usage_events(org_id);
create index if not exists idx_designations_org   on public.designations(org_id);

-- ─── ONE-TIME BACKFILL: DEFAULT ORGANIZATION ───────────────────────────────────
do $$
declare
  default_org_id uuid;
  earliest_admin uuid;
begin
  -- Only run the backfill once (idempotent: skip if a "Default Organization"
  -- already exists — re-running this migration won't create duplicates or
  -- re-touch rows that already have an org_id).
  select id into default_org_id from organizations where name = 'Default Organization' limit 1;

  if default_org_id is null then
    select id into earliest_admin from profiles where role = 'admin' order by created_at asc limit 1;

    insert into organizations (name, slug, owner_id, subscription_tier)
    values ('Default Organization', 'default', earliest_admin, 'free')
    returning id into default_org_id;

    -- Every existing profile becomes a member of the default org so nothing
    -- they previously had access to disappears. Existing app_role='admin'
    -- profiles become org 'admin' for this org too (on top of the platform
    -- super-admin flag below, which is what actually preserves cross-tenant
    -- reach — org 'admin' alone is intentionally org-scoped).
    insert into org_members (org_id, user_id, role)
    select default_org_id, id, (case when role = 'admin' then 'admin' else 'member' end)::org_role
    from profiles
    on conflict (org_id, user_id) do nothing;

    update projects            set org_id = default_org_id where org_id is null;
    update employees           set org_id = default_org_id where org_id is null;
    update teams                set org_id = default_org_id where org_id is null;
    update leave_requests      set org_id = default_org_id where org_id is null;
    update certifications      set org_id = default_org_id where org_id is null;
    update sign_offs           set org_id = default_org_id where org_id is null;
    update notifications       set org_id = default_org_id where org_id is null;
    update usage_events        set org_id = default_org_id where org_id is null;
    update public.designations set org_id = default_org_id where org_id is null;
  end if;
end $$;

-- ─── PLATFORM SUPER ADMIN BACKFILL ──────────────────────────────────────────────
-- Preserves today's behavior for whoever currently has role='admin': full
-- cross-org visibility, same as before this migration. Revisit this list —
-- see the notice at the top of this file.
update profiles set is_platform_super_admin = true where role = 'admin';

-- ─── AUTO-ASSIGN org_id ON INSERT WHEN NOT PROVIDED ────────────────────────────
-- Keeps the current (not-yet-org-aware) client working: if a row is inserted
-- without an explicit org_id, default it to the inserting user's first org
-- membership. New client code should set org_id explicitly once an org
-- switcher exists (see README_CLOUD.md), but nothing breaks in the meantime.
create or replace function set_default_org_id() returns trigger as $$
begin
  if new.org_id is null then
    select org_id into new.org_id from org_members where user_id = auth.uid() order by joined_at asc limit 1;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

do $$
declare t text;
begin
  foreach t in array array['projects','employees','teams','leave_requests','certifications','sign_offs','notifications','usage_events']
  loop
    execute format('drop trigger if exists trg_default_org_id on %I', t);
    execute format('create trigger trg_default_org_id before insert on %I for each row execute procedure set_default_org_id()', t);
  end loop;
end $$;

drop trigger if exists trg_default_org_id on public.designations;
create trigger trg_default_org_id before insert on public.designations
  for each row execute procedure set_default_org_id();

-- ─── HELPER FUNCTIONS ───────────────────────────────────────────────────────────
-- All orgs the current user belongs to (a user may belong to more than one).
-- SECURITY DEFINER is required here, not just a style choice: org_members
-- and organizations have RLS policies that call these same helpers, so a
-- non-definer function querying org_members from inside a policy would
-- re-trigger org_members' own RLS policy → infinite recursion. This mirrors
-- the existing is_project_member() pattern in 20260709000000_audit_log.sql.
create or replace function current_user_org_ids() returns setof uuid as $$
  select org_id from org_members where user_id = auth.uid();
$$ language sql stable security definer set search_path = public;

create or replace function is_org_member(target_org uuid) returns boolean as $$
  select exists (select 1 from org_members where org_id = target_org and user_id = auth.uid());
$$ language sql stable security definer set search_path = public;

create or replace function is_org_admin(target_org uuid) returns boolean as $$
  select exists (
    select 1 from org_members
    where org_id = target_org and user_id = auth.uid() and role in ('admin','super_admin')
  );
$$ language sql stable security definer set search_path = public;

create or replace function is_org_super_admin(target_org uuid) returns boolean as $$
  select exists (
    select 1 from org_members
    where org_id = target_org and user_id = auth.uid() and role = 'super_admin'
  );
$$ language sql stable security definer set search_path = public;

create or replace function is_platform_super_admin() returns boolean as $$
  select coalesce((select is_platform_super_admin from profiles where id = auth.uid()), false);
$$ language sql stable security definer set search_path = public;

-- ─── BUGFIX (found while testing the policies below) ───────────────────────────
-- `projects` and `project_members` each had a raw cross-table EXISTS() lookup
-- in their RLS policies pointing at the other table (projects_select checks
-- project_members; project_members_manage checks projects' owner_id). Under
-- RLS, a plain subquery against a protected table re-triggers that table's
-- own policies — which here loops back to the first table — causing
-- "infinite recursion detected in policy" for any real (non-superuser)
-- session. This is pre-existing and unrelated to organizations; it just
-- happens to sit directly in the policies this migration needs to extend.
-- Fixed the standard way: SECURITY DEFINER helpers bypass RLS on their own
-- internal query, breaking the cycle.
create or replace function is_project_owner(target_project uuid) returns boolean as $$
  select exists (select 1 from projects p where p.id = target_project and p.owner_id = auth.uid());
$$ language sql stable security definer set search_path = public;

create or replace function is_project_member_direct(target_project uuid) returns boolean as $$
  select exists (select 1 from project_members pm where pm.project_id = target_project and pm.user_id = auth.uid());
$$ language sql stable security definer set search_path = public;

drop policy if exists "project_members_manage_owner_or_admin" on project_members;
create policy "project_members_manage_owner_or_admin" on project_members
  for all using (is_admin() or is_project_owner(project_members.project_id))
  with check (is_admin() or is_project_owner(project_members.project_id));

-- ─── RLS: ORGANIZATIONS / MEMBERS / INVITES ────────────────────────────────────
alter table organizations enable row level security;
alter table org_members    enable row level security;
alter table org_invites    enable row level security;

drop policy if exists "organizations_select_member" on organizations;
create policy "organizations_select_member" on organizations
  for select using (is_platform_super_admin() or is_org_member(id));

drop policy if exists "organizations_insert_any_authenticated" on organizations;
create policy "organizations_insert_any_authenticated" on organizations
  for insert with check (owner_id = auth.uid());

drop policy if exists "organizations_update_admin" on organizations;
create policy "organizations_update_admin" on organizations
  for update using (is_platform_super_admin() or is_org_admin(id));

drop policy if exists "organizations_delete_super_admin" on organizations;
create policy "organizations_delete_super_admin" on organizations
  for delete using (is_platform_super_admin() or is_org_super_admin(id));

drop policy if exists "org_members_select" on org_members;
create policy "org_members_select" on org_members
  for select using (is_platform_super_admin() or is_org_member(org_id));

drop policy if exists "org_members_manage_admin" on org_members;
create policy "org_members_manage_admin" on org_members
  for all using (is_platform_super_admin() or is_org_admin(org_id))
  with check (is_platform_super_admin() or is_org_admin(org_id));

drop policy if exists "org_invites_select_admin" on org_invites;
create policy "org_invites_select_admin" on org_invites
  for select using (is_platform_super_admin() or is_org_admin(org_id));

drop policy if exists "org_invites_manage_admin" on org_invites;
create policy "org_invites_manage_admin" on org_invites
  for all using (is_platform_super_admin() or is_org_admin(org_id))
  with check (is_platform_super_admin() or is_org_admin(org_id));

-- ─── RPCs ─────────────────────────────────────────────────────────────────────
-- Create an org and make the caller its super_admin in one transaction —
-- backs the "create a team/organization" UI flow.
create or replace function create_organization(org_name text)
returns uuid
security definer
set search_path = public
language plpgsql
as $$
declare new_org_id uuid;
begin
  insert into organizations (name, owner_id) values (org_name, auth.uid()) returning id into new_org_id;
  insert into org_members (org_id, user_id, role) values (new_org_id, auth.uid(), 'super_admin');
  return new_org_id;
end;
$$;

revoke all on function create_organization(text) from public;
grant execute on function create_organization(text) to authenticated;

-- Accept a pending invite by token — called right after signup/login when
-- the client detects an `?invite=<token>` param (see README_CLOUD.md).
create or replace function accept_org_invite(invite_token uuid)
returns uuid
security definer
set search_path = public
language plpgsql
as $$
declare
  inv org_invites%rowtype;
  caller_email text;
begin
  select email into caller_email from profiles where id = auth.uid();

  select * into inv from org_invites
    where token = invite_token and status = 'pending' and expires_at > now()
    limit 1;

  if inv.id is null then
    raise exception 'Invite not found, already used, or expired.';
  end if;

  if inv.email <> caller_email then
    raise exception 'This invite was sent to a different email address.';
  end if;

  insert into org_members (org_id, user_id, role, invited_by)
  values (inv.org_id, auth.uid(), inv.role, inv.invited_by)
  on conflict (org_id, user_id) do update set role = excluded.role;

  update org_invites set status = 'accepted' where id = inv.id;

  return inv.org_id;
end;
$$;

revoke all on function accept_org_invite(uuid) from public;
grant execute on function accept_org_invite(uuid) to authenticated;

-- ─── RLS: RE-SCOPE EXISTING POLICIES TO ORGS ───────────────────────────────────
-- Pattern throughout: platform super admin sees everything (parity with
-- today's is_admin() reach); everyone else is bounded by org membership on
-- top of the pre-existing per-record rule (owner/member/role check).

-- projects
drop policy if exists "projects_select_member_or_admin" on projects;
create policy "projects_select_member_or_admin" on projects
  for select using (
    is_platform_super_admin()
    or (
      is_org_member(org_id)
      and (is_admin() or owner_id = auth.uid()
        or is_project_member_direct(projects.id))
    )
  );

drop policy if exists "projects_insert_own" on projects;
create policy "projects_insert_own" on projects
  for insert with check (
    is_platform_super_admin()
    or (owner_id = auth.uid() and (org_id is null or is_org_member(org_id)))
  );

drop policy if exists "projects_update_member_or_admin" on projects;
create policy "projects_update_member_or_admin" on projects
  for update using (
    is_platform_super_admin()
    or (
      is_org_member(org_id)
      and (is_admin() or owner_id = auth.uid()
        or is_project_member_direct(projects.id))
    )
  );

drop policy if exists "projects_delete_owner_or_admin" on projects;
create policy "projects_delete_owner_or_admin" on projects
  for delete using (
    is_platform_super_admin()
    or (is_org_member(org_id) and (owner_id = auth.uid() or is_admin()))
  );

-- employees
drop policy if exists "employees_select_hr_or_self" on employees;
create policy "employees_select_hr_or_self" on employees
  for select using (
    is_platform_super_admin()
    or (
      is_org_member(org_id)
      and (
        user_id = auth.uid()
        or current_role_id() in ('admin','field_supervisor','quality_inspector','risk_manager')
      )
    )
  );

drop policy if exists "employees_manage_admin_only" on employees;
create policy "employees_manage_admin_only" on employees
  for all using (is_platform_super_admin() or (is_org_admin(org_id) or (is_org_member(org_id) and is_admin())))
  with check (is_platform_super_admin() or (is_org_admin(org_id) or (is_org_member(org_id) and is_admin())));

-- teams
drop policy if exists "teams_select_all_authenticated" on teams;
create policy "teams_select_all_authenticated" on teams
  for select using (is_platform_super_admin() or is_org_member(org_id));

drop policy if exists "teams_manage_admin_or_supervisor" on teams;
create policy "teams_manage_admin_or_supervisor" on teams
  for all using (
    is_platform_super_admin()
    or (is_org_member(org_id) and current_role_id() in ('admin','field_supervisor'))
  )
  with check (
    is_platform_super_admin()
    or (is_org_member(org_id) and current_role_id() in ('admin','field_supervisor'))
  );

-- leave_requests
drop policy if exists "leave_select_own_or_manager" on leave_requests;
create policy "leave_select_own_or_manager" on leave_requests
  for select using (
    is_platform_super_admin()
    or (
      is_org_member(org_id)
      and (
        exists (select 1 from employees e where e.id = leave_requests.employee_id and e.user_id = auth.uid())
        or current_role_id() = 'field_supervisor'
        or is_admin()
      )
    )
  );

drop policy if exists "leave_insert_own" on leave_requests;
create policy "leave_insert_own" on leave_requests
  for insert with check (
    is_platform_super_admin()
    or (
      (org_id is null or is_org_member(org_id))
      and exists (select 1 from employees e where e.id = leave_requests.employee_id and e.user_id = auth.uid())
    )
  );

drop policy if exists "leave_update_manager" on leave_requests;
create policy "leave_update_manager" on leave_requests
  for update using (
    is_platform_super_admin()
    or (is_org_member(org_id) and (is_admin() or current_role_id() = 'field_supervisor'))
  );

-- certifications
drop policy if exists "certs_select_hr_or_self" on certifications;
create policy "certs_select_hr_or_self" on certifications
  for select using (
    is_platform_super_admin()
    or (
      is_org_member(org_id)
      and (
        exists (select 1 from employees e where e.id = certifications.employee_id and e.user_id = auth.uid())
        or current_role_id() in ('admin','quality_inspector','risk_manager','field_supervisor')
      )
    )
  );

drop policy if exists "certs_manage_qa_or_risk" on certifications;
create policy "certs_manage_qa_or_risk" on certifications
  for all using (
    is_platform_super_admin()
    or (is_org_member(org_id) and current_role_id() in ('admin','quality_inspector','risk_manager'))
  )
  with check (
    is_platform_super_admin()
    or (is_org_member(org_id) and current_role_id() in ('admin','quality_inspector','risk_manager'))
  );

-- sign_offs
drop policy if exists "signoffs_select_authenticated" on sign_offs;
create policy "signoffs_select_authenticated" on sign_offs
  for select using (is_platform_super_admin() or is_org_member(org_id));

drop policy if exists "signoffs_insert_self" on sign_offs;
create policy "signoffs_insert_self" on sign_offs
  for insert with check (
    is_platform_super_admin() or (org_id is null or is_org_member(org_id))
  );

drop policy if exists "signoffs_countersign_reviewer" on sign_offs;
create policy "signoffs_countersign_reviewer" on sign_offs
  for update using (
    is_platform_super_admin()
    or (is_org_member(org_id) and current_role_id() in ('admin','field_supervisor','quality_inspector','risk_manager'))
  );

-- notifications (org-scoped in addition to the existing "own" rule)
drop policy if exists "notifications_select_own" on notifications;
create policy "notifications_select_own" on notifications
  for select using (
    is_platform_super_admin()
    or (user_id = auth.uid() and (org_id is null or is_org_member(org_id)))
  );

drop policy if exists "notifications_update_own_read_state" on notifications;
create policy "notifications_update_own_read_state" on notifications
  for update using (
    is_platform_super_admin()
    or (user_id = auth.uid() and (org_id is null or is_org_member(org_id)))
  );

-- designations
drop policy if exists "designations_select_all" on public.designations;
create policy "designations_select_all" on public.designations
  for select using (is_platform_super_admin() or is_org_member(org_id));

drop policy if exists "designations_propose" on public.designations;
create policy "designations_propose" on public.designations
  for insert with check (
    is_platform_super_admin()
    or (
      (org_id is null or is_org_member(org_id))
      and current_role_id() in ('admin','field_supervisor')
      and (status = 'pending' or (status = 'approved' and is_admin()))
    )
  );

drop policy if exists "designations_decide" on public.designations;
create policy "designations_decide" on public.designations
  for update using (is_platform_super_admin() or (is_org_member(org_id) and is_admin()))
  with check (is_platform_super_admin() or (is_org_member(org_id) and is_admin()));

drop policy if exists "designations_delete_admin_only" on public.designations;
create policy "designations_delete_admin_only" on public.designations
  for delete using (is_platform_super_admin() or (is_org_member(org_id) and is_admin()));

-- usage_events (admin read stays as-is but bounded to platform super admins
-- and org admins of the event's org, rather than every global admin)
drop policy if exists "usage_events_select_admin" on usage_events;
create policy "usage_events_select_admin" on usage_events
  for select using (
    is_platform_super_admin() or (org_id is not null and is_org_admin(org_id))
  );

-- ─── audit_logs (added in 20260709000000_audit_log.sql) ───────────────────────
-- Same treatment: a plain global is_admin() no longer means "see every
-- project's history across every tenant" — only a platform super admin does.
-- An org admin sees audit history for projects that belong to their org.
drop policy if exists "audit_logs_select_scoped" on audit_logs;
create policy "audit_logs_select_scoped" on audit_logs
  for select using (
    is_platform_super_admin()
    or (
      project_id is not null
      and is_project_member(project_id)
      and (
        exists (select 1 from projects p where p.id = audit_logs.project_id and (p.org_id is null or is_org_member(p.org_id)))
      )
    )
    or (
      project_id is not null
      and exists (select 1 from projects p where p.id = audit_logs.project_id and is_org_admin(p.org_id))
    )
  );
