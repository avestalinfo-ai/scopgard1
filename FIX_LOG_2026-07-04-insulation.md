# Scopgard v1.0 — Insulation Cost Gaps Fix Log (2026-07-04)

Source: "Mixed Up terms" report. This confirmed every gap the report described by
reading the actual code (types, calculation engine, tab UI, invoice generator)
before touching anything — not assumed from the report alone. All three real
gaps were genuine; findings below.

## What was actually wrong (confirmed by reading the code)

1. **The insulation material itself was never costed.** `InsulationItem` had
   no `materialCostPerM2` field at all. The material dropdown (Rock Wool /
   Fibreglass / etc.) only set a display label and a foam-vs-fibrous logic
   banner — nothing computed a cost from it.
2. **The Spec Library hand-off silently discarded the one place this cost
   did exist.** `InsulationSpec.materialCostPerM2` was a real field, but
   `loadSpec()` never copied it onto the new item — confirmed by reading the
   function; it copies `insulationMaterial`, `jacketing`, `thickness`,
   `labourCostPerM2`, nothing else.
3. **"Material" meant two different things depending on where you looked.**
   `InsulationItemCost.materialCost` was actually `cladding + banding +
   fasteners` — confirmed in `calcInsulationCosts`. This exact rollup is what
   the KPI card, the bar chart, the donut chart, and the invoice's
   "Insulation Material" line all displayed. On a client-facing invoice, the
   line literally called "Insulation Material" had zero relationship to the
   cost of the insulation material.
4. **Convection/vapor-barrier layer and sealant: not modeled at all** —
   confirmed no fields, no cost logic, no UI for either.

## What was fixed

### Types (`src/types/index.ts`)
- `InsulationItem` gains `materialCostPerM2`, `convectionLayerEnabled`,
  `convectionLayerCostPerM2`, `sealantCostPerM2`.
- `InsulationSpec` gains the same convection/sealant fields, so specs can
  carry them forward too.

### Calculation engine (`src/utils/calculations.ts`)
`calcInsulationCosts` now computes `insulationMaterialCost` (the real
material) and `sealantCost`/`convectionLayerCost` as genuine line items, and
exposes `accessoriesCost` (cladding+banding+fasteners+sealant+convection) as
its own figure — distinct from the real material cost, not merged into it.
`materialCost` is now the TRUE total (`insulationMaterialCost +
accessoriesCost`) — every existing consumer of `materialCost` (Grand Total,
Scope Summary, `SummaryTab`'s donut/benchmark, the PDF invoice's per-item
row table) automatically became correct with no further changes, since they
all read this one field.

Every new field is guarded with `|| 0` specifically so **existing saved
projects don't break**: those projects' items won't have `materialCostPerM2`
etc. at runtime despite the type now requiring it, and without the guard
that becomes `NaN` and corrupts every total downstream.

### Insulation tab (`src/components/tabs/InsulationTab.tsx`)
- Added the missing **Insulation Material cost field**, directly under the
  material dropdown it was always supposed to be attached to.
- Added **Convection/Vapor-Barrier Layer** (toggle + cost) and **Sealant**
  sections to both the item modal and the Spec Library modal.
- **Fixed the Load Spec hand-off** — `materialCostPerM2`,
  `convectionLayerEnabled/CostPerM2`, and `sealantCostPerM2` now actually
  carry across from spec to item.
- Added a distinct **"Insulation Material" KPI card**, separate from the
  renamed **"Total Material Cost"** card (now honestly labelled as the
  all-in figure it always should have been).
- Cost-split donut and cost-build-up waterfall now break out **Insulation
  Material**, **Convection Layer**, and **Sealant** as their own visible
  categories.
- JSON spec upload/download template updated to include the new fields.

### Invoice — PDF (`src/utils/invoiceGenerator.ts`)
The insulation invoice section's totals box previously showed a line
labelled **"Insulation Material"** that was actually the cladding/banding/
fasteners rollup. Now shows the real **"Insulation Material"** figure and a
separately labelled **"Accessories (Cladding/Banding/Fasteners/Sealant)"**
line. The per-item row table's "Material" column reads `materialCost`
directly, so it became correct automatically once the calculation engine
was fixed — no separate change needed there.

### Addendum — a component was missed in the first pass, then found and fixed

**`src/components/shared/DetailedFinalCostCard.tsx`** — the on-screen
"Detailed Final Cost" preview card (Lump Sum / Per m² / Daily Rate view,
separate from the PDF invoice) still showed Cladding/Banding/Fasteners/
Labour with no Insulation Material, Convection Layer, or Sealant line at
all, even after the first round of fixes. This card itself is generic — it
only renders whatever `lines` array it's given as a prop. The bug was a
**second, completely independent hardcoded array** in `InsulationTab.tsx`
that built this card's `lines` prop separately from the `waterfall`/
`costSplit` arrays used by the charts above it — fixing the charts did not
touch this array at all.

This was caught from a screenshot showing the card still displaying the old
breakdown after the fix was believed complete. Now fixed: `lines` includes
Insulation Material and Convection Layer (only when nonzero, matching the
chart's conditional-display pattern) and Sealant, mirroring exactly what the
charts and PDF invoice now show. Also fixed a leftover ambiguous "Material"
label in the waterfall chart's subtitle text, caught during the same pass.

**Lesson applied:** grepped the entire file afterward for every remaining
literal `'Cladding'`/`'Banding'`/`'Fasteners'` string to confirm no further
hardcoded duplicates existed before considering this done.

## Verification

- `npx tsc -b` — clean, 0 errors, both before and after the addendum fix
  (caught a stray syntax error introduced while editing — a duplicated
  semicolon — before it ever reached you, via this exact check).
- `npm run build` — clean production build.
- `npx oxlint` on every touched file — 0 new warnings.
- **Manually computed the fix's real-world impact**, not just confirmed it
  compiles: on the sample project's "Process Piping 6\" Hot" item alone
  (380 m², CaSi at ₦8,500/m²), the previously-uncosted insulation material
  adds **₦3,230,000** that was invisible in every total, KPI, chart, and
  invoice before this fix.
- Grepped for every remaining hardcoded Cladding/Banding/Fasteners string
  after the addendum fix — confirmed no further duplicates remain.

## What this does NOT change

- The Fasteners (Bolts + Washers) naming/logic was already correct per the
  report — untouched.
- Banding — already correctly a distinct field from the insulation
  material, already correctly named — untouched.
- No changes to painting, resources, or any other tab.
