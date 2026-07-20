-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Phase 1 completion fixes
-- The original Phase 1 migration shipped the `projects` / `project_members` /
-- `project_snapshots` tables and RLS, but the frontend never actually wrote
-- to them — every estimate stayed local-only, which isn't a cloud
-- collaboration platform. This migration only adds what's needed to support
-- the newly-wired frontend cloud sync (see src/lib/supabase/projectCloudService.ts):
--   1. A safe, exact-match "find user by email" RPC, so a project owner can
--      look someone up to invite them as a collaborator (regular `profiles`
--      RLS only allows reading your own row).
--   2. Project owners (not just admins) can manage their own project's
--      collaborator list.
--   3. A couple of indexes that matter once projects/snapshots are actually
--      being queried from the frontend instead of sitting empty.
-- Safe to re-run.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 1. Safe email lookup for "invite a collaborator" ────────────────────────
-- Exact match only (no ILIKE/wildcard) and returns only the three fields
-- needed to render an invite confirmation — deliberately not a general
-- "search users" endpoint, to avoid enabling email enumeration.
create or replace function find_profile_by_email(lookup_email text)
returns table(id uuid, full_name text, email text)
security definer
set search_path = public
language sql
stable
as $$
  select id, full_name, email from profiles where email = lookup_email;
$$;

revoke all on function find_profile_by_email(text) from public;
grant execute on function find_profile_by_email(text) to authenticated;

-- ─── 2. Project owners can manage their own project's collaborators ─────────
-- Previously only is_admin() could add/remove project_members, which meant a
-- senior_estimator or other non-admin project owner had no way to add a
-- collaborator to their own project.
drop policy if exists "project_members_manage_admin" on project_members;
drop policy if exists "project_members_manage_owner_or_admin" on project_members;
create policy "project_members_manage_owner_or_admin" on project_members
  for all using (
    is_admin()
    or exists (select 1 from projects p where p.id = project_members.project_id and p.owner_id = auth.uid())
  )
  with check (
    is_admin()
    or exists (select 1 from projects p where p.id = project_members.project_id and p.owner_id = auth.uid())
  );

-- ─── 3. Indexes for the now-active query patterns ────────────────────────────
create index if not exists idx_projects_owner on projects(owner_id);
create index if not exists idx_projects_updated_at on projects(updated_at desc);
create index if not exists idx_project_members_user on project_members(user_id);
create index if not exists idx_project_snapshots_project on project_snapshots(project_id, created_at desc);

-- ═══════════════════════════════════════════════════════════════════════════
-- After this migration, the frontend can: save/load/delete/duplicate a
-- project against `projects`, list/restore/delete snapshots against
-- `project_snapshots`, and invite/remove collaborators against
-- `project_members` — all gated by the RLS already defined in the Phase 1
-- migration plus the owner-permission fix above.
-- ═══════════════════════════════════════════════════════════════════════════
