# Scopgard v1.0 — Scope Toggle Bug Fix Log (2026-07-04)

## The bug, as reported

Toggling a Scope off (the Active/Excluded switch on the Scope Card,
`SummaryTab.tsx`'s "Scope Inclusion" section) did not change the displayed
figures on the Painting, Insulation, or Resources tabs.

## Root cause (confirmed by reading the code, not assumed)

`ScopeItem.included: boolean` is the toggle field. Exactly **one** function
in the entire codebase checked it: `calcGrandTotal`, which had its own
inline scope-filtering logic used only for the overall project Grand Total
/ Summary tab. Every other place that adds up costs — each discipline tab's
own KPIs, charts, and Detailed Final Cost card, the resource panel's header
subtitle, the "Per m²" area divisor, and the PDF invoice's section
subtotals — summed costs directly with **no scope-inclusion filter at all**.

So excluding a scope correctly shrank the overall Grand Total, but every
other screen kept showing the same numbers as if nothing had changed —
exactly the reported symptom.

## The fix: one shared implementation instead of duplicated/missing logic

Rather than re-patch each location with its own copy of the filtering logic
(which is how this bug happened in the first place — the logic only ever
existed in one place and nothing else could reuse it), `calcGrandTotal`'s
inline logic was extracted into shared, exported functions in
`src/utils/calculations.ts`:

- `getIncludedScopeIds(data)` — the set of currently-included scope ids.
- `isTeamIncluded(team, data, includedScopeIds)` — whether a resource
  team's linked scope(s) are currently included (handles both
  single/multi-scope teams and `ALL_SCOPES`-linked teams).
- `filterCostsByIncludedScope(costs, items, includedScopeIds)` — filters a
  painting/insulation cost array down to included-scope items.
- `filterResourceCostsByIncludedScope(costs, data, includedScopeIds)` —
  same, for resource-team costs.

`calcGrandTotal` itself was refactored to call these instead of its own
inline copy — a regression-safety measure: if the shared logic is ever
wrong, the Grand Total (already known to work correctly) will visibly break
too, rather than silently drifting from what every other screen shows.

## Where the fix was applied

- **`PaintingTab.tsx`** — `totMat`, `totLab`, `totAbr`, `totArea`,
  `totLitres`, `totAbrKg`, the bar/donut/cumulative/system-cost charts, the
  waterfall, and the Scope Summary table (on the Detailed Final Cost card)
  now all derive from scope-filtered arrays.
- **`InsulationTab.tsx`** — same treatment: `totMat`, `totLab`,
  `totInsulMat`, `totConvection`, `totSealant`, `totClad`, `totBand`,
  `totFast`, `totArea`, every chart, and the Scope Summary table.
- **`ResourcesTab.tsx`** — `totalLab`, `totalEq`, `totalRes`, `totalHeads`,
  `totalManDays`, the team/role/equipment bar charts, and Scope Summary.
- **`DisciplineResourcesPanel.tsx`** (shared by Painting/Insulation/
  Resources) — its own header subtitle (e.g. "3 teams · ₦1,234,000") and
  chart data previously computed a **second, independent** unfiltered total
  from the same discipline's teams — fixed the same way. `myTeams` itself
  (the editable team list/dropdowns) intentionally stays unfiltered so
  users don't lose the ability to edit an excluded scope's team.
- **`calcDisciplineResourceCosts`** and **`calcTotalScopeArea`** (both in
  `calculations.ts`) — gained an optional `includedScopeIds` parameter.
  `calcTotalScopeArea` in particular is the "Per m²" divisor used in
  resource rate-view calculations; previously it always summed every
  item's area regardless of toggle state, meaning even when a cost
  numerator correctly shrank, this denominator didn't — silently deflating
  the displayed rate. Both are optional parameters so no other unfiltered
  caller breaks.
- **`SummaryTab.tsx`**'s benchmark comparison (`totals.paintingMaterial ÷
  total painting area`) had the identical numerator/denominator mismatch —
  fixed by filtering the denominator the same way. `scopeBreakdown` (the
  actual Scope Card toggle list) was deliberately left showing every
  scope's real cost regardless of toggle state — that's correct there,
  since it's the control the user is toggling and needs to see what
  turning a scope back on would add back.
- **`invoiceGenerator.ts`** — the PDF invoice's own section subtotals
  (Paint Material/Labour, Insulation Material/Accessories/Labour,
  Resources Labour/Equipment) had the same bug — meaning even in a "full"
  combined invoice, an individual section's own totals box would disagree
  with the correctly-filtered Grand Summary at the bottom of the same PDF.
  Fixed the same way; the per-item row tables intentionally still list
  every item (including excluded-scope ones) for reference, matching how
  the on-screen tabs work — only the rolled-up subtotals respect the
  toggle.

## A second, pre-existing bug found while extracting the shared logic

`DisciplineId` (on `ResourceTeam`) uses `'general'` for non-painting/
insulation teams, but `ScopeTab` (on `ScopeItem`) uses `'resources'` for the
equivalent scope category — same concept, different string. The original
`calcGrandTotal`'s inline `teamIncluded` check compared `scope.tab ===
team.discipline` directly for `ALL_SCOPES`-linked teams, which would never
match for a `'general'` team (since `'general' !== 'resources'`) — meaning
any resource team linked to "all scopes" in the general/resources category
was silently excluded from cost totals regardless of toggle state, even
before this session's changes. This was caught and fixed while writing
`isTeamIncluded` as a shared function, and is now covered by an explicit
test case (see Verification below).

## Verification

This session's checks were extended beyond "does it compile":

1. **`npx tsc -b`** — clean, 0 errors, after every incremental change.
2. **`npm run build`** — clean production build.
3. **`npx oxlint src/`** — 37 warnings (down from 42 at the start of this
   fix), 0 errors, 0 new warnings — the 5 new `exhaustive-deps` warnings
   introduced mid-fix (a `useMemo` dependency array listing `project.scopes`
   instead of `project`) were caught by the linter and corrected before
   packaging, not shipped.
4. **A real functional test against the actual shipped code**, not a
   description of expected behavior: bundled the real `calculations.ts`
   with esbuild and ran it directly in Node against a synthetic project
   with two scopes per discipline (one left included, one toggled off),
   asserting that:
   - Painting/Insulation/Resources tab-equivalent totals demonstrably drop
     when their own scope is excluded (the reported bug, now fixed) —
     previously these would have been unchanged.
   - `calcTotalScopeArea` shrinks correctly (200 m² remaining out of 550 m²
     total, matching exactly the two still-included items).
   - The `ALL_SCOPES` + `'general'`/`'resources'` mapping bug is fixed:
     an all-scopes-linked general team is included when at least one
     resources scope is on, and excluded once all are off.
   - All 14 assertions passed. (Three initially failed due to an incorrect
     `PaintingLayer` field shape in the synthetic test data — not a real
     app bug — corrected by reading the actual type definition before
     re-running.)

## What stays unfiltered, and why

Every item/team table that lets a user **edit** data (the row tables in
Painting/Insulation, the team management list in the Resources panel)
intentionally continues to show every item regardless of scope inclusion —
toggling a scope off should hide its cost from totals, not make its data
disappear or become uneditable. Only aggregated figures — KPIs, charts,
Detailed Final Cost cards, Scope Summary footers, and PDF invoice
subtotals — respect the toggle.
