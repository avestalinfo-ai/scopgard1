# Backlog #8 — Baseline + EVM Integration (Estimate → Baseline → Re-baseline → EVM)

Applied live against the "Fred-Nonso's Project" Supabase project
(`mnzamkodzptdshufemsx`) via the Supabase MCP. Not verified with a local
`tsc -b`/`npm run build` in this session (no network access to install
`node_modules` from this environment) — recommend running both before
deploying; see "Not yet verified" below.

## The problem this closes

`ProgressTab.tsx` computed EVM's Budget At Completion (BAC) as
`totals.grandTotal` — the *live, editable* estimate total. That means
editing the estimate after work has started silently rewrites the budget
CPI/SPI are measured against, with no record that it happened. There was no
locked, versioned "this is what we committed to" snapshot.

## What was built

**Database** (`supabase/migrations/20260707000000...20260707000600`, mirrored
with a pointer note in `schema.sql`):
- `project_cost_baselines` — versioned, locked BAC snapshots. `baseline_type`
  is `initial` (v1, once per project) or `rebaseline` (v2+, reason mandatory
  — enforced by a `CHECK` constraint, not just the UI). Only one `is_active`
  baseline per project (partial unique index).
- `project_baseline_manpower` — the manpower lines behind each baseline's
  total cost, for a per-line breakdown/audit trail.
- `project_progress_entries` — periodic % complete + actual cost, tied to
  whichever baseline was active when logged (so a re-baseline never
  retroactively corrupts historical EVM).
- `projects.planned_start_date` / `planned_end_date` — optional; unlocks a
  schedule-based Planned Value. Without them, PV/SV/SPI are simply
  unavailable rather than a fabricated number.
- RPCs: `create_initial_baseline`, `create_rebaseline`, `get_active_baseline`,
  `get_baseline_history`, `log_project_progress`, `get_project_evm`,
  `check_evm_thresholds` (fires a `notifications` row if CPI/SPI < 0.9).
- **Security fix** (`20260707000500`): the three read RPCs are
  `SECURITY DEFINER` (needed to join across tables in one call), which means
  they bypass RLS. As first written they had no permission check of their
  own — any signed-in user could read any project's baseline/EVM data. Fixed
  with a `can_view_baseline()` check (owner/project_member/admin) applied to
  all three.
- **Sample data** (`20260707000600`): one demo project ("IEL Metering Skid —
  Corrosion Protection (DEMO)") with 5 employees (a supervisor hierarchy, for
  Org Chart testing too), 4 approved designations, an initial baseline (₦18.5M,
  2026-03-01), a rebaseline (₦24.75M, 2026-05-10, "VO-003 scope change"), and
  8 progress entries spanning both baseline versions through 2026-07-01 — so
  `get_project_evm()` / `get_baseline_history()` return real, non-empty data
  immediately.

**Frontend**:
- `src/types/index.ts` — added `CostBaseline`, `BaselineManpowerLine`,
  `BaselineHistoryEntry`, `ProjectEvmSnapshot`, `BaselineType`.
- `src/lib/supabase/baselineService.ts` — new service module, following the
  exact `HrResult` / `isCloudConfigured()` / try-catch pattern already used
  in `hrService.ts`. Includes `buildManpowerSnapshotFromEstimate()`, which
  derives manpower lines from the project's real `ResourceTeam[]` /
  `TeamMember[]` / `ScopeItem[]` (team output rate comes from whichever
  scope(s) the team is linked to via `scopeIds`).
- `src/components/BaselineBar.tsx` — new component, built entirely from the
  existing `shared/UI.tsx` kit (`Button`, `Modal`, `Badge`) rather than
  introducing new styling. Shows the active baseline version + locked BAC,
  with a Set Baseline / Re-baseline button and reason field.
- `src/components/tabs/ProgressTab.tsx` — `BaselineBar` rendered at the top
  of the EVM Dashboard panel; `bac` now reads
  `activeBaseline?.totalBaselineCost ?? totals.grandTotal` — locked once a
  baseline exists, falling back to the live estimate total pre-baseline (or
  in local/demo mode, where baselines don't apply). The existing
  `calcEVM()` engine in `utils/evmEngine.ts` is untouched — same math, just
  fed a locked BAC instead of a moving one.

## Known gap, flagged not hidden

`TeamMember` (estimation resourcing) has no `employeeId` field, so baseline
manpower lines aren't linked to real `Employee` HR records today — noted
inline in `baselineService.ts`. If you want "this person is currently
baselined on Project X" visibility in the Employee Directory, that needs a
small `TeamMember.employeeId?` addition threaded through.

## Not yet verified

This was built and reasoned through file-by-file against your actual
`types/index.ts`, `ResourceTeam`/`TeamMember` shapes, and `hrService.ts`
conventions, but **not** run through `tsc -b` / `npm run build` /
`oxlint` in this session (no `node_modules`, no network access to install
them from this sandbox). Please run all three before shipping — same bar
your other backlog batches were held to.

## Next steps

1. `npm install && npx tsc -b && npm run build` — confirm no type errors.
2. Test the flow: open a project synced to the demo project ID
   (`c0000000-0000-4000-8000-000000000001`) or your own, click **Set
   Baseline**, log some progress, click **Re-baseline** and confirm CV/SV
   restate against the new BAC.
3. Decide whether `check_evm_thresholds()` should be wired to a scheduled
   Edge Function (daily) in addition to the on-log-progress call baked into
   the RPC layer.
