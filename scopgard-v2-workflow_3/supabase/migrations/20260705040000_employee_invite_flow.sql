-- ═══════════════════════════════════════════════════════════════════════════
-- Scopgard — Employee ↔ Auth-User Invite Flow (backlog #6)
-- Closes the last gap between "add someone in HR" and "they can log in":
-- an admin can now invite an employee (or link them to an existing Scopgard
-- account) straight from the Employee Directory. See
-- supabase/functions/invite-employee/ for the Edge Function that does the
-- actual inviting/linking with service-role privileges.
--
-- This migration only needs to extend handle_new_user() — the trigger that
-- already runs on every new auth.users row (see base schema.sql) — so that
-- when an *invited* employee accepts and completes signup themselves, their
-- new profile is auto-linked back to the pre-existing employees row (added
-- by HR before they had login access) and seeded with that employee's
-- role_id, instead of defaulting to 'viewer' and staying unlinked forever.
--
-- The "link an existing account" case (email already has a profile) is
-- handled directly by the Edge Function with the service-role client, since
-- that doesn't involve a new auth.users row at all — this trigger only
-- covers the "brand new signup via invite" case.
-- Safe to re-run.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function handle_new_user()
returns trigger as $$
declare
  linked_employee employees%rowtype;
begin
  -- Is there an employee record with this email that was added by HR before
  -- this person had an account (or was invited via invite-employee) and
  -- hasn't been linked to any auth user yet? If so, seed their profile role
  -- from the org role_id already set for them, instead of the 'viewer'
  -- default every other new signup gets.
  select * into linked_employee
    from public.employees
    where email = new.email and user_id is null
    limit 1;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', new.email),
    coalesce(linked_employee.role_id, 'viewer')
  )
  on conflict (id) do nothing;

  if linked_employee.id is not null then
    update public.employees set user_id = new.id where id = linked_employee.id;
  end if;

  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- ═══════════════════════════════════════════════════════════════════════════
-- After this migration: inviting an employee via the invite-employee Edge
-- Function and having them accept + complete signup results in a profile
-- role that already matches their HR-assigned role_id, and their employees
-- row is auto-linked (user_id set) — no manual "link account" step needed.
-- ═══════════════════════════════════════════════════════════════════════════
