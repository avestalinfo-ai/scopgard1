# Scopgard — Phase 1: Cloud Core + HR Module

This build adds the **Phase 1 "Cloud Core"** layer on top of Scopgard v1.0
(scope-toggle-fixed): Supabase backend, real authentication, role-based
access control with 5 new field/HR roles, a Project Dashboard, and a full HR
module (Employee Directory, Team Management, Leave Management, Skills &
Certification Tracker, Digital Sign-offs), plus `usage_events` logging.

**The app still runs with zero setup.** If you don't configure Supabase, it
behaves exactly like v1.0 — local-only, demo login, IndexedDB storage. Set
two environment variables and it switches into cloud mode. That's the whole
design: additive, not a rewrite.

---

> **This deployment's live configuration** (update here if it changes —
> everything else in this doc is generic setup instructions for *any*
> Supabase project):
> - **Supabase project:** `qkhjrmluokvrpryniqbl` — `https://qkhjrmluokvrpryniqbl.supabase.co`
> - **Frontend host / Site URL:** `https://scopgard1.vercel.app`
> - **`.env.local`** and **`supabase/config.toml`** are already pointed at
>   the project above. In the Supabase dashboard, **Authentication → URL
>   Configuration** must have Site URL = the Vercel URL above and Redirect
>   URLs including `https://scopgard1.vercel.app/**` — magic-link/OAuth
>   sign-in redirects to `window.location.origin` (see
>   `src/lib/supabase/authService.ts`) and Supabase silently falls back to
>   the Site URL if the actual origin isn't allow-listed there.
> - In Vercel: **Project Settings → Environment Variables**, set
>   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the same two values
>   as `.env.local` (Production **and** Preview environments — Vercel
>   doesn't share these automatically between the two).

---

## 1. What's actually live vs. what needs your Supabase project

| Capability | Status in this zip |
|---|---|
| New roles (`field_operator`, `field_supervisor`, `quality_inspector`, `risk_manager`, `inventory_manager`) + permissions | Fully wired into RBAC, Team tab, login screen |
| HR module UI (Directory, Teams, Leave, Certifications, Sign-offs) | Fully working against local state; syncs to Supabase automatically once configured |
| Project Dashboard tab | Working, shows cloud/demo status + HR KPIs |
| `usage_events` logging (login, logout, tab views, leave/sign-off actions) | Wired; writes to Supabase when configured, logs to console in demo mode |
| Supabase SQL schema + RLS policies | Complete, in `supabase/schema.sql` |
| Email / Google / Magic Link auth | UI + client calls implemented (`src/lib/supabase/authService.ts`) — **requires you to create a Supabase project and enable providers.** I can't provision that for you — it needs your own Supabase account and Google Cloud OAuth credentials. |
| Project data itself (the estimate) | **Fixed in the Phase 1 completion pass** — projects, snapshots, and collaborators now sync to Supabase (`projects`, `project_snapshots`, `project_members`). See `PHASE_1_COMPLETION_AUDIT.md`. |
| Realtime live cursors / simultaneous co-editing of one estimate | Not built — projects sync on save/load (not live keystroke-by-keystroke); true realtime co-editing is a larger effort, see Phase 2 suggestions below. |

Everything on the code side that talks to Supabase is done; you just need to
point it at a real project by filling in `.env.local`.

---

## 2. Step-by-step setup (exact commands)

```bash
# 1. Unzip and install
unzip scopgard-v1.1-cloud-core.zip -d scopgard
cd scopgard
npm install

# 2. Create a Supabase project
#    https://supabase.com/dashboard -> New Project
#    (pick a region close to your team, e.g. eu-west or us-east)

# 3. Apply the schema
#    Option A — SQL editor: paste supabase/schema.sql into
#    Dashboard -> SQL Editor -> New query -> Run
#
#    Option B — Supabase CLI:
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase db push          # applies supabase/migrations/*.sql
#    (this repo's supabase/config.toml is already pre-linked to
#    qkhjrmluokvrpryniqbl for this deployment — `supabase link` re-confirms
#    it, or skip straight to `supabase db push` after `supabase login`)

# 4. Enable auth providers
#    Dashboard -> Authentication -> Providers
#    - Email: enable "Confirm email" as desired
#    - Google: add your OAuth Client ID/Secret (console.cloud.google.com),
#      redirect URL is shown in the Supabase provider screen
#    - Magic Link: enabled automatically with the Email provider

# 4b. Set the Site URL (required for magic-link / OAuth redirects to work
#     once deployed — not just for local dev)
#    Dashboard -> Authentication -> URL Configuration
#    - Site URL:      https://YOUR-DEPLOYED-DOMAIN
#    - Redirect URLs: https://YOUR-DEPLOYED-DOMAIN/**
#                      http://localhost:5173/**   (for local dev)

# 5. Configure the frontend
cp .env.example .env.local
# edit .env.local:
#   VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
#   VITE_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY

# 6. Run it
npm run dev
```

Once `.env.local` has real values, reloading the app shows the cloud sign-in
panel (Google button, password, magic link) instead of the demo "click a
team member" screen.

### Seeding your first admin
The `handle_new_user()` trigger creates a `profiles` row with `role = viewer`
for every new signup. Promote your own account to admin once via SQL editor:

```sql
update profiles set role = 'admin' where email = 'you@company.com';
```

---

## 3. Supabase SQL schema

See `supabase/schema.sql` (also duplicated as a timestamped migration in
`supabase/migrations/` for `supabase db push`). Highlights:

- `profiles` — 1:1 with `auth.users`, auto-created on signup, holds `role`
  (the `app_role` enum with all 13 roles including the 5 new ones)
- `projects`, `project_members`, `project_snapshots` — cloud-backed project
  storage and per-project collaborator lists (Phase 2 will connect the
  frontend's `ProjectData` blob to `projects.data jsonb`)
- `usage_events` — exactly the table you specified, with indexes on
  `user_id`, `project_id`, `event_type`, `created_at`
- `employees`, `teams`, `leave_requests`, `certifications`, `sign_offs` — the
  full HR module, each with RLS scoped to the relevant roles

## 4. RLS policy examples

```sql
-- Employees: HR/supervisors see everyone, employees see only themselves
create policy "employees_select_hr_or_self" on employees
  for select using (
    current_role_id() in ('admin','field_supervisor','quality_inspector','risk_manager')
    or user_id = auth.uid()
  );

-- Leave requests: only the employee who owns the request, or a supervisor/admin
create policy "leave_select_own_or_manager" on leave_requests
  for select using (
    is_admin()
    or current_role_id() = 'field_supervisor'
    or exists (select 1 from employees e where e.id = leave_requests.employee_id and e.user_id = auth.uid())
  );

-- usage_events: users can only insert their own events; only admins can read the full log
create policy "usage_events_insert_self" on usage_events
  for insert with check (auth.uid() = user_id);
create policy "usage_events_select_admin" on usage_events
  for select using (is_admin() or auth.uid() = user_id);
```

Full policy set (16 policies across 10 tables) is in `supabase/schema.sql`.

## 5. Folder structure added in this pass

```
src/
  lib/supabase/
    client.ts          # Supabase client singleton + isCloudConfigured()
    authService.ts      # signIn/signUp/Google/magic-link/session
    usageLogger.ts       # logUsageEvent() -> usage_events
    hrService.ts         # upsert/delete helpers for HR tables
  components/hr/
    HRHub.tsx            # HR tab container + sub-navigation
    EmployeeDirectory.tsx
    TeamManagement.tsx
    LeaveManagement.tsx
    SkillsCertifications.tsx
    DigitalSignOffs.tsx
  components/dashboard/
    ProjectDashboard.tsx # new "Dashboard" tab
supabase/
  schema.sql             # full schema + RLS (idempotent)
  migrations/
    20260704000000_phase1_cloud_core_hr.sql
.env.example
```

Existing files touched (additively, no behavior removed):
`src/types/index.ts`, `src/data/defaults.ts`, `src/store/index.ts`,
`src/App.tsx`, `src/components/layout/Navigation.tsx`,
`src/components/auth/LoginScreen.tsx`, `src/components/tabs/TeamTab.tsx`,
`package.json`.

## 6. Key frontend changes

- **RBAC**: `RoleId` gained the 5 new roles; `PermissionKey` gained 11 new
  HR/cloud permissions (`manageHR`, `approveLeave`, `manageInventory`,
  `manageQualityChecks`, `manageRisk`, `viewDashboard`, etc.), each with a
  sensible default per role in `src/data/defaults.ts`.
- **Auth**: `store.login(userId)` (demo) now coexists with
  `store.loginCloud(user)`, wired up in `App.tsx` to Supabase's
  `onAuthStateChange`. `store.isCloudMode()` is the single flag components
  check to show cloud vs. demo UI.
- **Usage logging**: every login, logout, tab switch, leave submission,
  leave decision, and sign-off action calls `logUsageEvent(...)` — a no-op
  console log in demo mode, an insert into `usage_events` in cloud mode.
- **HR state**: `employees`, `teams`, `leaveRequests`, `certifications`,
  `signOffs` live in the Zustand store (persisted to localStorage like the
  rest of the app) and sync to Supabase in the background via
  `lib/supabase/hrService.ts` whenever cloud mode is on.

## 7. Estimated time to complete Phase 1

For a team actually doing this (not just unzipping the code):

| Task | Estimate |
|---|---|
| Create Supabase project, apply schema, configure providers | 0.5 day |
| Google OAuth app setup + verification (if going to production) | 0.5–2 days (Google review can add time) |
| QA pass on RLS policies against each of the 13 roles | 1 day |
| Wire the actual `ProjectData` blob to `projects.data` for true multi-user sync (currently local-only, see Phase 2) | 2–3 days |
| End-to-end testing of HR flows (leave approval chains, cert expiry alerts, sign-off countersigning) | 1 day |
| **Total** | **~5–7 working days** for one full-stack engineer |

The code in this zip is the "day 0" deliverable — schema, RBAC, auth
plumbing, and the full HR UI are done; the remaining time above is mostly
your own Supabase/Google account setup plus QA, not additional coding.

## 8. Suggested Phase 3 (not built yet)

Organizations/multi-tenant RBAC (previously listed here as "Phase 2") shipped in v10.0.0 — see
section 9. What's left:

- Realtime co-editing: projects currently sync on save/load, not live
  keystroke-by-keystroke — add Supabase Realtime subscriptions + presence if
  two people editing the same estimate simultaneously needs to be seen live
- Supabase Storage bucket for certification file uploads
  (`certifications.file_url`)
- Realtime subscriptions so a supervisor sees leave requests appear live
  without a manual refresh
- Scheduled Edge Function to run `refresh_certification_statuses()` nightly
  (the certification-expiry-check function added in Phase 2.1 already
  covers notifications; this would keep the cached `status` column current
  independently of that)
- An active-org switcher wired through the client's data-loading (currently
  a multi-org user sees the union of everything RLS allows across their
  orgs, since there's no single "current org" selection driving fetches yet)

## 9. Organizations (v10.0.0)

Scopgard is multi-tenant: sign-in is shared per Supabase project, but data (projects, employees,
teams, leave, certifications, sign-offs, designations, activity log) is scoped to an
**organization**, not the whole deployment.

**Roles, two independent layers:**
- **App role** (`profiles.role` — admin/senior_estimator/estimator/procurement/hse/etc.) — what a
  signed-in person can *do* inside a project. Unchanged from Phase 1.
- **Org role** (`org_members.role` — `super_admin` / `admin` / `member`) — org-administrative
  capability: invite people, manage members, approve designations/baselines at the org level. A
  person's org role and app role are independent; an org `admin` with app role `estimator` can
  still manage org membership even though `estimator` alone wouldn't grant, say, HR access.
- **Platform super admin** (`profiles.is_platform_super_admin`) — cross-org, for your own platform
  operators. Separate from both of the above; nobody should have this by default except whoever
  you explicitly grant it to (see the migration's backfill notes).

**Setup:**
```bash
# Apply on top of everything already in supabase/migrations/
supabase db push
# — or paste supabase/migrations/20260710000000_organizations_multi_tenant_rbac.sql
#   into the SQL Editor. Read the file's header comment first; it explains
#   the one intentional behavior change (org-scoped admin access) and the
#   backward-compatible backfill that avoids locking out existing admins.

# Optional — lets "Invite" actually send an email, not just create a
# pending row the admin has to share a link for manually:
supabase functions deploy invite-org-member
```

**Using it:** sign in → sidebar → Workspace → **Organizations**. Create an org (you become its
`super_admin`), invite teammates by email + role. An invited person who already has an account is
added immediately; a new person gets a Supabase Auth invite email, and `?invite=<token>` in the
URL is picked up automatically once they finish signing in.

**Verified, not just written:** this migration was applied to a real local Postgres instance
(schema.sql + all prior migrations + this one, in order) and exercised with non-superuser sessions
impersonating separate org owners to confirm actual tenant isolation, not just that the SQL
parses. Full detail in `CHANGELOG.md` under v10.0.0, including one pre-existing RLS bug (unrelated
to organizations) that surfaced and was fixed during that testing.

## 10. Deploying to Vercel

This deployment's actual frontend host (`https://scopgard1.vercel.app`) — `vercel.json` in the repo
root already sets the right cache headers for the PWA service worker and hashed assets.

**Option A — Vercel dashboard (Git integration):**
1. New Project → import this repo.
2. Framework preset: Vite (auto-detected). Build command `npm run build`, output directory `dist`
   — Vercel infers both correctly from `package.json`, but confirm if you changed either.
3. Project Settings → Environment Variables → add for **both** Production and Preview:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. Vercel rebuilds on every push to the connected branch (and creates a Preview deployment
   per PR/branch — remember Preview URLs won't match the Site URL configured in Supabase's Auth
   settings unless you also allow-list `https://*.vercel.app/**`, which is broader than most teams
   want; magic-link/OAuth sign-in on preview deploys may not redirect cleanly without that).

**Option B — Vercel CLI:**
```bash
npm install -g vercel
vercel link            # first time only
vercel env add VITE_SUPABASE_URL production
vercel env add VITE_SUPABASE_ANON_KEY production
vercel --prod
```

**Notes (same underlying reasons as the Cloudflare section above, Vercel-specific parts only):**
- `VITE_`-prefixed vars are baked in at build time — changing them in the dashboard requires a
  redeploy, not just a save.
- After the *first* deploy to a new domain, go back to Supabase → Authentication → URL
  Configuration and set the Site URL / Redirect URLs to match (see the callout at the top of this
  document) — sign-in will silently misredirect until that's done, not error loudly.
- Edge Functions (`invite-employee`, `invite-org-member`, `certification-expiry-check`) are
  Supabase Edge Functions, not Vercel Functions — deploy those separately with
  `supabase functions deploy <name>`, they're unrelated to this Vercel project.

## 11. Deploying to Cloudflare Pages

Scopgard is a static Vite build talking to Supabase — no server-side rendering, so Cloudflare
Pages (static frontend) + Supabase (backend) is a straightforward split.

```bash
# Build locally to confirm it's clean before wiring up CI
npm install
npm run build          # outputs to dist/
```

**Option A — Cloudflare dashboard (Git integration):**
1. Pages → Create a project → Connect to Git → select this repo.
2. Build command: `npm run build`
3. Build output directory: `dist`
4. Environment variables (Pages → Settings → Environment variables, both Production and Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy. Cloudflare rebuilds on every push to the connected branch.

**Option B — Wrangler CLI:**
```bash
npm install -g wrangler
wrangler pages deploy dist --project-name=scopgard
```

**Notes:**
- This is a single-page app with client-side routing state (not URL-based — the guided workflow's
  current step lives in the Zustand store, not the URL), so no SPA-fallback redirect rules are
  needed for the workflow itself. If you later add real URL routing, add a `_redirects` file
  (`/*  /index.html  200`) to `public/` so deep links don't 404.
- The PWA service worker (`vite-plugin-pwa`) is generated as part of `npm run build` and served
  as a static asset — Cloudflare Pages serves it correctly with no extra config.
- Supabase Edge Functions (`invite-employee`, `invite-org-member`, the certification-expiry cron
  function) are **not** part of this static build — deploy those separately via
  `supabase functions deploy <name>`, same as before.
- `VITE_`-prefixed env vars are baked into the build at build time (standard Vite behavior), so
  changing them requires a rebuild/redeploy, not just an env var update — set them in Cloudflare's
  build-time environment variables, not runtime bindings.

## 12. Workflow Guide

The guided estimation flow has two parts:

**1. Getting Started (popup wizard)** — Sidebar step 1. Opens a modal with 2 pages: **Project
Setup → Assign Team**, each with Back/Next (`GettingStartedWizard.tsx`, reusing `SetupStep` and
`TeamTab` unchanged). Finishing takes you to the Painting page. Scope definition and
manpower/resources used to live in this popup too, but each discipline now owns those internally
(see below) — duplicating them here as well would mean two different places to do the same thing.

**2. Each discipline is its own top-level sidebar step and a real page** — **Painting →
Insulation → Scaffolding → Additional Scopes → Analysis & Summary → Reports & Export.** All 4
disciplines now have their own internal guided sub-flow, each adapted to that discipline's actual
structure rather than forced into an identical step count:

- **Painting** (`PaintingHub.tsx`, 5 steps): Setup → Painting System → Add Team → Final Cost
  Baseline → Cost Breakdown.
- **Insulation** (`InsulationHub.tsx`, 5 steps): Setup → Insulation Spec → Add Team → Final Cost
  Baseline → Cost Breakdown.
- **Scaffolding** (`ScaffoldHub.tsx`, 4 steps): Setup → Procurement & Labour → Final Cost Baseline
  → Cost Breakdown. No Setup/Scope/Team split here — Scaffolding is built around a single
  "Scenario" concept (system type, geometry, site conditions, procurement, catalog, Bill of
  Quantities), so the steps map to that instead.
- **Additional Scopes** (`AdditionalHub.tsx`, 2 steps): Scopes & Items → Cost Breakdown. No
  separate Setup/System/Team concept exists here either — a "scope" doubles as both its own
  definition and its line items in one editor.

Each hub reuses its underlying Tab component's exact existing state/hooks/calculations via a
`visibleSection` prop (default `'all'`, so nothing changes wherever it isn't passed) — zero
duplication of any calculation logic across all four.

Sidebar shows live completion and a progress bar; nothing about the order is enforced
server-side — the guided flow is a navigation aid, not a gate. The top step-progress bar itself
can be collapsed to a thin strip via "Hide progress" (persisted per-user) if it's taking up too
much space; "Show progress" brings it back.

Everything else (Dashboard, Team, Organizations, HR, Preferences) lives in the sidebar's
non-linear **Workspace** section below the workflow. Team is deliberately in both places — it's
"Assign Team" inside the Getting Started wizard, and also a standalone Workspace item for a quick
edit later without reopening the wizard. Each Workspace page has a "back to workflow" link that
jumps to wherever you last left off.

HR (Workspace → HR) has its own internal guided sub-flow, independent of the main workflow:
Employee Directory → Teams → Leave → Certifications → Org Chart → Designations, then Compliance
Dashboard and Digital Sign-offs.

