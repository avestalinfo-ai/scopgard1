# Backlog v3 — Batch 1 of 3: PDF status fix + save conflict warning

Verified with `tsc -b` (clean), `npm run build` (clean), `oxlint` on every
touched file (0 warnings/errors — the one pre-existing `ProjectMeta` unused
import in `projectCloudService.ts` predates this batch and wasn't touched).

## Item 1 — complianceReportGenerator.ts no longer trusts stale stored status

**Before:** two call sites read `.status` directly off a `Certification` —
the per-employee compliance detail table (`r.heldCertification.status`) and
the all-certifications appendix (`c.status`). Both could disagree with the
on-screen dashboard/badges if `refresh_certification_statuses()` hadn't run
recently.

**After:** both now call `deriveCertificationStatus(expiryDate)` — the same
shared function `computeComplianceRows()` and `SkillsCertifications.tsx`
already use — so the PDF, the dashboard, and the badges all derive from the
same live expiry-date math. There is no remaining `.status` read anywhere in
the compliance module that doesn't go through this function.

**How to verify:** set a certification's `expiry_date` to yesterday without
running the refresh function (stored `status` stays `'valid'`). Export the
compliance PDF — it must show that certification as expired, matching the
Compliance Dashboard and the SkillsCertifications badge.

## Item 2 — Save conflict warning instead of silent last-write-wins

**Before:** `saveProjectToLibrary()` always pushed to Supabase with no check.
Two sessions editing the same project: the second save silently overwrote
the first with zero indication anything happened.

**After:**
- New store fields `projectSyncBaseline` (the cloud `updated_at` this
  session last loaded/saved from) and `projectSaveConflict` (set when a
  conflict is detected).
- `getCloudProjectUpdatedAt()` added to `projectCloudService.ts` — a
  lightweight `select updated_at` (not the full project blob) so the check
  is cheap on every save.
- `saveProjectToLibrary(force?)`: before pushing, if cloud mode is on and
  the cloud copy's `updated_at` is newer than this session's baseline, it
  sets `projectSaveConflict` and returns without saving — no silent
  overwrite. Passing `force=true` skips the check (used by "Save anyway").
- `loadProjectFromLibrary()` sets the baseline to the loaded project's
  `updatedAt`; `newProject()`/`loadSampleProject()`/`loadBlankProject()`
  clear it (fresh projects have no cloud copy yet, so no conflict is
  possible).
- New `ProjectSaveConflictModal.tsx`, mounted at the `App.tsx` root next to
  `WelcomeModal`, shows both timestamps and offers **Reload latest** or
  **Save anyway (overwrite)** — no silent path either direction.
- Fixed a real bug found while wiring this up: `LibraryTab.tsx`'s "Save to
  Library" button was `onClick={saveProjectToLibrary}`, which — now that
  the action takes an optional `force` param — would have passed the click's
  `MouseEvent` as `force` (truthy), silently disabling the conflict check on
  every click. Changed to `onClick={() => saveProjectToLibrary()}`.

**How to verify:** open the same project in two tabs/sessions (cloud mode
on). Save from tab A. In tab B, edit something and hit Save — expect the
conflict modal, not a silent overwrite. "Reload latest" pulls tab A's
version; "Save anyway" overwrites and updates the baseline so a third save
in the same tab doesn't re-trigger the same conflict.

## Next batch (3 & 4): role_id backfill migration, hrHydrating loading flag.
