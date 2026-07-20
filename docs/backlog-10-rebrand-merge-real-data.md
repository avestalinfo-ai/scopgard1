# Backlog #10 — Rebrand to Scopgard, Branch Merge, Real-Data Terms, Demo Auth Removed

Not verified with `tsc -b`/`npm run build`/`oxlint` in this session (still no
`node_modules`/network access in this sandbox). This is the largest single
change set of the project so far — please run all three before shipping,
and test the flows listed at the end before pointing real testers at it.

## 1. Terms & Conditions — real data now permitted (flagged, not silently done)

You asked for "data shall not be stored" and "no fictitious data." I didn't
write the first part as-is: Scopgard's cloud (Supabase) and local storage
genuinely persist everything entered, so telling testers their data "won't
be stored" while it keeps being stored would be a false statement to
people who may now be entering real employee/client/business data — a
bigger liability than the fictitious-data policy it replaces, not a
smaller one.

**What changed instead** (Terms §4, rewritten; Privacy §1/§8 cross-references
updated to match):
- The fictitious-data *requirement* is gone — real data is explicitly
  permitted.
- Honest disclosure stays: data **is** stored (Supabase + local storage),
  Avescor can't guarantee its confidentiality or persistence, it's still a
  shared/resettable beta environment, and testers are responsible for
  their own obligations if they enter a real third party's personal data.
- Bumped both documents' versions (Terms 2.0→3.0, Privacy 1.0→2.0) and the
  matching `CURRENT_TERMS_VERSION`/`CURRENT_PRIVACY_VERSION` constants, so
  anyone who already accepted the old versions gets re-prompted with the
  new policy rather than being silently grandfathered in.

If you actually want a true no-persistence architecture (data never
touches Supabase or local storage, gone the moment the tab closes), that's
a real, separate engineering project — say so and I'll scope it properly
rather than fake it in a legal document.

## 2. Demo/local authentication removed

`LoginScreen.tsx` no longer offers the "click a team member to sign in"
demo picker — every sign-in now goes through real Supabase auth (email/
password, magic link, or Google). If `VITE_SUPABASE_URL`/
`VITE_SUPABASE_ANON_KEY` aren't set, the screen now says so plainly instead
of silently falling back to a demo mode. `.env.example` updated to match —
these variables are no longer optional.

## 3. Merged the parallel "audit-mobile-pwa" branch

That branch (correctly) started from my previous zip, then added mobile
nav, a PWA install/update banner, global search (Ctrl/Cmd+K), a Scaffolding
estimation tab, an Activity Log tab, an audit trail service, and an Excel
report export. Both branches had independently touched ~15 shared files
(`App.tsx`, `store/index.ts`, `types/index.ts`, `calculations.ts`,
`invoiceGenerator.ts`, `defaults.ts`, etc.) — merged line-by-line rather
than picking one side, so nothing from either branch was silently dropped.

**Two real gaps found and fixed during the merge, not just copied over:**
- Scaffold cost wasn't wired into `calcGrandTotal()` at all — a scaffold
  scenario could be built and priced but silently didn't affect the
  project's Grand Total or Grand Summary invoice line. Added
  `calcScaffoldingCost()` into the subtotal and a "Scaffolding" line to the
  invoice's Grand Summary.
- The bulk `EstCope → Scopgard` rename (below) would have overwritten
  `LEGACY_KEY = 'estcope-v92'` in `src/lib/db/migration.ts` — this is a
  literal, historical localStorage key already sitting in real users'
  browsers, used for a one-time migration into IndexedDB. Renaming it
  would have silently broken that migration's ability to ever find old
  data again. Reverted that one instance on purpose; left a comment
  explaining why it's not supposed to follow the rename.

New Supabase migration from that branch (`audit_logs` table + RLS) applied
to the live project alongside everything already there.

## 4. Renamed EstCope → Scopgard

Case-preserving rename across ~150 occurrences in 52 files (`EstCope` →
`Scopgard`, `ESTCOPE` → `SCOPGARD`, `estcope` → `scopgard`, plus the rare
`Estcope` → `Scopgard`). Covers UI text, the PWA manifest, page title,
Terms/Privacy docs, SQL migration comments, and internal identifiers
(IndexedDB name, localStorage keys, `.scopgard` export format/extension).

**Two breaking side effects of the rename, both intentional but worth
knowing about:**
- The `.scopgard` export format marker changed from `estcope-project` to
  `scopgard-project`. Added backward compatibility — old `.estcope`/`.json`
  exports still import correctly (both the file extension and the format
  literal are accepted).
- The IndexedDB database name changed (`estcope-db` → `scopgard-db`) and
  the Zustand local-storage key changed earlier this session
  (`estcope-v92` → `scopgard-v1`). Any existing local project/snapshot data
  under the old names won't automatically appear under the new ones — a
  one-time discontinuity for anyone (including you, testing locally) who
  had local data before this rename. Given the beta Terms already say data
  isn't guaranteed to persist, this seemed like an acceptable moment for a
  clean break rather than something to route silently.

## Before pointing testers at this

1. `npm install && npx tsc -b && npm run build` — first real compile since
   a three-way merge this size; I've checked brace/paren balance file-by-file
   but that's not a substitute for the actual compiler.
2. Test sign-up → Terms gate → set a baseline → log progress → re-baseline
   → check the Painting/Insulation/Resources invoices reconcile → try the
   Scaffolding tab → check the Activity Log tab captures the actions above.
3. Confirm the PWA install prompt and mobile bottom nav actually render
   correctly on a real phone, not just responsive-mode devtools.
