# Backlog #11 — Privacy Policy Hardening + DPA Documents

Not legal advice throughout — I'm not a lawyer. Every document here is a
stronger draft, not a finished instrument. Have Nigerian counsel review
before any of this is relied on with real users' real data.

## Privacy Policy → v3.0

- Named actual sub-processors (Supabase — `eu-west-1`/Ireland; Vercel —
  US-based, global CDN), pulled the region from the live Supabase project
  rather than guessing.
- Added a cross-border transfer disclosure — NDPA restricts moving
  Nigerian personal data outside Nigeria without an adequate destination
  or lawful transfer mechanism; your data currently goes to the EU and US.
  Disclosed and consented-to in the policy, but the actual mechanism
  (SCCs or equivalent in Supabase's/Vercel's DPAs) needs verifying — see
  the new checklist below.
- Expanded the rights section to match NDPA's actual list (access,
  rectification, erasure, restriction, objection, withdraw consent,
  portability, complain to the NDPC) — the old version only had three.
- Added Data Breach Notification and Security Measures sections, both
  honestly worded as intentions/current-state rather than certified
  processes that don't exist yet.
- Version bumped 2.0 → 3.0; `CURRENT_PRIVACY_VERSION` bumped to match, so
  anyone who already accepted gets re-prompted.

## Terms and Conditions → v3.1

- Added a pointer in §4 (real data) to the new company-level DPA for
  testers entering their employer's real employee data, since nothing
  previously told anyone that option existed.
- Version bumped 3.0 → 3.1; `CURRENT_TERMS_VERSION` bumped to match.

## New: `src/legal/supabase-dpa-checklist.md`

A practical "go get this paperwork" checklist, not a legal opinion —
finding and accepting Supabase's actual DPA, confirming their
sub-processor list and cross-border transfer mechanism (SCCs), repeating
for Vercel, and filing everything together. The Privacy Policy currently
*describes* these agreements; this checklist is what makes that
description actually true.

## New: `src/legal/company-data-processing-agreement.md`

A DPA template between Avescor (processor) and a testing **company**
(controller) — separate from the individual Beta Terms, because a
company's real employee HR data now being entered under Terms §4 means
Avescor is processing that company's data, and that company never signed
anything. Deliberately written to sit *within* the existing beta liability
framework (Terms §9–10) rather than accidentally creating new liability
for a free product — Section 9 of the DPA explicitly ties back to that
framework, carving out only what NDPA doesn't allow to be excluded.

This is meant to be sent to and signed by a company representative outside
the app (email/DocuSign) — not gated in-app like the individual Terms/
Privacy acceptance. Not wired into any UI yet; a natural next step would
be a discoverable link to it somewhere in the app (Team tab or a
Preferences "Legal" section) for company admins who want it, if that's
useful.

## Not done, flagged only

- Actually accepting/signing Supabase's and Vercel's DPAs — that's on you,
  the checklist just tells you where and what to look for.
- CAC business name / trademark — you mentioned Scopgard is already
  reserved with CAC and trademark registration is in progress, so I
  dropped that from the earlier checklist rather than repeat it.
