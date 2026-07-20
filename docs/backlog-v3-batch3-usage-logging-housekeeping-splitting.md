# Backlog v3 — Batch 3 of 3 (final): usage logging + housekeeping + code splitting

Verified with `tsc -b` (clean), `npm run build` (clean), `oxlint` full-repo
(39 warnings / 0 errors — identical baseline to before this batch; no new
warnings introduced).

## Item 5 — usage-event logging for project save & collaborator actions

**Before:** every HR mutation called `logEvent(...)`; project save and
collaborator add/remove didn't, so `usage_events` had a blind spot on the
module that arguably matters most for an audit trail.

**After:**
- `saveProjectToLibrary()` now calls `get().logEvent('project_saved', ...)`
  on a successful save.
- `ProjectMembersModal.tsx` now calls `logEvent('project_member_added', ...)`
  and `logEvent('project_member_removed', ...)`.
- **Bug found and fixed while wiring this up:** the store's `logEvent`
  always logged against `project.meta.id` — the *currently open* project in
  the editor. But "Manage Access" on the Project Dashboard opens
  `ProjectMembersModal` directly from the project card, without loading
  that project into the editor first — so a collaborator added/removed for
  Project B while Project A happens to be open in the editor would have
  logged against Project A's id. Fixed by extending `logEvent` to accept an
  optional `projectIdOverride` third argument; `ProjectMembersModal.tsx`
  passes its own `projectId` prop explicitly rather than relying on
  whatever's currently loaded in the store.

**How to verify:** open Project A in the editor. From the Project
Dashboard, click "Manage Access" on Project B's card (different project)
and add a collaborator. Check `usage_events` — the row's `project_id` must
be Project B's id, not Project A's.

## Item 6 — housekeeping: artifact folder + first code-splitting pass

**Deleted:** the empty `src/{store,components,...}` directory — a literal
folder name left over from an unexpanded shell brace-expansion, containing
no files. Confirmed empty before deleting.

**Code splitting (first pass):** the three call sites that trigger PDF
generation now dynamically `import()` the generator module instead of
importing it statically at the top of the file:
- `InvoiceButton.tsx` → `generateInvoice` (kept `InvoiceSection` as an
  `import type` since that's still needed for prop typing)
- `SummaryTab.tsx` → `generateInvoice` (full-project export button)
- `ComplianceDashboard.tsx` → `generateComplianceReport`

Both PDF generator modules pull in `jspdf` and (transitively, via
`invoiceGenerator.ts`) `html2canvas` — two of the heaviest dependencies in
the app, previously baked into the main bundle for every user regardless of
whether they ever export a PDF. Build output before → after:

| Chunk | Before | After |
|---|---|---|
| Main bundle | 1,804.88 kB | 1,389.94 kB |
| jspdf | *(in main bundle)* | 399.49 kB — separate, loaded on demand |
| html2canvas | *(in main bundle)* | 199.56 kB — separate, loaded on demand |
| invoiceGenerator | *(in main bundle)* | 11.71 kB — separate |
| complianceReportGenerator | *(in main bundle)* | 4.28 kB — separate |

**Honesty check:** this is explicitly a "first pass," not a full fix — the
main bundle is still ~1.39MB and Vite's >500kB chunk warning still fires.
Getting under 500kB would need a deeper pass (route-level splitting of the
HR/dashboard/estimation modules, lazy-loading the tab components
themselves, etc.) that wasn't in scope for this batch.

**How to verify:** `npm run build`, confirm `jspdf`/`html2canvas` appear as
separate chunk files rather than inside the main bundle; open the app,
confirm the network tab shows those chunks loading only when a PDF export
button is actually clicked, not on initial page load.

---

## Backlog v3 status after this batch

All 6 items from the "residual gaps" prompt are now done: PDF status
consistency, save conflict warning, role_id backfill, HR hydration loading
state, project usage-event logging, and this batch's housekeeping/code
splitting. Per the original backlog table, the next substantive item is
**#6 — Employee ↔ Auth-User Invite Flow** (small, self-contained, and the
last piece blocking "add someone in HR" from meaning "they can log in").
