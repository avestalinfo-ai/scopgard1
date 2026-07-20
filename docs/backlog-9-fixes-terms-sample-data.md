# Backlog #9 — Bug Fixes, Terms/Privacy Gate, Sample vs Blank Data

Not verified with `tsc -b`/`npm run build`/`oxlint` in this session (no
`node_modules`/network access in this sandbox). Please run all three before
shipping.

## Bug fixes

**1. Painting Invoice showing 0, 0 (reported)** — `invoiceGenerator.ts`.
Root cause: `PaintingItem.labourCost` is always `0` by design (labour moved
to the crew-based Resources & Manpower model a while back), and the invoice
never added crew cost (`calcDisciplineResourceCosts(..., 'painting', ...)`)
back in anywhere — unlike the on-screen Painting tab, which does. Both the
per-item "Labour" column *and* the Total Due were affected; Total Due was
silently understated by the full crew cost. Fixed by adding a "Crew Labour"
+ "Equipment" line to the Painting invoice's totals box and folding it into
the subtotal used for overhead/profit/contingency.

**2. Same bug in the Insulation Invoice (found while fixing #1, not
separately reported)** — identical root cause, just less visually obvious
since insulation items *do* carry a real per-item `labourCostPerM2`, so
nothing looked like an outright zero. Fixed the same way.

**3. Standalone Resources Invoice double-billing (found while fixing #1 and
#2)** — once Painting/Insulation invoices carry their own crew cost line,
a standalone Resources invoice needs to *exclude* painting/insulation crews
or the same manpower gets billed twice across separate invoices. Fixed by
scoping the standalone Resources invoice to `discipline === 'general'` only
— matching what the on-screen Resources tab already shows. The **combined
("full") invoice is unaffected** — it already showed every discipline's
crew in one consolidated Resources section, which was correct and stays
that way.

**4. "Scope Inclusion / Summary shows only paint values" (reported)** —
`SummaryTab.tsx`. The `scopeBreakdown` calculation had no branch for
`scope.tab === 'additional'`, so those rows silently computed to ₦0 (they
also have no real link to `project.additionalScopes`' items — see the
Scope Sections note below). Fixed by excluding `'additional'`-tab entries
from this list, since they were already duplicated by the correctly-costed
`project.additionalScopes` list rendered directly below. Painting/
Insulation/Resources scope rows were already computing correctly; if your
project mostly has painting scopes defined so far, that's why it looked
"paint-only" — worth confirming once you've added insulation/resource
scopes to a test project.

**Known limitation, not fixed:** per-scope costs in this same list still
reflect item-level cost only (material + per-item labour), not an
attributed share of crew Resources & Manpower cost — because a crew team
can span multiple scopes (`ALL_SCOPES` or multiple `scopeIds`), and there's
no principled way to allocate its cost to one specific scope without an
arbitrary rule. Flagging this rather than guessing at an allocation.

## "Remove Scope Sections in Painting, Insulation, Resources" — NOT done, needs a decision

I looked at this closely and stopped short of deleting anything, because
the Scope Definition card in these three tabs isn't just a duplicate
display — it's load-bearing:

- It's the **only** way to create a `Scope`, and every Painting/Insulation
  item and Resource team requires a `scopeId` to exist at all (`mkPi()`
  etc. reference `scopes[0]?.id`).
- The **Included toggle** on each scope is what the Summary tab's whole-
  scope include/exclude and the Grand Total filtering are built on.
- **Resource team output rates** (`estimatedDailyProductionRate`) are
  defined on the Scope, not the item — Resources & Manpower crew
  calculations read it from there.

Removing the card outright would break adding new items, break the
Grand Total's scope-inclusion toggle, and break crew output-rate lookups —
for Painting, Insulation, *and* Resources tabs. That's a real risk I didn't
want to take silently.

What I *did* confirm is genuinely vestigial: the **Additional** tab's
`ScopeItem` entries (which you didn't ask about) have no link at all to
`project.additionalScopes`' actual line items — they're pure decoration
there, which is exactly why they showed the extra ₦0 duplicate row fixed
above.

**Possible ways forward, if the redundant *feel* is the real complaint
rather than wanting the underlying data model gone:**
1. Fold the scope's Name/Area fields directly into each item's row (one
   place to edit instead of two), keep the Included toggle and production
   rate somewhere compact — visual consolidation, no data model change.
2. Collapse the Scope Definition card by default (still there, one click
   to expand) so it reads as secondary rather than a parallel table.
3. Something else — happy to hear what specifically feels duplicated once
   you've got a test project with real data in it, since that'll make the
   actual overlap concrete rather than architectural guesswork on my end.

## Terms/Privacy acceptance gate (built)

Recommended building the actual in-app gate rather than a read-somewhere-
else doc, since Terms §1 already commits to requiring active "I Agree"
acceptance, and a real audit trail needs a real timestamp log, not an
honor system.

- `src/legal/terms-and-conditions.md`, `src/legal/privacy-policy.md` — the
  source documents, imported via Vite's `?raw`.
- `src/data/legalVersions.ts` — `CURRENT_TERMS_VERSION`/
  `CURRENT_PRIVACY_VERSION`; bump either to force re-acceptance after a
  material change.
- `terms_acceptances` table + `accept_terms()`/`has_accepted_terms()` RPCs
  (migration `20260708000000_terms_acceptance_tracking.sql`) — an
  append-only log, not just an overwritten column, so a re-accept after a
  version bump doesn't erase the record of the earlier acceptance.
- `TermsGateModal.tsx` — blocks the whole app (both cloud and local/demo
  mode) until checked. Minimal dependency-free markdown-ish renderer (no
  new npm package) for the two documents.
- Store: `termsAcceptedVersion`/`privacyAcceptedVersion` persisted locally;
  cloud accounts additionally get checked server-side on login
  (`syncLegalAcceptanceFromCloud`) so a returning user on a fresh browser
  isn't asked again unnecessarily, while a genuinely new/declined user
  still is.

## Sample vs Blank data profiles

- **A fresh install now starts genuinely empty** at the org level — no
  pre-populated designations, employees, teams, leave requests,
  certifications, or sign-offs — except one bootstrap "Admin" profile so
  local/demo-mode sign-in (pick-a-profile) still works. This is the
  `BLANK_*` set in `defaults.ts`, wired into the store's initial state.
- **`loadSampleProject()`** now populates the *entire* demo dataset — not
  just the project, but users/employees/designations/teams/leave/
  certifications/sign-offs, plus new sample Progress/EVM data
  (`DEFAULT_PROGRESS_LOGS`/`DEFAULT_PRODUCTION_TARGETS`) — so every tab has
  something to test, including Progress/EVM which previously started empty
  even when "sample" was loaded.
- **`loadBlankProject()`** now symmetrically resets the org back to
  `BLANK_*` too, for going back to a clean slate from within the app.
- **Fictionalized the sample data** per Beta Terms §4: sample employee
  emails changed from `@avescor.com.ng` to `@demo-scopgard.test` (so nobody
  mistakes them for real staff inboxes), and the sample client changed from
  a real, identifiable company name to a fictitious one. Avescor Limited's
  own company profile (`DEFAULT_COMPANY` — the real platform operator, not
  test data) was left as-is.

## Cloud DB baseline/EVM sample data — a naming clash to flag

The Baseline/EVM sample seed I applied to the live Supabase project in the
previous session (backlog #8) also used "Nonso Okafor" /
`admin@avescor.com.ng` as a demo employee — before this session's
fictitious-data policy was set. Worth a follow-up: either fictionalize that
cloud-side seed data too, or intentionally keep it as your real bootstrap
admin record (see backlog #8's note about `handle_new_user()` auto-linking
by email) — your call, didn't want to silently change it without asking
since it's already live.
