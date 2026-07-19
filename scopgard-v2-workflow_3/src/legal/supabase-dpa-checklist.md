# Supabase Sub-Processor DPA — Acceptance Checklist

Not legal advice — this is a practical "go do these things" checklist, not
a legal opinion that Supabase's terms satisfy the NDPA. Have counsel
confirm that once the paperwork below is actually in hand.

**Why this matters:** the Privacy Policy (§7) now *states* that Supabase
is a sub-processor bound by "their own standard terms." That sentence is
only true, and only useful if the NDPC or a court ever asks, once there's
an actual agreement on file — not just a description of one.

---

## 1. Find and accept Supabase's DPA

- Supabase publishes a standard **Data Processing Addendum (DPA)** covering
  GDPR/general data-protection obligations. As of this checklist, it's
  reachable from: Supabase Dashboard → Organization → **Legal Documents**
  (or supabase.com/legal — check both, their docs site reorganizes
  occasionally).
- It's typically **self-serve**: you review it and accept it in-dashboard
  or by countersigning a PDF, no negotiation needed for a project at
  Scopgard's current scale.
- **Action:** Log into the `qkhjrmluokvrpryniqbl` project's organization
  settings, locate the DPA, accept/execute it, and save a signed copy
  outside Supabase too (their own dashboard access could change).

## 2. Confirm Supabase's own sub-processor list

> ⚠️ **Re-verify before relying on this section.** The `eu-west-1` /
> AWS Ireland region below was the old project's (`mnzamkodzptdshufemsx`)
> setting. The current project (`qkhjrmluokvrpryniqbl`) may be hosted in a
> different region — check Supabase Dashboard → Project Settings → General
> → Region, and update this section (and the transfer-mechanism reasoning
> in §3 below, which depends on it) to match before treating either as
> accurate.

- Supabase's DPA will disclose *their* sub-processors (e.g., AWS, since
  Supabase's Postgres instances run on AWS infrastructure region by
  region). For `eu-west-1`, that's **AWS Ireland**.
- **Action:** Get the current sub-processor list URL from the DPA itself
  and keep a copy. If this list changes materially, your own Privacy
  Policy's sub-processor disclosure (§7) may need a matching update and
  version bump — same pattern as the Terms/Privacy version bumps already
  built into the app.

## 3. Check Supabase's cross-border transfer mechanism

- Since your project is hosted in the EU (`eu-west-1`) and NDPA requires a
  lawful basis to move Nigerian personal data there, check whether
  Supabase's DPA includes **Standard Contractual Clauses (SCCs)** or
  equivalent — most DPAs of this kind do, modeled on GDPR Article 46
  mechanisms.
- **Action:** Confirm SCCs (or equivalent) are included or attached. This
  is the single most legally load-bearing item on this list — it's the
  actual mechanism, not just the disclosure, that makes the Privacy
  Policy §7 transfer statement defensible.

## 4. Do the same for Vercel

- Vercel also publishes a **Data Processing Addendum** (vercel.com/legal).
  Repeat steps 1–3 for Vercel: accept it, note their sub-processor list,
  confirm a transfer mechanism exists (Vercel is US-based, so this matters
  just as much as Supabase).

## 5. Security/compliance certifications — check, don't assume

- Supabase and Vercel both publish security/compliance pages (SOC 2 reports
  under NDA, typically). These aren't legally required for a beta at
  Scopgard's scale, but they're useful evidence of "reasonable security
  measures" if that's ever questioned — worth downloading/saving current
  copies now while access is easy, rather than trying to reconstruct the
  paper trail later.

## 6. File everything together

- Keep signed/accepted copies of both DPAs, their sub-processor lists, and
  any compliance reports in one place (a shared drive folder, not just
  "somewhere in a dashboard"). If the NDPC or a client ever asks "who
  processes this data and under what terms," you want a five-minute
  answer, not a scramble.

## 7. Revisit before scaling past beta

- This checklist covers *today's* setup (Supabase + Vercel only). If you
  add more infrastructure providers (analytics, email delivery, error
  tracking, etc.) later, each one needs the same treatment: DPA, transfer
  mechanism check, and an update to Privacy Policy §7's sub-processor list.
