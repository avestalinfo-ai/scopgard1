# CHANGELOG — Dark Navy Theme: Painting Hub (Phase 2 of N) — Reconciled with Parallel Work

**Important context for this entry:** while this phase was in progress, another session (attributed
as "Nonso (via Claude)" in git history — likely a separate Claude Code session working on the same
repo) pushed 3 commits directly to `main` covering real, verified work: removing a redundant UI
element, narrowing the sidebar, and — most relevantly — **a global CSS fix that supersedes most of
this phase's original approach**. Reconciled before pushing rather than overwriting their work;
see below for exactly what changed and why.

### What the parallel session already fixed (not this session's work, credited accurately)
Added `.dark` CSS class overrides in `index.css` (`.dark .text-gray-700 { color: var(--color-text)
!important; }` and equivalents for `text-gray-{4,5,6,8}00`, `bg-white`, `bg-gray-50`,
`border-gray-{100,200}`, and all `input`/`select`/`textarea` elements) — a global catch-all that
automatically dark-mode-corrects the most common Tailwind utility classes app-wide, without
needing per-component `dark:` variants for basic text/background/border colors. They also fixed a
measured contrast bug (`amber-steel` theme wasn't toggling `.dark` at all; `.dark
.text-gray-400` was hardcoded to a fixed hex that only worked for one theme) and removed a
redundant duplicate header in `DisciplineResourcesPanel.tsx`.

**Consequence:** most of this session's original per-element `dark:text-navy-XXX` /
`dark:border-navy-XXX` additions for plain gray text/borders are now redundant — the global CSS
`!important` rules already win. Not wrong, not harmful, just superseded by a more maintainable
systemic fix that arrived in parallel.

### Reconciliation performed
- Did **not** touch `DisciplineResourcesPanel.tsx`, `ThemeContext.tsx`, or `index.css` in this
  push — those belong to the parallel session's already-verified, already-live work. Re-applying
  this session's stale local copy of `DisciplineResourcesPanel.tsx` would have silently reverted
  their redundant-header fix and structural change; confirmed via `git log` on the file before
  touching anything.
- Verified (via `git log <file>`) that `PaintingHub.tsx`, `PaintingTab.tsx`,
  `PaintingSystemsStep.tsx`, and `PaintingSystemBuilder.tsx` were **not** touched by the parallel
  session — safe to push this session's work on those without conflict.
- Confirmed every changed line in those 4 files is a pure content-preserving swap (old class list
  → same content + `dark:` classes appended) via diff inspection before pushing — no accidental
  content loss from the earlier batch-replacement scripts.
- What's still genuinely additive in those 4 files despite the global CSS catch-all: teal accent
  hover-border states (`hover:border-teal-500/50`, matching the design brief's exact recipe),
  `focus:ring-teal-500` on inputs, and Badge/dark-specific color choices — none of which the
  generic gray-scale catch-all covers, since it only touches base text/bg/border colors, not
  accent/hover/focus states.

### Verified
`tsc -b`, `npm run build`, `oxlint` clean against the **actual current remote state** (not a stale
local copy) — 0 errors. Confirmed line-count symmetry (insertions == deletions) in the diff for
all 4 files pushed, confirming pure additive replacement rather than structural drift.

---



Scoped as a multi-phase effort after finding the existing theme system only partially wired —
see "What I found" below. This phase covers infrastructure + the shared components used on every
page; a full page-by-page sweep of every remaining hardcoded light-theme color continues in
subsequent phases, tracked explicitly, not silently left incomplete.

### What I found before writing any code
A real theme system already existed (7 themes, CSS custom properties, a `.dark` class toggle) —
but Tailwind's `darkMode` wasn't configured at all (defaulted to inert `media` mode, not
`class`), zero components used `dark:` variants, and most components hardcoded light-only
Tailwind classes (`bg-white`, `text-gray-700`, `border-gray-100`) directly rather than reading
the theme's CSS variables. Selecting the existing "Dark Pro" theme today would have produced a
half-dark, largely illegible result — dark card containers with light-theme text/borders/inputs
still baked in on top.

### Added / Changed
- `tailwind.config.js`: `darkMode: 'class'` — makes `dark:` variants actually respond to the
  `.dark` class `ThemeContext` already toggles.
- `ThemeContext.tsx`: "Dark Pro" theme's palette replaced with the exact recipe from the design
  brief — navy-900 (`#071c4d`) page background, navy-800 (`#122f66`) cards, teal-500 (`#00a78c`)
  accent — instead of its previous unrelated slate-blue palette. Set as the **default** theme for
  new sessions (existing users' explicit theme choice in `localStorage` is respected either way).
- Retrofitted every shared/reused primitive with `dark:` variants: `Button` (all 5 variants —
  `primary` uses teal in dark mode rather than navy, since a navy button on a navy-900/800
  background would have too little contrast), `Input`, `Select`, `Textarea`, `Badge` (9 colors —
  switched from light `-50` backgrounds to translucent `/15` backgrounds with lighter text, since
  the light versions would wash out against a dark card), `Modal`, `SectionHeader`, `Toggle`,
  `CostDisplay`, `EmptyState`, `Divider`, `Tooltip` (all in `shared/UI.tsx`); `Field`, `TextInput`,
  `NumInput`, `SelectInput` (`FormField.tsx`). `SectionCard` and `Card` needed no changes — they
  already read the theme's CSS variables for background/border/shadow.
- The widely copy-pasted local `const inp = '...'` input-style string (identical across
  `PaintingTab.tsx`, `InsulationTab.tsx`, `ProgressTab.tsx`, `PaintingSystemBuilder.tsx`) updated
  with matching `dark:` variants in all 4 files in one pass, since it was byte-identical in each.

### Explicitly not done yet (this phase's honest boundary)
Every other page's own hardcoded colors — Setup, Summary, the 4 discipline hubs' page-specific
markup (tables, custom-styled divs outside the shared components above), HR's 8 sub-pages,
Library, Team, Organizations, Preferences, Dashboard, Progress/EVM, Activity Log — still need
their own `dark:` variant sweep. The shared components above cover a meaningful fraction of what
renders on each page (every button, badge, modal, and standard form field), but not page-specific
custom JSX. Continuing phase by phase, each pushed separately as agreed.

### Verified
`tsc -b`, `npm run build`, `oxlint` clean (48 warnings, same as before this phase — zero new).
Rendered a static preview harness reproducing the exact CSS variables and Tailwind classes now in
use (card header/body, form fields, buttons, badges) to check the color pairings hold up, rather
than trusting class names alone.

---



### Audit findings (before any code changed)
Traced every file touching `displayMode` and found it was a complete no-op: the Settings picker
saved your choice correctly, but nothing in the app ever read it back to change anything.
`SummaryTab.tsx` destructured it and never used it again; `PreferencesTab.tsx` destructured both
`displayMode` and `setDisplayMode` and used neither (a dead, unrendered duplicate of the one real
control in `GlobalSettings.tsx`). Separately, a fully-working PDF invoice generator already
existed (`invoiceGenerator.ts`) but had zero connection to this toggle — there was no
`generateQuotation()` or any Quotation concept anywhere in the code, only the button label.

### Added — now genuinely wired up
- **Summary vs Detailed** (`SummaryTab.tsx`): Summary now shows only the hero KPI cards, with a
  note pointing to Settings to switch; Detailed (and Quotation/Invoice, since those are about PDF
  output rather than on-screen display) show the full waterfall/donut/cost-breakdown/benchmark
  view exactly as before.
- **Quotation as a real document type** (`invoiceGenerator.ts`): `generateInvoice()` now takes a
  `mode: 'invoice' | 'quotation'` parameter. Quotation mode hides the Overhead/Profit/Contingency
  breakdown rows (client shouldn't see margin structure) via a new `stripMarkupRows()` helper
  applied to all 9 totals-box calls in the file — every line item, subtotal, and the final total
  itself are otherwise identical to a full Invoice. Title changes to "…QUOTATION" and the
  reference number prefix changes to `QUO-` instead of `INV-`.
- `InvoiceButton.tsx` (used on every discipline hub's Cost Breakdown page) and `SummaryTab.tsx`'s
  Export PDF button both now read the Display Mode setting and automatically generate a Quotation
  instead of an Invoice when that's selected — button labels update too ("Painting Quotation" vs
  "Painting Invoice", "Export Quotation PDF" vs "Export PDF").
- Removed the dead, unrendered `displayMode`/`setDisplayMode` destructure in `PreferencesTab.tsx`
  rather than adding a second, redundant control — Display Mode's one home stays
  Settings → Display & Units.

### Verified
`tsc -b`, `npm run build`, `oxlint` clean (48 warnings, down from 52 at the start of this session —
three more dead-code removals along the way, zero new warnings). Directly exercised
`stripMarkupRows()` in Node against a representative totals array: confirmed invoice mode passes
every row through unchanged, quotation mode drops exactly the 3 markup rows and nothing else,
final total untouched in both.

---



### Added
- **`CurrencySelect.tsx`** (new, shared) — compact dropdown field showing the selected currency
  (symbol + code + name); clicking opens a panel with a search box (filters by code or name,
  case-insensitive) and a scrollable list of all 19 supported currencies, auto-focuses the search
  input on open, closes on selection or click-outside.
- Replaces two previous currency pickers: the plain `<select>` on the Project Setup panel, and the
  2-column grid of 19 buttons in Settings → Display & Units (the latter was the specific one shown
  in the design brief's mockup — a compact field now, not a large always-expanded grid).

### Fixed (found while touching this code, unrelated to the dropdown itself)
- Removed two now-provably-dead pieces of code while in these files: an unused `Currency` type
  import in `GlobalSettings.tsx`, and an unused `units` destructure in `ProjectSetupPanel.tsx`
  (pre-existing, not introduced by this change — confirmed via diff against the last pushed
  commit before removing it).

### Verified
`tsc -b`, `npm run build`, `oxlint` all clean — warning count actually dropped (52 → 51) from
removing the two dead-code items above, no new warnings introduced. Directly exercised the
search-filter logic in Node (partial code match, partial name match, case-insensitivity, and the
empty-result case) rather than assuming it from reading the code.

---



Replicates the Painting hub pattern (confirmed good) to Insulation, Scaffolding, and Additional
Scopes — each adapted to its own actual internal structure rather than forced into an identical
step count, since the four disciplines aren't built the same way underneath.

### Added
- **`InsulationHub.tsx`** — 5 steps: Setup → Insulation Spec → Add Team → Final Cost Baseline →
  Cost Breakdown. Same shape as Painting; Insulation's spec library is compact enough to embed
  directly rather than needing its own separate file like `PaintingSystemsStep`.
- **`ScaffoldHub.tsx`** — 4 steps: Setup → Procurement & Labour → Final Cost Baseline → Cost
  Breakdown. Scaffolding has no Setup/Scope/Team split at all — it's built around a single
  "Scenario" concept (system type, geometry, site conditions, procurement mode, material catalog,
  Bill of Quantities) — so the steps are adapted to match: Setup covers the scenario switcher +
  Scenario/Geometry/Site Conditions cards, Procurement & Labour covers crew/rates/catalog, "Final
  Cost Baseline" is the Bill of Quantities table, and Cost Breakdown covers charts + scenario
  comparison + compliance notes + optimization suggestions + formula transparency.
- **`AdditionalHub.tsx`** — 2 steps: Scopes & Items → Cost Breakdown. Additional Scopes has no
  separate Setup/System/Team concept either — a "scope" here doubles as both its own definition
  and its line items in one editor, so there's genuinely nothing to split into more steps without
  manufacturing an empty one. Kept it honest to what's actually there rather than padding to match
  Painting's step count for consistency's sake.
- `InsulationTab.tsx`, `ScaffoldTab.tsx`, `AdditionalTab.tsx` each gained the same `visibleSection`
  prop pattern as `PaintingTab.tsx` (default `'all'`, so nothing changes wherever this prop isn't
  passed) — zero duplication of calculations in any of the three; every hub step renders a slice
  of the exact same state/hooks the original single-page tab already had.
- `App.tsx` now routes `painting` / `insulation` / `scaffolding` / `additional` to their Hub
  components instead of the bare Tab components.

### Verified
`tsc -b`, `npm run build`, and `oxlint` all clean (52 pre-existing warnings, 0 errors — same count
as before this change). Additionally grepped the built bundle for each hub's step labels ("Final
Cost Baseline", "Insulation Spec", "Procurement & Labour", "Scopes & Items", etc.) to confirm every
new component actually made it into the compiled output, not just that the source typechecks.

---



First pass on the "Create THIS theme" design brief (16-page PDF). Two things fully done in this
round; the rest of that brief tracked below as explicit next steps, not silently skipped.

### Done: New logo
- Extracted the shield mark + "Scopgard" wordmark directly from the PDF's embedded images (not
  redrawn/approximated), isolated the shield's navy backdrop into true transparency via chroma-key,
  and regenerated the full icon set (favicons, PWA icons incl. maskable, Apple touch icon, in-app
  header/login logo) at the same file paths as before — no code changes needed to pick these up.
- Fixed 3 spots that wrapped the new logo in a white box: `Header.tsx`, `LoginScreen.tsx`,
  `WelcomeModal.tsx`. The new shield's outline is itself white and reads correctly directly on the
  navy backgrounds it's placed on — boxed in white, that outline disappeared. Caught by rendering
  each context and looking, not assumed from the file swap alone.

### Done: Painting workflow restructure (reference implementation for the other 3 disciplines)
- **Sidebar reverted to separate top-level items** — Painting / Insulation / Scaffolding /
  Additional Scopes, replacing the grouped "Scope Definition" / "Scaffolding & Additional" steps
  from the previous round. Painting Systems is no longer its own sidebar entry.
- **`PaintingHub.tsx`** (new) — Painting is now a real page (not a popup) with its own 5-step
  internal sub-navigation: **Setup → Painting System → Add Team → Final Cost Baseline → Cost
  Breakdown**, Previous/Next between each, matching the flowchart's "Separate Page" structure.
  "Add Team" and "Manpower/Equipment/Consumables" are one combined step, not three separate ones —
  in this app's actual data model a Team already bundles all three (adding a team adds its
  manpower + equipment + consumables together), so splitting them into hard-separated tabs would
  fight how the data is actually structured rather than just reorganize its presentation.
- `PaintingTab.tsx` gained a `visibleSection` prop (`'all' | 'setup' | 'scope' | 'resources' |
  'final'`, default `'all'` so the original full-page layout is unchanged wherever nothing passes
  this prop) — each hub step reuses the exact same state, hooks, and calculations as the original
  single-page Painting tab, just rendering one section at a time. Zero duplication of calculation
  logic. "Painting Items" renamed to "Final Cost Baseline" in the new hub only — the legacy 'all'
  view keeps the old label.
- **`GettingStartedWizard.tsx` reduced from 4 pages to 2** (Project Setup → Assign Team). Define
  Scope and Manpower & Resources used to live here, but now that each discipline owns those
  internally (Painting first), keeping them in both places would mean two different places to do
  the same thing. **This is an inference, not an explicit instruction** — flagged here and in the
  file's own comment so it's easy to reverse if that's not what was wanted.
- **Step progress bar** (`WorkflowChrome.tsx`) shrunk to a `max-w-md` block (roughly half its
  previous full-width footprint) and gained a **Hide progress / Show progress** toggle
  (`progressBarVisible` in the store, persisted per-user) — collapses to a thin one-line strip
  when hidden rather than disappearing entirely, so you always still know which step you're on.

### Explicitly not done yet (tracked, not silently skipped)
The full PDF brief covers considerably more than this round — by design, agreed to build the
Painting pattern first, confirm it's right, then replicate to the other 3 disciplines rather than
build all 4 blind:
- Insulation / Scaffolding / Additional Scopes getting the same hub treatment as Painting.
- New card recipe (`bg-navy-900 border-navy-700 rounded-3xl ... hover:border-teal-500/50`) and
  dark-themed redesign of the Setup form / entry fields.
- Activating the existing Metric/Imperial toggle so it actually converts labels and values
  (currently a preference that's stored but not read anywhere in calculations/display).
- Searchable currency dropdown.
- Full marketing-style pre-login landing page (nav, pricing, feature grid, "Start 14-Day Free
  Trial") replacing the current sign-in screen.
- Auditing what the existing Summary/Detailed/Quotation/Invoice "Display Mode" toggle currently
  does vs. what's still a no-op.
- New "Subcontractors" resource type — named in the Insulation/General Resources flowcharts but
  doesn't exist anywhere in the current data model (no type, no store fields) — this is a genuinely
  new feature, not a reorganization, whenever those disciplines' turn comes up.

---



Restructures the front of the guided workflow into a popup wizard, per explicit direction. Also
corrects a prior misread of an earlier request, and fixes a real duplicate-totals confusion.

### Added
- **Getting Started wizard** (`GettingStartedWizard.tsx`) — a popup dialog with 4 pages: Setup →
  Define Scope (Painting/Insulation sub-tabs) → Assign Team → Manpower & Resources, each with
  Back/Next. Reuses the existing `SetupStep`/`PaintingTab`/`InsulationTab`/`TeamTab`/`ResourcesTab`
  components unchanged, just embedded in a modal instead of routed as separate pages. Finishing
  navigates straight to Analysis & Summary ("load page for combining them... which showed data
  chart and all").
- Sidebar's "Estimation Workflow" is now 5 steps: **Getting Started** (opens the wizard) →
  Painting Systems → Scaffolding/Additional → Analysis & Summary → Reports & Export — the latter
  four unchanged from before, per explicit instruction to keep them as separate full-page steps.
- `WorkflowStep` gained a `kind: 'page' | 'wizard'` discriminator and an optional `progressTabs`
  field (for steps like the wizard that track completion via TabIds that aren't themselves
  routable pages) — `config/workflow.ts`.
- Store: `gettingStartedOpen`/`gettingStartedStep` + open/close/set actions. Not persisted —
  always closed on reload, consistent with other transient UI state.
- Default landing page changed from `'painting'` to `'summary'` (new project, sample project,
  blank project, and opening a project from the library) — `'painting'` was never meant to be a
  bare landing page once it stopped being an independently-routed workflow step.
- "Get Started" on the Welcome modal now opens this wizard directly, instead of just dismissing
  the modal with nowhere in particular to go next.

### Fixed (self-correction)
- A previous change hid the "Section Total" KPI card on Painting/Insulation on a misread of an
  earlier request. **Reverted** — that KPI card is back exactly as it was.
- What was actually meant: the **"Scope Summary"** table nested inside `DetailedFinalCostCard`
  (used on Painting/Insulation/Resources/Additional) shows each scope's *pre-markup* subtotal,
  while the same card's "Detailed Final Cost" table just above it shows the *post-markup* TOTAL
  DUE — two legitimately different numbers sitting close together, reading as an inconsistency.
  Added a `showScopeSummary` prop (default `true`, unchanged elsewhere) and set it `false`
  specifically on **Painting** and **Insulation** (the two pages named). Scaffolding was also
  named but doesn't currently render this component at all — nothing to change there.
- Checked whether `SummaryTab.tsx`'s Grand Total needed to be repointed at "Detailed Final Cost"
  as requested — it already calls the same `calcSectionTotal()` function `DetailedFinalCostCard`
  uses (via `calcGrandTotal()`), just applied once across the combined project subtotal rather
  than per-section. Mathematically equivalent for percentage-based overhead/profit/contingency/
  VAT, so no source-of-truth change was actually needed — confirmed by reading the calculation
  code, not assumed.

---



Addresses feedback that the interface felt visually flat/confusing — section headers (the title
bar above every data table: Painting Items, Painting System Library, Employee Directory, Resources,
etc.) now use a solid navy-900 background matching the sidebar, instead of plain white, giving
much clearer visual separation between sections.

### Changed
- `SectionCard` (`FormField.tsx`) — the single shared component behind these headers across the
  whole app (9 files use it) — header background changed to `bg-navy-900`, title text to white,
  subtitle/icon/chevron to a light navy tone for readability against the dark background.
- Fixed 4 contrast issues this surfaced: a few `action` buttons inside these headers used the
  `ghost` variant (dark gray text, meant for light backgrounds) or `text-gray-300` icon buttons,
  both of which would have been hard to read against the new dark header. Switched those specific
  instances to `secondary` (white background, works on any color behind it) or a light navy tone
  — `SummaryTab.tsx`, `PaintingTab.tsx`, `LibraryTab.tsx`, `AdditionalTab.tsx`. Other `ghost`
  buttons elsewhere in the app (modal footers, list rows) sit on white backgrounds already and
  were left untouched — that's correct there, only the header-specific ones needed changing.

### Verified
Rendered the exact header markup/colors standalone in a headless browser to visually confirm
contrast before shipping, rather than assuming from the class names alone.

---



Closes the gap where creating an org invite had no way to actually hand it to someone unless you'd
separately deployed the `invite-org-member` edge function.

### Added
- `orgService.ts`: `inviteToOrg()` now returns the created invite's token + a ready-to-share link
  (`inviteAcceptanceLink()`, built from `window.location.origin` so it's correct on any
  deployment — production, preview, or localhost — without hardcoding a domain). `listOrgInvites()`
  now also selects `token` (safe: RLS already restricts reading `org_invites` rows to that org's
  own admins/super_admins — the only people who should be able to see and share the link anyway).
- `OrganizationsPanel.tsx`: right after creating an invite, shows the link in a copyable field
  immediately; every pending invite in the list also gets its own copy-link button. Works with
  zero additional setup — no edge function deployment required for this path.

---



Fixed a serious bug where the app could freeze the entire browser (reported by a user as
"hangs the entire computer") on the login screen, before any sign-in attempt.

### Root cause
`bootstrapPersistence()` ran unconditionally on every app mount — including on the login
screen, before any session exists — and it called `hydrateHRFromCloud()`, which fires 6
parallel Supabase queries (employees, teams, leave requests, certifications, sign-offs,
designations). Every one of those queries was **guaranteed to fail**: RLS requires
`auth.uid()` to resolve to a real, authenticated, org-scoped user, and there is no session yet
on the login screen. `refreshLibrary()`'s cloud branch had the same issue for the projects
table. Net effect: **every single visit to the login screen fired a burst of 6+ simultaneous
cross-origin requests that were certain to fail**, before the person had done anything at all.

### How this was actually found (not guessed)
This one took real reproduction, not just code review, because it didn't show up in a quick
read-through and only manifested intermittently:
1. Installed a headless Chromium in the sandbox (found and reused an existing Puppeteer-cached
   binary, since the sandbox's own network policy blocks Playwright's normal browser download).
2. Served the actual production build (`vite preview`) and loaded it with Playwright, with the
   real `qkhjrmluokvrpryniqbl` Supabase credentials baked in exactly as they are in production.
3. First passive-load attempt: the test script itself had to be force-killed after 50 seconds —
   `page.evaluate()` never returned, which only happens when the page's JS main thread is
   genuinely, synchronously blocked (this rules out a slow network call, which is async and
   doesn't block the main thread on its own).
4. Added temporary `console.log` checkpoints through `bootstrapPersistence()`'s call chain,
   rebuilt, and reran — this pinpointed execution stalling inside `refreshLibrary()` /
   `hydrateHRFromCloud()`, specifically around repeated, near-simultaneous requests to the
   `projects` table failing with a CORS/preflight error.
5. Confirmed the failure was present **before any login**, by checking the exact sequence of
   `[DEBUG]` log lines against network activity timestamps.

### Fix
- `hydrateHRFromCloud()` and the cloud branch of `refreshLibrary()` now both check
  `get().currentUser` and no-op until a real session exists.
- `loginCloud()` (already the single place a Supabase session becomes "logged in" client-side)
  now explicitly triggers both `hydrateHRFromCloud()` and `refreshLibrary()` right after setting
  `currentUser`, so cloud data still loads immediately on successful sign-in — this was already
  true for HR data and is now also true for the project library, which previously only picked up
  cloud projects on the *next* full page load.

### Verified
- Re-ran the same headless-browser reproduction: **zero** Supabase requests fire before login
  (confirmed via network listener over a 15s passive observation), and the DOM stays stable
  (52 nodes, no growth) — page never becomes unresponsive.
- Simulated an actual sign-in attempt (invalid credentials, so the request genuinely fails) and
  confirmed the page stays fully responsive throughout and afterward — no hang, graceful error
  handling.
- Repeated the passive-load test multiple times to rule out a lucky one-off — consistent pass
  every time, unlike the pre-fix version, which intermittently hung in the exact same sandboxed
  test setup depending on request timing.

### Note on the CORS error itself
The specific CORS-preflight failure seen during reproduction is very likely an artifact of *this
sandbox's own restricted network egress* (its network policy doesn't allow the coding sandbox to
reach `supabase.co` at all), not necessarily identical to whatever was failing in the user's real
browser session. That distinction doesn't matter for the fix: regardless of *why* an
unauthenticated cloud pull fails — CORS, RLS, an expired token, a network blip — it should never
have been attempted before login in the first place. Removing the trigger removes the entire
class of failure, not just the one variant that happened to reproduce here.

---


Re-pointed the app at a new Supabase project and documented the actual production frontend host.
No application code changed — this is configuration + docs only.

### Changed
- `.env.local` → new project: `qkhjrmluokvrpryniqbl` (was `mnzamkodzptdshufemsx`), using the new
  `sb_publishable_...`-format key (consistent with the previous project's convention).
- Added `supabase/config.toml` (new file — didn't exist before), pre-linked to
  `qkhjrmluokvrpryniqbl`, so `supabase link` / `supabase db push` work without a separate
  `supabase init`.
- `README_CLOUD.md`: added a "live configuration" callout at the top (project ref, Site URL,
  where the env vars need to be set in both Supabase and Vercel); added the previously-missing
  **Authentication → URL Configuration** (Site URL / Redirect URLs) step to the setup walkthrough
  — needed for magic-link/OAuth redirects to resolve correctly against a real deployed domain
  rather than `localhost`, and easy to miss since sign-in fails silently (wrong redirect) rather
  than erroring when it's not set; added a **Deploying to Vercel** section (`https://scopgard1.vercel.app`
  is this project's actual host — the Cloudflare Pages section added earlier is still accurate but
  wasn't what's actually in use).
- `src/legal/supabase-dpa-checklist.md`: updated the project ref in the (forward-looking, "go do
  this now") DPA acceptance action item. Flagged — not guessed — that the checklist's `eu-west-1`/
  AWS Ireland region claim was tied to the *old* project and needs re-verifying against the new
  one's actual dashboard setting before relying on it for the NDPA cross-border-transfer reasoning
  in the same document.

### Deliberately not changed
- `docs/backlog-7-*.md` and `docs/backlog-8-*.md` reference the old project ref
  (`mnzamkodzptdshufemsx`) in descriptions of verification that was actually performed against
  that project at the time. Rewriting those to point at the new ref would make them factually
  wrong about what was tested when — they're historical session logs, not live config.
- `.env.example` stays generic (`YOUR-PROJECT-REF`, `YOUR-ANON-PUBLIC-KEY`) — it's the template
  for anyone else standing up their own Supabase project from this codebase, not this specific
  deployment's values.
- No code changed: auth redirects already use `window.location.origin` dynamically
  (`src/lib/supabase/authService.ts`), not a hardcoded URL, so no source changes were needed there
  — only the Supabase dashboard's own Redirect URL allow-list, which is documented, not code.

### Still needs doing (dashboard-side, can't be done from this codebase)
- In the Supabase dashboard for `qkhjrmluokvrpryniqbl`: enable the Email/Google/Magic Link auth
  providers, set Site URL + Redirect URLs, then run `supabase/schema.sql` followed by every file
  in `supabase/migrations/` **in order** (including `20260710000000_organizations_multi_tenant_rbac.sql`
  — read that migration's own header before running it on a database with real data).
- In Vercel: set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` for both Production and Preview
  environments (they don't share automatically), then redeploy — env var changes don't apply
  retroactively to an already-built deployment.

---


Two-phase delivery, verified end-to-end (not just written and shipped): Phase 1 rebuilds the
navigation as a guided, sequential workflow; Phase 2 adds real multi-tenant organizations with
org-level RBAC on top of the existing Supabase/RLS backend.

## Phase 1 — Guided Sequential Workflow

### Added
- **Left sidebar navigation** (`src/components/layout/Sidebar.tsx`) replaces the old top-tab
  strip. Persistent + collapsible on desktop, slide-over drawer on mobile (hamburger button in
  the header). Two sections: an ordered **Estimation Workflow** (Setup → Painting → Insulation →
  Resources → Scaffolding → Additional → Summary → Reports, with a live completion count and
  progress bar) and a non-linear **Workspace** section (Dashboard, Progress, Team, Organizations,
  HR, Activity Log, Preferences) for things you might check at any point, not as part of one
  pipeline.
- **`WorkflowChrome`** (`src/components/layout/WorkflowChrome.tsx`) wraps every step: a top
  progress bar, a "Back to X" link, and Previous / Save & Continue / Finish controls at the
  bottom. Workspace (non-linear) pages get a lighter header with a "back to workflow" jump link
  back to wherever the guided flow left off.
- **New "Project Setup" step** (`src/components/tabs/SetupStep.tsx`) — the existing
  `ProjectSetupPanel` (previously collapsed inside every tab) is now also its own dedicated first
  step, expanded by default.
- **HR sub-navigation reordered** to Employee Directory → Teams → Leave → Certifications → Org
  Chart → Designations (Compliance + Sign-offs moved to the end, since they're cross-cutting
  rather than part of onboarding), with the same Previous/Next pattern as the main workflow.
- `src/config/workflow.ts` is the single source of truth for step order, labels, icons, and
  permission gating — sidebar, progress bar, and Previous/Next all read from it.

### Fixed
- `handle_new_user()` in `supabase/schema.sql` declared `employees%rowtype` before the
  `employees` table exists later in the same file — `%ROWTYPE` is resolved at `CREATE FUNCTION`
  time, so a fresh top-to-bottom run of `schema.sql` would fail here. Changed to `record`, which
  defers resolution to call time. Found while locally verifying the Phase 2 migration against a
  real Postgres instance (see below) — unrelated to organizations, but blocking either way.

### Notes
- `existing components were kept and wrapped, not rewritten` — all calculation logic, EVM/
  baseline handling, and the HR module's internals are untouched; this phase only changes how you
  navigate between them.
- Mapping the prompt's illustrative 7-step example onto the actual existing tabs required a few
  judgment calls (e.g. Painting Systems stayed inside the Painting step as a modal rather than
  becoming its own page, since `PaintingSystemBuilder` is tightly coupled to `PaintingTab`'s
  state; "Reports & Export" maps to the existing Library tab, which already holds
  save/export/invoice/snapshot functionality — there's no separate PDF/Excel tab to relocate).

## Phase 2 — Multi-tenant Organizations + Org-level RBAC

### Added
- **New migration**: `supabase/migrations/20260710000000_organizations_multi_tenant_rbac.sql` —
  `organizations`, `org_members` (role: `super_admin` / `admin` / `member`), `org_invites`, an
  `org_id` column on `projects`, `employees`, `teams`, `leave_requests`, `certifications`,
  `sign_offs`, `notifications`, `usage_events`, and `designations`, plus rewritten RLS policies on
  all of those tables (and `audit_logs`) so access is bounded by org membership, not just the
  existing 13-role app-level system. Full design rationale and a "read before running on a live
  database" section are in the migration's own header comment — **read that before applying to
  production.**
- **`create_organization(name)`** and **`accept_org_invite(token)`** RPCs — back the "create a
  team" and "join via invite link" flows.
- **`is_platform_super_admin`** column on `profiles` — a deliberately separate, more powerful tier
  than an org's own `super_admin`, for true cross-tenant (platform-operator) access. Every profile
  that currently has the legacy global `role = 'admin'` is granted this automatically by the
  migration, so **nobody who could see everything before this migration loses access the moment
  it runs** — but you should review who actually needs it going forward (see the migration's
  "PLATFORM SUPER ADMIN BACKFILL" section).
- **Client**: `src/lib/supabase/orgService.ts` (list/create orgs, list members/invites, invite,
  change role, remove member, accept invite) and `src/components/settings/OrganizationsPanel.tsx`
  — a real, working "Organizations" page in the sidebar's Workspace section: create an org, see
  who's in it, invite by email + role, change roles, revoke invites.
- **Edge function**: `supabase/functions/invite-org-member/index.ts`, mirroring the existing
  `invite-employee` function's structure and security model (server-side admin check via the
  caller's own JWT, existing-account short-circuit, Supabase Auth invite email otherwise).
- **Invite acceptance flow**: signing in with `?invite=<token>` in the URL now automatically calls
  `accept_org_invite` and shows a status banner (`App.tsx`), then strips the param.

### Fixed (found while verifying the migration, not part of the original ask)
- **Infinite RLS recursion between `projects` and `project_members`** — both tables' policies had
  a raw cross-table `EXISTS()` lookup pointing at each other (`projects` checking
  `project_members`, and `project_members_manage_owner_or_admin` checking `projects.owner_id`).
  Under RLS, querying a protected table re-triggers *that table's own* policies — which here
  looped back to the first table — causing `ERROR: infinite recursion detected in policy` for any
  real (non-superuser) session. This is pre-existing and has nothing to do with organizations; it
  just happens to sit directly in the policies this migration needed to extend, and would have
  made **every** `projects`/`project_members` query fail for a normal logged-in user, in any
  environment, with or without this migration. Fixed with `SECURITY DEFINER` helper functions
  (`is_project_owner`, `is_project_member_direct`) that break the cycle, matching the pattern
  already used elsewhere in this codebase (`is_project_member()` in
  `20260709000000_audit_log.sql`).

### How this was verified
Rather than shipping SQL that had only been read, not run: installed Postgres 16 locally, built a
minimal `auth.uid()`/`auth.users` shim, and applied `schema.sql` + every existing migration + this
new one in order against a clean database. Then, as non-superuser sessions impersonating two
separate org owners (`SET ROLE authenticated` + `set_config('scopgard.test_uid', ...)`), confirmed:
each org owner sees only their own org's projects/employees; a platform super admin sees both;
`create_organization` and `accept_org_invite` work end-to-end (created two orgs, invited and
accepted a real invite, confirmed the invited user's project visibility); and that org-tier
`admin`/`super_admin` correctly grants broader access than the underlying app-level `role` alone
would. `pg_cron` and Supabase's own `auth`/role setup were stubbed for local testing only — those
lines are unmodified in the actual `schema.sql`/migration files.

### Known follow-ups (not done in this pass — flagged, not silently skipped)
- The rest of the client (project loading, HR data fetches, etc.) doesn't filter by `org_id` yet
  — the DB now enforces the boundary via RLS regardless, but there's no "org switcher" changing
  *which* org's data a multi-org user is currently working in; they'll see the union of
  everything RLS allows. Wiring an active-org selector through the data-loading layer is the
  natural next step.
- `invite-org-member` needs to be deployed (`supabase functions deploy invite-org-member`) for
  invite emails to actually send; `OrganizationsPanel` creates a valid, acceptable invite row
  either way, but without the function you'd share the acceptance link manually.
- Run the migration on staging first and deliberately review the platform-super-admin backfill
  list before production — see the migration file's own header.

---


Follow-on to v9.4.0 (Phase 0: Foundation). This pass addressed the real findings from a full,
correctly-scoped lint audit — see prior correspondence for the corrected numbers (75 warnings,
0 errors on `src/` — the "38k warnings" figure from the previous session was an artifact of
`npm run lint` scanning `node_modules` with no ignore pattern configured; not a real code-quality
signal).

## Fixed

### 1. `react-hooks/exhaustive-deps` — real bug, not just lint noise
`src/components/shared/PaintingSystemBuilder.tsx` — the modal's form-reset `useEffect` was missing
`initialSystem` from its dependency array. Fixed by adding it (safe — it's backed by stable
`useState` in the parent, `PaintingTab.tsx`'s `copySystem`, so this doesn't change render
frequency, it closes a real gap).

**Deliberately did NOT add** `existingSystem`'s fields, despite the linter asking for them.
`existingSystem` is re-derived from the store via `.find()` on every render — adding it would make
this effect re-fire (and silently overwrite the user's in-progress edits) any time an unrelated
part of the project changes while the modal is open. That would have been a worse bug than the one
being fixed. Suppressed with a targeted `eslint-disable-next-line` and a comment explaining why,
so the next person doesn't "fix" this into a real bug.

### 2. `oxc(erasing-op)` — cosmetic
`src/utils/evmEngine.ts` line 162 — `pv: bac * 0` simplified to `pv: 0`. Confirmed this sits in the
EVM engine's zero-state fallback branch (no logs yet) — functionally identical before and after,
just removes a "wait, is this a bug?" moment for the next reader.

### 3. `eslint(no-unused-vars)` — mechanical portion only
Ran `oxlint --fix-suggestions` (multiple passes, since each pass surfaced a few more once earlier
ones were cleared) — reduced from 66 to 35 unused-var warnings. **Verified this only removed dead
imports and import-destructure entries, never any computed logic** (checked the diff on every
touched file before accepting; `useMemo` blocks and their variables were untouched by the tool).
`tsc -b` and `npm run build` both verified clean after.

## Deliberately NOT auto-fixed — needs a human look

35 unused-var warnings remain, spread across 14 files. Most are genuinely inert leftovers, but two
clusters look like signals of incomplete/disconnected features rather than dead code, and I didn't
want to delete them without you seeing them first:

- **`ResourcesTab.tsx`: `can`** — a permission-check helper is destructured from the store and
  never called. Worth checking whether part of this tab should be role-gated and the gate was
  dropped, rather than assuming this is just unused.
- **Theme/unit/display-mode cluster** — `theme`, `isDark` (`PreferencesTab.tsx`, `WelcomeModal.tsx`),
  `unitSystem`/`setUnitSystem` (`PreferencesTab.tsx`, `GlobalSettings.tsx`), `displayMode`/
  `setDisplayMode` (`PreferencesTab.tsx`, `SummaryTab.tsx`) are all unused across multiple files.
  Both state and setter being unused, in more than one file, usually means a settings feature
  (theme toggle, metric/imperial switching) exists in the store but its UI controls were never
  wired up or got disconnected later. Worth a deliberate decision: finish wiring it, or remove it
  outright — not a silent auto-delete.

Full remaining list, by file:

```
DisciplineResourcesPanel.tsx   totalLabour, totalEquip, teamBarData, roleData, memberTeamId, memberView, equipView, resView
PreferencesTab.tsx             theme, isDark, unitSystem, setUnitSystem, displayMode, setDisplayMode
SummaryTab.tsx                 fmtArea, units, displayMode, markupBar
PaintingSystemBuilder.tsx      addLayer, updateLayer, deleteLayer   (dead — component manages layers locally, submits atomically on save)
GlobalSettings.tsx             unitSystem, setUnitSystem
FormField.tsx                  decimals, trend
Header.tsx                     saveProjectToLibrary, fmt
ProjectSetupPanel.tsx          CURRENCIES, units
calculations.ts                fil
invoiceGenerator.ts            symbol
AdditionalTab.tsx              i
ResourcesTab.tsx               can
WelcomeModal.tsx               theme
ExcelImportModal.tsx           type
```

## Not touched this pass

`react(only-export-components)` — 7 occurrences, dev-experience only (Vite Fast Refresh), zero
production impact. Left as-is; low priority.

## Verified before delivery

- `npx tsc -b` — clean
- `npm run build` — clean production build
- `npx oxlint src/` — 42 warnings remaining (down from 75), 0 errors, all reviewed and categorized above# CHANGELOG — Dark Navy Theme: Infrastructure + Core Components (Phase 1 of N)

Scoped as a multi-phase effort after finding the existing theme system only partially wired —
see "What I found" below. This phase covers infrastructure + the shared components used on every
page; a full page-by-page sweep of every remaining hardcoded light-theme color continues in
subsequent phases, tracked explicitly, not silently left incomplete.

### What I found before writing any code
A real theme system already existed (7 themes, CSS custom properties, a `.dark` class toggle) —
but Tailwind's `darkMode` wasn't configured at all (defaulted to inert `media` mode, not
`class`), zero components used `dark:` variants, and most components hardcoded light-only
Tailwind classes (`bg-white`, `text-gray-700`, `border-gray-100`) directly rather than reading
the theme's CSS variables. Selecting the existing "Dark Pro" theme today would have produced a
half-dark, largely illegible result — dark card containers with light-theme text/borders/inputs
still baked in on top.

### Added / Changed
- `tailwind.config.js`: `darkMode: 'class'` — makes `dark:` variants actually respond to the
  `.dark` class `ThemeContext` already toggles.
- `ThemeContext.tsx`: "Dark Pro" theme's palette replaced with the exact recipe from the design
  brief — navy-900 (`#071c4d`) page background, navy-800 (`#122f66`) cards, teal-500 (`#00a78c`)
  accent — instead of its previous unrelated slate-blue palette. Set as the **default** theme for
  new sessions (existing users' explicit theme choice in `localStorage` is respected either way).
- Retrofitted every shared/reused primitive with `dark:` variants: `Button` (all 5 variants —
  `primary` uses teal in dark mode rather than navy, since a navy button on a navy-900/800
  background would have too little contrast), `Input`, `Select`, `Textarea`, `Badge` (9 colors —
  switched from light `-50` backgrounds to translucent `/15` backgrounds with lighter text, since
  the light versions would wash out against a dark card), `Modal`, `SectionHeader`, `Toggle`,
  `CostDisplay`, `EmptyState`, `Divider`, `Tooltip` (all in `shared/UI.tsx`); `Field`, `TextInput`,
  `NumInput`, `SelectInput` (`FormField.tsx`). `SectionCard` and `Card` needed no changes — they
  already read the theme's CSS variables for background/border/shadow.
- The widely copy-pasted local `const inp = '...'` input-style string (identical across
  `PaintingTab.tsx`, `InsulationTab.tsx`, `ProgressTab.tsx`, `PaintingSystemBuilder.tsx`) updated
  with matching `dark:` variants in all 4 files in one pass, since it was byte-identical in each.

### Explicitly not done yet (this phase's honest boundary)
Every other page's own hardcoded colors — Setup, Summary, the 4 discipline hubs' page-specific
markup (tables, custom-styled divs outside the shared components above), HR's 8 sub-pages,
Library, Team, Organizations, Preferences, Dashboard, Progress/EVM, Activity Log — still need
their own `dark:` variant sweep. The shared components above cover a meaningful fraction of what
renders on each page (every button, badge, modal, and standard form field), but not page-specific
custom JSX. Continuing phase by phase, each pushed separately as agreed.

### Verified
`tsc -b`, `npm run build`, `oxlint` clean (48 warnings, same as before this phase — zero new).
Rendered a static preview harness reproducing the exact CSS variables and Tailwind classes now in
use (card header/body, form fields, buttons, badges) to check the color pairings hold up, rather
than trusting class names alone.

---



### Audit findings (before any code changed)
Traced every file touching `displayMode` and found it was a complete no-op: the Settings picker
saved your choice correctly, but nothing in the app ever read it back to change anything.
`SummaryTab.tsx` destructured it and never used it again; `PreferencesTab.tsx` destructured both
`displayMode` and `setDisplayMode` and used neither (a dead, unrendered duplicate of the one real
control in `GlobalSettings.tsx`). Separately, a fully-working PDF invoice generator already
existed (`invoiceGenerator.ts`) but had zero connection to this toggle — there was no
`generateQuotation()` or any Quotation concept anywhere in the code, only the button label.

### Added — now genuinely wired up
- **Summary vs Detailed** (`SummaryTab.tsx`): Summary now shows only the hero KPI cards, with a
  note pointing to Settings to switch; Detailed (and Quotation/Invoice, since those are about PDF
  output rather than on-screen display) show the full waterfall/donut/cost-breakdown/benchmark
  view exactly as before.
- **Quotation as a real document type** (`invoiceGenerator.ts`): `generateInvoice()` now takes a
  `mode: 'invoice' | 'quotation'` parameter. Quotation mode hides the Overhead/Profit/Contingency
  breakdown rows (client shouldn't see margin structure) via a new `stripMarkupRows()` helper
  applied to all 9 totals-box calls in the file — every line item, subtotal, and the final total
  itself are otherwise identical to a full Invoice. Title changes to "…QUOTATION" and the
  reference number prefix changes to `QUO-` instead of `INV-`.
- `InvoiceButton.tsx` (used on every discipline hub's Cost Breakdown page) and `SummaryTab.tsx`'s
  Export PDF button both now read the Display Mode setting and automatically generate a Quotation
  instead of an Invoice when that's selected — button labels update too ("Painting Quotation" vs
  "Painting Invoice", "Export Quotation PDF" vs "Export PDF").
- Removed the dead, unrendered `displayMode`/`setDisplayMode` destructure in `PreferencesTab.tsx`
  rather than adding a second, redundant control — Display Mode's one home stays
  Settings → Display & Units.

### Verified
`tsc -b`, `npm run build`, `oxlint` clean (48 warnings, down from 52 at the start of this session —
three more dead-code removals along the way, zero new warnings). Directly exercised
`stripMarkupRows()` in Node against a representative totals array: confirmed invoice mode passes
every row through unchanged, quotation mode drops exactly the 3 markup rows and nothing else,
final total untouched in both.

---



### Added
- **`CurrencySelect.tsx`** (new, shared) — compact dropdown field showing the selected currency
  (symbol + code + name); clicking opens a panel with a search box (filters by code or name,
  case-insensitive) and a scrollable list of all 19 supported currencies, auto-focuses the search
  input on open, closes on selection or click-outside.
- Replaces two previous currency pickers: the plain `<select>` on the Project Setup panel, and the
  2-column grid of 19 buttons in Settings → Display & Units (the latter was the specific one shown
  in the design brief's mockup — a compact field now, not a large always-expanded grid).

### Fixed (found while touching this code, unrelated to the dropdown itself)
- Removed two now-provably-dead pieces of code while in these files: an unused `Currency` type
  import in `GlobalSettings.tsx`, and an unused `units` destructure in `ProjectSetupPanel.tsx`
  (pre-existing, not introduced by this change — confirmed via diff against the last pushed
  commit before removing it).

### Verified
`tsc -b`, `npm run build`, `oxlint` all clean — warning count actually dropped (52 → 51) from
removing the two dead-code items above, no new warnings introduced. Directly exercised the
search-filter logic in Node (partial code match, partial name match, case-insensitivity, and the
empty-result case) rather than assuming it from reading the code.

---



Replicates the Painting hub pattern (confirmed good) to Insulation, Scaffolding, and Additional
Scopes — each adapted to its own actual internal structure rather than forced into an identical
step count, since the four disciplines aren't built the same way underneath.

### Added
- **`InsulationHub.tsx`** — 5 steps: Setup → Insulation Spec → Add Team → Final Cost Baseline →
  Cost Breakdown. Same shape as Painting; Insulation's spec library is compact enough to embed
  directly rather than needing its own separate file like `PaintingSystemsStep`.
- **`ScaffoldHub.tsx`** — 4 steps: Setup → Procurement & Labour → Final Cost Baseline → Cost
  Breakdown. Scaffolding has no Setup/Scope/Team split at all — it's built around a single
  "Scenario" concept (system type, geometry, site conditions, procurement mode, material catalog,
  Bill of Quantities) — so the steps are adapted to match: Setup covers the scenario switcher +
  Scenario/Geometry/Site Conditions cards, Procurement & Labour covers crew/rates/catalog, "Final
  Cost Baseline" is the Bill of Quantities table, and Cost Breakdown covers charts + scenario
  comparison + compliance notes + optimization suggestions + formula transparency.
- **`AdditionalHub.tsx`** — 2 steps: Scopes & Items → Cost Breakdown. Additional Scopes has no
  separate Setup/System/Team concept either — a "scope" here doubles as both its own definition
  and its line items in one editor, so there's genuinely nothing to split into more steps without
  manufacturing an empty one. Kept it honest to what's actually there rather than padding to match
  Painting's step count for consistency's sake.
- `InsulationTab.tsx`, `ScaffoldTab.tsx`, `AdditionalTab.tsx` each gained the same `visibleSection`
  prop pattern as `PaintingTab.tsx` (default `'all'`, so nothing changes wherever this prop isn't
  passed) — zero duplication of calculations in any of the three; every hub step renders a slice
  of the exact same state/hooks the original single-page tab already had.
- `App.tsx` now routes `painting` / `insulation` / `scaffolding` / `additional` to their Hub
  components instead of the bare Tab components.

### Verified
`tsc -b`, `npm run build`, and `oxlint` all clean (52 pre-existing warnings, 0 errors — same count
as before this change). Additionally grepped the built bundle for each hub's step labels ("Final
Cost Baseline", "Insulation Spec", "Procurement & Labour", "Scopes & Items", etc.) to confirm every
new component actually made it into the compiled output, not just that the source typechecks.

---



First pass on the "Create THIS theme" design brief (16-page PDF). Two things fully done in this
round; the rest of that brief tracked below as explicit next steps, not silently skipped.

### Done: New logo
- Extracted the shield mark + "Scopgard" wordmark directly from the PDF's embedded images (not
  redrawn/approximated), isolated the shield's navy backdrop into true transparency via chroma-key,
  and regenerated the full icon set (favicons, PWA icons incl. maskable, Apple touch icon, in-app
  header/login logo) at the same file paths as before — no code changes needed to pick these up.
- Fixed 3 spots that wrapped the new logo in a white box: `Header.tsx`, `LoginScreen.tsx`,
  `WelcomeModal.tsx`. The new shield's outline is itself white and reads correctly directly on the
  navy backgrounds it's placed on — boxed in white, that outline disappeared. Caught by rendering
  each context and looking, not assumed from the file swap alone.

### Done: Painting workflow restructure (reference implementation for the other 3 disciplines)
- **Sidebar reverted to separate top-level items** — Painting / Insulation / Scaffolding /
  Additional Scopes, replacing the grouped "Scope Definition" / "Scaffolding & Additional" steps
  from the previous round. Painting Systems is no longer its own sidebar entry.
- **`PaintingHub.tsx`** (new) — Painting is now a real page (not a popup) with its own 5-step
  internal sub-navigation: **Setup → Painting System → Add Team → Final Cost Baseline → Cost
  Breakdown**, Previous/Next between each, matching the flowchart's "Separate Page" structure.
  "Add Team" and "Manpower/Equipment/Consumables" are one combined step, not three separate ones —
  in this app's actual data model a Team already bundles all three (adding a team adds its
  manpower + equipment + consumables together), so splitting them into hard-separated tabs would
  fight how the data is actually structured rather than just reorganize its presentation.
- `PaintingTab.tsx` gained a `visibleSection` prop (`'all' | 'setup' | 'scope' | 'resources' |
  'final'`, default `'all'` so the original full-page layout is unchanged wherever nothing passes
  this prop) — each hub step reuses the exact same state, hooks, and calculations as the original
  single-page Painting tab, just rendering one section at a time. Zero duplication of calculation
  logic. "Painting Items" renamed to "Final Cost Baseline" in the new hub only — the legacy 'all'
  view keeps the old label.
- **`GettingStartedWizard.tsx` reduced from 4 pages to 2** (Project Setup → Assign Team). Define
  Scope and Manpower & Resources used to live here, but now that each discipline owns those
  internally (Painting first), keeping them in both places would mean two different places to do
  the same thing. **This is an inference, not an explicit instruction** — flagged here and in the
  file's own comment so it's easy to reverse if that's not what was wanted.
- **Step progress bar** (`WorkflowChrome.tsx`) shrunk to a `max-w-md` block (roughly half its
  previous full-width footprint) and gained a **Hide progress / Show progress** toggle
  (`progressBarVisible` in the store, persisted per-user) — collapses to a thin one-line strip
  when hidden rather than disappearing entirely, so you always still know which step you're on.

### Explicitly not done yet (tracked, not silently skipped)
The full PDF brief covers considerably more than this round — by design, agreed to build the
Painting pattern first, confirm it's right, then replicate to the other 3 disciplines rather than
build all 4 blind:
- Insulation / Scaffolding / Additional Scopes getting the same hub treatment as Painting.
- New card recipe (`bg-navy-900 border-navy-700 rounded-3xl ... hover:border-teal-500/50`) and
  dark-themed redesign of the Setup form / entry fields.
- Activating the existing Metric/Imperial toggle so it actually converts labels and values
  (currently a preference that's stored but not read anywhere in calculations/display).
- Searchable currency dropdown.
- Full marketing-style pre-login landing page (nav, pricing, feature grid, "Start 14-Day Free
  Trial") replacing the current sign-in screen.
- Auditing what the existing Summary/Detailed/Quotation/Invoice "Display Mode" toggle currently
  does vs. what's still a no-op.
- New "Subcontractors" resource type — named in the Insulation/General Resources flowcharts but
  doesn't exist anywhere in the current data model (no type, no store fields) — this is a genuinely
  new feature, not a reorganization, whenever those disciplines' turn comes up.

---



Restructures the front of the guided workflow into a popup wizard, per explicit direction. Also
corrects a prior misread of an earlier request, and fixes a real duplicate-totals confusion.

### Added
- **Getting Started wizard** (`GettingStartedWizard.tsx`) — a popup dialog with 4 pages: Setup →
  Define Scope (Painting/Insulation sub-tabs) → Assign Team → Manpower & Resources, each with
  Back/Next. Reuses the existing `SetupStep`/`PaintingTab`/`InsulationTab`/`TeamTab`/`ResourcesTab`
  components unchanged, just embedded in a modal instead of routed as separate pages. Finishing
  navigates straight to Analysis & Summary ("load page for combining them... which showed data
  chart and all").
- Sidebar's "Estimation Workflow" is now 5 steps: **Getting Started** (opens the wizard) →
  Painting Systems → Scaffolding/Additional → Analysis & Summary → Reports & Export — the latter
  four unchanged from before, per explicit instruction to keep them as separate full-page steps.
- `WorkflowStep` gained a `kind: 'page' | 'wizard'` discriminator and an optional `progressTabs`
  field (for steps like the wizard that track completion via TabIds that aren't themselves
  routable pages) — `config/workflow.ts`.
- Store: `gettingStartedOpen`/`gettingStartedStep` + open/close/set actions. Not persisted —
  always closed on reload, consistent with other transient UI state.
- Default landing page changed from `'painting'` to `'summary'` (new project, sample project,
  blank project, and opening a project from the library) — `'painting'` was never meant to be a
  bare landing page once it stopped being an independently-routed workflow step.
- "Get Started" on the Welcome modal now opens this wizard directly, instead of just dismissing
  the modal with nowhere in particular to go next.

### Fixed (self-correction)
- A previous change hid the "Section Total" KPI card on Painting/Insulation on a misread of an
  earlier request. **Reverted** — that KPI card is back exactly as it was.
- What was actually meant: the **"Scope Summary"** table nested inside `DetailedFinalCostCard`
  (used on Painting/Insulation/Resources/Additional) shows each scope's *pre-markup* subtotal,
  while the same card's "Detailed Final Cost" table just above it shows the *post-markup* TOTAL
  DUE — two legitimately different numbers sitting close together, reading as an inconsistency.
  Added a `showScopeSummary` prop (default `true`, unchanged elsewhere) and set it `false`
  specifically on **Painting** and **Insulation** (the two pages named). Scaffolding was also
  named but doesn't currently render this component at all — nothing to change there.
- Checked whether `SummaryTab.tsx`'s Grand Total needed to be repointed at "Detailed Final Cost"
  as requested — it already calls the same `calcSectionTotal()` function `DetailedFinalCostCard`
  uses (via `calcGrandTotal()`), just applied once across the combined project subtotal rather
  than per-section. Mathematically equivalent for percentage-based overhead/profit/contingency/
  VAT, so no source-of-truth change was actually needed — confirmed by reading the calculation
  code, not assumed.

---



Addresses feedback that the interface felt visually flat/confusing — section headers (the title
bar above every data table: Painting Items, Painting System Library, Employee Directory, Resources,
etc.) now use a solid navy-900 background matching the sidebar, instead of plain white, giving
much clearer visual separation between sections.

### Changed
- `SectionCard` (`FormField.tsx`) — the single shared component behind these headers across the
  whole app (9 files use it) — header background changed to `bg-navy-900`, title text to white,
  subtitle/icon/chevron to a light navy tone for readability against the dark background.
- Fixed 4 contrast issues this surfaced: a few `action` buttons inside these headers used the
  `ghost` variant (dark gray text, meant for light backgrounds) or `text-gray-300` icon buttons,
  both of which would have been hard to read against the new dark header. Switched those specific
  instances to `secondary` (white background, works on any color behind it) or a light navy tone
  — `SummaryTab.tsx`, `PaintingTab.tsx`, `LibraryTab.tsx`, `AdditionalTab.tsx`. Other `ghost`
  buttons elsewhere in the app (modal footers, list rows) sit on white backgrounds already and
  were left untouched — that's correct there, only the header-specific ones needed changing.

### Verified
Rendered the exact header markup/colors standalone in a headless browser to visually confirm
contrast before shipping, rather than assuming from the class names alone.

---



Closes the gap where creating an org invite had no way to actually hand it to someone unless you'd
separately deployed the `invite-org-member` edge function.

### Added
- `orgService.ts`: `inviteToOrg()` now returns the created invite's token + a ready-to-share link
  (`inviteAcceptanceLink()`, built from `window.location.origin` so it's correct on any
  deployment — production, preview, or localhost — without hardcoding a domain). `listOrgInvites()`
  now also selects `token` (safe: RLS already restricts reading `org_invites` rows to that org's
  own admins/super_admins — the only people who should be able to see and share the link anyway).
- `OrganizationsPanel.tsx`: right after creating an invite, shows the link in a copyable field
  immediately; every pending invite in the list also gets its own copy-link button. Works with
  zero additional setup — no edge function deployment required for this path.

---



Fixed a serious bug where the app could freeze the entire browser (reported by a user as
"hangs the entire computer") on the login screen, before any sign-in attempt.

### Root cause
`bootstrapPersistence()` ran unconditionally on every app mount — including on the login
screen, before any session exists — and it called `hydrateHRFromCloud()`, which fires 6
parallel Supabase queries (employees, teams, leave requests, certifications, sign-offs,
designations). Every one of those queries was **guaranteed to fail**: RLS requires
`auth.uid()` to resolve to a real, authenticated, org-scoped user, and there is no session yet
on the login screen. `refreshLibrary()`'s cloud branch had the same issue for the projects
table. Net effect: **every single visit to the login screen fired a burst of 6+ simultaneous
cross-origin requests that were certain to fail**, before the person had done anything at all.

### How this was actually found (not guessed)
This one took real reproduction, not just code review, because it didn't show up in a quick
read-through and only manifested intermittently:
1. Installed a headless Chromium in the sandbox (found and reused an existing Puppeteer-cached
   binary, since the sandbox's own network policy blocks Playwright's normal browser download).
2. Served the actual production build (`vite preview`) and loaded it with Playwright, with the
   real `qkhjrmluokvrpryniqbl` Supabase credentials baked in exactly as they are in production.
3. First passive-load attempt: the test script itself had to be force-killed after 50 seconds —
   `page.evaluate()` never returned, which only happens when the page's JS main thread is
   genuinely, synchronously blocked (this rules out a slow network call, which is async and
   doesn't block the main thread on its own).
4. Added temporary `console.log` checkpoints through `bootstrapPersistence()`'s call chain,
   rebuilt, and reran — this pinpointed execution stalling inside `refreshLibrary()` /
   `hydrateHRFromCloud()`, specifically around repeated, near-simultaneous requests to the
   `projects` table failing with a CORS/preflight error.
5. Confirmed the failure was present **before any login**, by checking the exact sequence of
   `[DEBUG]` log lines against network activity timestamps.

### Fix
- `hydrateHRFromCloud()` and the cloud branch of `refreshLibrary()` now both check
  `get().currentUser` and no-op until a real session exists.
- `loginCloud()` (already the single place a Supabase session becomes "logged in" client-side)
  now explicitly triggers both `hydrateHRFromCloud()` and `refreshLibrary()` right after setting
  `currentUser`, so cloud data still loads immediately on successful sign-in — this was already
  true for HR data and is now also true for the project library, which previously only picked up
  cloud projects on the *next* full page load.

### Verified
- Re-ran the same headless-browser reproduction: **zero** Supabase requests fire before login
  (confirmed via network listener over a 15s passive observation), and the DOM stays stable
  (52 nodes, no growth) — page never becomes unresponsive.
- Simulated an actual sign-in attempt (invalid credentials, so the request genuinely fails) and
  confirmed the page stays fully responsive throughout and afterward — no hang, graceful error
  handling.
- Repeated the passive-load test multiple times to rule out a lucky one-off — consistent pass
  every time, unlike the pre-fix version, which intermittently hung in the exact same sandboxed
  test setup depending on request timing.

### Note on the CORS error itself
The specific CORS-preflight failure seen during reproduction is very likely an artifact of *this
sandbox's own restricted network egress* (its network policy doesn't allow the coding sandbox to
reach `supabase.co` at all), not necessarily identical to whatever was failing in the user's real
browser session. That distinction doesn't matter for the fix: regardless of *why* an
unauthenticated cloud pull fails — CORS, RLS, an expired token, a network blip — it should never
have been attempted before login in the first place. Removing the trigger removes the entire
class of failure, not just the one variant that happened to reproduce here.

---


Re-pointed the app at a new Supabase project and documented the actual production frontend host.
No application code changed — this is configuration + docs only.

### Changed
- `.env.local` → new project: `qkhjrmluokvrpryniqbl` (was `mnzamkodzptdshufemsx`), using the new
  `sb_publishable_...`-format key (consistent with the previous project's convention).
- Added `supabase/config.toml` (new file — didn't exist before), pre-linked to
  `qkhjrmluokvrpryniqbl`, so `supabase link` / `supabase db push` work without a separate
  `supabase init`.
- `README_CLOUD.md`: added a "live configuration" callout at the top (project ref, Site URL,
  where the env vars need to be set in both Supabase and Vercel); added the previously-missing
  **Authentication → URL Configuration** (Site URL / Redirect URLs) step to the setup walkthrough
  — needed for magic-link/OAuth redirects to resolve correctly against a real deployed domain
  rather than `localhost`, and easy to miss since sign-in fails silently (wrong redirect) rather
  than erroring when it's not set; added a **Deploying to Vercel** section (`https://scopgard1.vercel.app`
  is this project's actual host — the Cloudflare Pages section added earlier is still accurate but
  wasn't what's actually in use).
- `src/legal/supabase-dpa-checklist.md`: updated the project ref in the (forward-looking, "go do
  this now") DPA acceptance action item. Flagged — not guessed — that the checklist's `eu-west-1`/
  AWS Ireland region claim was tied to the *old* project and needs re-verifying against the new
  one's actual dashboard setting before relying on it for the NDPA cross-border-transfer reasoning
  in the same document.

### Deliberately not changed
- `docs/backlog-7-*.md` and `docs/backlog-8-*.md` reference the old project ref
  (`mnzamkodzptdshufemsx`) in descriptions of verification that was actually performed against
  that project at the time. Rewriting those to point at the new ref would make them factually
  wrong about what was tested when — they're historical session logs, not live config.
- `.env.example` stays generic (`YOUR-PROJECT-REF`, `YOUR-ANON-PUBLIC-KEY`) — it's the template
  for anyone else standing up their own Supabase project from this codebase, not this specific
  deployment's values.
- No code changed: auth redirects already use `window.location.origin` dynamically
  (`src/lib/supabase/authService.ts`), not a hardcoded URL, so no source changes were needed there
  — only the Supabase dashboard's own Redirect URL allow-list, which is documented, not code.

### Still needs doing (dashboard-side, can't be done from this codebase)
- In the Supabase dashboard for `qkhjrmluokvrpryniqbl`: enable the Email/Google/Magic Link auth
  providers, set Site URL + Redirect URLs, then run `supabase/schema.sql` followed by every file
  in `supabase/migrations/` **in order** (including `20260710000000_organizations_multi_tenant_rbac.sql`
  — read that migration's own header before running it on a database with real data).
- In Vercel: set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` for both Production and Preview
  environments (they don't share automatically), then redeploy — env var changes don't apply
  retroactively to an already-built deployment.

---


Two-phase delivery, verified end-to-end (not just written and shipped): Phase 1 rebuilds the
navigation as a guided, sequential workflow; Phase 2 adds real multi-tenant organizations with
org-level RBAC on top of the existing Supabase/RLS backend.

## Phase 1 — Guided Sequential Workflow

### Added
- **Left sidebar navigation** (`src/components/layout/Sidebar.tsx`) replaces the old top-tab
  strip. Persistent + collapsible on desktop, slide-over drawer on mobile (hamburger button in
  the header). Two sections: an ordered **Estimation Workflow** (Setup → Painting → Insulation →
  Resources → Scaffolding → Additional → Summary → Reports, with a live completion count and
  progress bar) and a non-linear **Workspace** section (Dashboard, Progress, Team, Organizations,
  HR, Activity Log, Preferences) for things you might check at any point, not as part of one
  pipeline.
- **`WorkflowChrome`** (`src/components/layout/WorkflowChrome.tsx`) wraps every step: a top
  progress bar, a "Back to X" link, and Previous / Save & Continue / Finish controls at the
  bottom. Workspace (non-linear) pages get a lighter header with a "back to workflow" jump link
  back to wherever the guided flow left off.
- **New "Project Setup" step** (`src/components/tabs/SetupStep.tsx`) — the existing
  `ProjectSetupPanel` (previously collapsed inside every tab) is now also its own dedicated first
  step, expanded by default.
- **HR sub-navigation reordered** to Employee Directory → Teams → Leave → Certifications → Org
  Chart → Designations (Compliance + Sign-offs moved to the end, since they're cross-cutting
  rather than part of onboarding), with the same Previous/Next pattern as the main workflow.
- `src/config/workflow.ts` is the single source of truth for step order, labels, icons, and
  permission gating — sidebar, progress bar, and Previous/Next all read from it.

### Fixed
- `handle_new_user()` in `supabase/schema.sql` declared `employees%rowtype` before the
  `employees` table exists later in the same file — `%ROWTYPE` is resolved at `CREATE FUNCTION`
  time, so a fresh top-to-bottom run of `schema.sql` would fail here. Changed to `record`, which
  defers resolution to call time. Found while locally verifying the Phase 2 migration against a
  real Postgres instance (see below) — unrelated to organizations, but blocking either way.

### Notes
- `existing components were kept and wrapped, not rewritten` — all calculation logic, EVM/
  baseline handling, and the HR module's internals are untouched; this phase only changes how you
  navigate between them.
- Mapping the prompt's illustrative 7-step example onto the actual existing tabs required a few
  judgment calls (e.g. Painting Systems stayed inside the Painting step as a modal rather than
  becoming its own page, since `PaintingSystemBuilder` is tightly coupled to `PaintingTab`'s
  state; "Reports & Export" maps to the existing Library tab, which already holds
  save/export/invoice/snapshot functionality — there's no separate PDF/Excel tab to relocate).

## Phase 2 — Multi-tenant Organizations + Org-level RBAC

### Added
- **New migration**: `supabase/migrations/20260710000000_organizations_multi_tenant_rbac.sql` —
  `organizations`, `org_members` (role: `super_admin` / `admin` / `member`), `org_invites`, an
  `org_id` column on `projects`, `employees`, `teams`, `leave_requests`, `certifications`,
  `sign_offs`, `notifications`, `usage_events`, and `designations`, plus rewritten RLS policies on
  all of those tables (and `audit_logs`) so access is bounded by org membership, not just the
  existing 13-role app-level system. Full design rationale and a "read before running on a live
  database" section are in the migration's own header comment — **read that before applying to
  production.**
- **`create_organization(name)`** and **`accept_org_invite(token)`** RPCs — back the "create a
  team" and "join via invite link" flows.
- **`is_platform_super_admin`** column on `profiles` — a deliberately separate, more powerful tier
  than an org's own `super_admin`, for true cross-tenant (platform-operator) access. Every profile
  that currently has the legacy global `role = 'admin'` is granted this automatically by the
  migration, so **nobody who could see everything before this migration loses access the moment
  it runs** — but you should review who actually needs it going forward (see the migration's
  "PLATFORM SUPER ADMIN BACKFILL" section).
- **Client**: `src/lib/supabase/orgService.ts` (list/create orgs, list members/invites, invite,
  change role, remove member, accept invite) and `src/components/settings/OrganizationsPanel.tsx`
  — a real, working "Organizations" page in the sidebar's Workspace section: create an org, see
  who's in it, invite by email + role, change roles, revoke invites.
- **Edge function**: `supabase/functions/invite-org-member/index.ts`, mirroring the existing
  `invite-employee` function's structure and security model (server-side admin check via the
  caller's own JWT, existing-account short-circuit, Supabase Auth invite email otherwise).
- **Invite acceptance flow**: signing in with `?invite=<token>` in the URL now automatically calls
  `accept_org_invite` and shows a status banner (`App.tsx`), then strips the param.

### Fixed (found while verifying the migration, not part of the original ask)
- **Infinite RLS recursion between `projects` and `project_members`** — both tables' policies had
  a raw cross-table `EXISTS()` lookup pointing at each other (`projects` checking
  `project_members`, and `project_members_manage_owner_or_admin` checking `projects.owner_id`).
  Under RLS, querying a protected table re-triggers *that table's own* policies — which here
  looped back to the first table — causing `ERROR: infinite recursion detected in policy` for any
  real (non-superuser) session. This is pre-existing and has nothing to do with organizations; it
  just happens to sit directly in the policies this migration needed to extend, and would have
  made **every** `projects`/`project_members` query fail for a normal logged-in user, in any
  environment, with or without this migration. Fixed with `SECURITY DEFINER` helper functions
  (`is_project_owner`, `is_project_member_direct`) that break the cycle, matching the pattern
  already used elsewhere in this codebase (`is_project_member()` in
  `20260709000000_audit_log.sql`).

### How this was verified
Rather than shipping SQL that had only been read, not run: installed Postgres 16 locally, built a
minimal `auth.uid()`/`auth.users` shim, and applied `schema.sql` + every existing migration + this
new one in order against a clean database. Then, as non-superuser sessions impersonating two
separate org owners (`SET ROLE authenticated` + `set_config('scopgard.test_uid', ...)`), confirmed:
each org owner sees only their own org's projects/employees; a platform super admin sees both;
`create_organization` and `accept_org_invite` work end-to-end (created two orgs, invited and
accepted a real invite, confirmed the invited user's project visibility); and that org-tier
`admin`/`super_admin` correctly grants broader access than the underlying app-level `role` alone
would. `pg_cron` and Supabase's own `auth`/role setup were stubbed for local testing only — those
lines are unmodified in the actual `schema.sql`/migration files.

### Known follow-ups (not done in this pass — flagged, not silently skipped)
- The rest of the client (project loading, HR data fetches, etc.) doesn't filter by `org_id` yet
  — the DB now enforces the boundary via RLS regardless, but there's no "org switcher" changing
  *which* org's data a multi-org user is currently working in; they'll see the union of
  everything RLS allows. Wiring an active-org selector through the data-loading layer is the
  natural next step.
- `invite-org-member` needs to be deployed (`supabase functions deploy invite-org-member`) for
  invite emails to actually send; `OrganizationsPanel` creates a valid, acceptable invite row
  either way, but without the function you'd share the acceptance link manually.
- Run the migration on staging first and deliberately review the platform-super-admin backfill
  list before production — see the migration file's own header.

---


Follow-on to v9.4.0 (Phase 0: Foundation). This pass addressed the real findings from a full,
correctly-scoped lint audit — see prior correspondence for the corrected numbers (75 warnings,
0 errors on `src/` — the "38k warnings" figure from the previous session was an artifact of
`npm run lint` scanning `node_modules` with no ignore pattern configured; not a real code-quality
signal).

## Fixed

### 1. `react-hooks/exhaustive-deps` — real bug, not just lint noise
`src/components/shared/PaintingSystemBuilder.tsx` — the modal's form-reset `useEffect` was missing
`initialSystem` from its dependency array. Fixed by adding it (safe — it's backed by stable
`useState` in the parent, `PaintingTab.tsx`'s `copySystem`, so this doesn't change render
frequency, it closes a real gap).

**Deliberately did NOT add** `existingSystem`'s fields, despite the linter asking for them.
`existingSystem` is re-derived from the store via `.find()` on every render — adding it would make
this effect re-fire (and silently overwrite the user's in-progress edits) any time an unrelated
part of the project changes while the modal is open. That would have been a worse bug than the one
being fixed. Suppressed with a targeted `eslint-disable-next-line` and a comment explaining why,
so the next person doesn't "fix" this into a real bug.

### 2. `oxc(erasing-op)` — cosmetic
`src/utils/evmEngine.ts` line 162 — `pv: bac * 0` simplified to `pv: 0`. Confirmed this sits in the
EVM engine's zero-state fallback branch (no logs yet) — functionally identical before and after,
just removes a "wait, is this a bug?" moment for the next reader.

### 3. `eslint(no-unused-vars)` — mechanical portion only
Ran `oxlint --fix-suggestions` (multiple passes, since each pass surfaced a few more once earlier
ones were cleared) — reduced from 66 to 35 unused-var warnings. **Verified this only removed dead
imports and import-destructure entries, never any computed logic** (checked the diff on every
touched file before accepting; `useMemo` blocks and their variables were untouched by the tool).
`tsc -b` and `npm run build` both verified clean after.

## Deliberately NOT auto-fixed — needs a human look

35 unused-var warnings remain, spread across 14 files. Most are genuinely inert leftovers, but two
clusters look like signals of incomplete/disconnected features rather than dead code, and I didn't
want to delete them without you seeing them first:

- **`ResourcesTab.tsx`: `can`** — a permission-check helper is destructured from the store and
  never called. Worth checking whether part of this tab should be role-gated and the gate was
  dropped, rather than assuming this is just unused.
- **Theme/unit/display-mode cluster** — `theme`, `isDark` (`PreferencesTab.tsx`, `WelcomeModal.tsx`),
  `unitSystem`/`setUnitSystem` (`PreferencesTab.tsx`, `GlobalSettings.tsx`), `displayMode`/
  `setDisplayMode` (`PreferencesTab.tsx`, `SummaryTab.tsx`) are all unused across multiple files.
  Both state and setter being unused, in more than one file, usually means a settings feature
  (theme toggle, metric/imperial switching) exists in the store but its UI controls were never
  wired up or got disconnected later. Worth a deliberate decision: finish wiring it, or remove it
  outright — not a silent auto-delete.

Full remaining list, by file:

```
DisciplineResourcesPanel.tsx   totalLabour, totalEquip, teamBarData, roleData, memberTeamId, memberView, equipView, resView
PreferencesTab.tsx             theme, isDark, unitSystem, setUnitSystem, displayMode, setDisplayMode
SummaryTab.tsx                 fmtArea, units, displayMode, markupBar
PaintingSystemBuilder.tsx      addLayer, updateLayer, deleteLayer   (dead — component manages layers locally, submits atomically on save)
GlobalSettings.tsx             unitSystem, setUnitSystem
FormField.tsx                  decimals, trend
Header.tsx                     saveProjectToLibrary, fmt
ProjectSetupPanel.tsx          CURRENCIES, units
calculations.ts                fil
invoiceGenerator.ts            symbol
AdditionalTab.tsx              i
ResourcesTab.tsx               can
WelcomeModal.tsx               theme
ExcelImportModal.tsx           type
```

## Not touched this pass

`react(only-export-components)` — 7 occurrences, dev-experience only (Vite Fast Refresh), zero
production impact. Left as-is; low priority.

## Verified before delivery

- `npx tsc -b` — clean
- `npm run build` — clean production build
- `npx oxlint src/` — 42 warnings remaining (down from 75), 0 errors, all reviewed and categorized above
