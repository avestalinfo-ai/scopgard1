# Scopgard — Privacy Policy (Open Beta)

**Effective Date:** [Insert Date]
**Version:** 3.0 (Open Beta)
**Operated by:** Avescor Limited ("Avescor," "Company," "we," "us," or "our"), Port Harcourt, Rivers State, Nigeria
**Platform:** Scopgard — Estimation & Costing Platform ("Scopgard," "the Platform," "the App")
**Contact:** info@avescor.com.ng

---

> ⚠️ **Before you use this document:** This is a starting template, not a
> finished legal instrument, and I'm not a lawyer. Have it reviewed by
> Nigerian legal counsel before publishing — particularly Section 5 (Legal
> Basis), Section 7 (Sub-Processors & International Transfer), and Section
> 10 (Your Rights), which do the most legal work here, and which now
> directly engage the Nigeria Data Protection Act 2023 ("NDPA") in ways a
> lawyer should check against the current NDPC guidance. This document
> should be read together with the **Scopgard Beta Testing Terms and
> Conditions**, which governs your use of the Platform generally.

---

## 1. Scope of This Policy

This Privacy Policy explains how Avescor handles **personal data connected
to your Scopgard account** — the information you provide to register and
use the Platform during the open beta. Section 4 of the Terms and
Conditions separately covers data you enter *inside* the app while
testing (projects, employees, HR records, etc.) — including that real data
is permitted, that Avescor cannot guarantee its confidentiality or
persistence, and that you're responsible for your own obligations if you
enter real third-party personal data.

## 2. Who We Are

Avescor Limited, based in Port Harcourt, Rivers State, Nigeria, operates
Scopgard and acts as the **data controller** for the registration data
described below. For any privacy question, request, or complaint, contact
**info@avescor.com.ng**. Avescor has not (as of this template) appointed a
separate Data Protection Officer — until it does, the contact above is
the designated point person for privacy matters.

## 3. What We Collect

Depending on how you use Scopgard, Avescor collects:

- **Account/registration data:** name and email address, provided when you
  create an account (email/password, magic link, or Google sign-in).
- **Authentication metadata:** sign-in timestamps and method, managed by
  our authentication provider (Supabase Auth).
- **Terms/Privacy acceptance records:** which version of the Terms and
  this Privacy Policy you accepted, and when — kept as an audit trail (see
  Section 11).
- **Usage/activity logs:** basic in-app actions (e.g., project created,
  baseline set, progress logged) tied to your account, used to understand
  how the beta is being used and to debug issues testers report.
- **Content you enter:** the projects, estimates, HR records, and other
  data you create inside Scopgard — which may be real or fictitious (see
  Terms Section 4). This content is stored in the same cloud database and/
  or local storage as everything else in the beta environment, with the
  same lack of persistence/confidentiality guarantee described there.

We do **not** collect payment information (the beta is free — see Terms
Section 2) and do not knowingly collect data from anyone under 18.

## 4. How We Use It

Registration and usage data are used only to:

- Create and administer your account and beta access;
- Operate, secure, and improve Scopgard during the beta (including
  diagnosing bugs you report);
- Communicate with you about the beta program (e.g., major changes,
  scheduled resets, or the end of the beta — see Terms Section 2 and 12);
- Maintain the Terms/Privacy acceptance audit trail described in Section 11.

We do not sell your data, and we do not use it for advertising.

## 5. Legal Basis

Where the NDPA applies, Avescor processes your registration data on the
basis of your **consent** (given when you register and accept these
terms) and Avescor's **legitimate interest** in operating and securing a
beta test program. You may withdraw consent at any time by requesting
account deletion (Section 10) — this does not affect the lawfulness of
processing carried out before withdrawal. If you are testing from outside
Nigeria, your local data protection law may also apply, and Avescor will
handle reasonable requests accordingly.

## 6. Security Measures

Avescor relies on its infrastructure providers' standard security controls
— Supabase's managed Postgres access controls and row-level security
policies, and Vercel's TLS-encrypted hosting — rather than maintaining
separate bespoke security infrastructure of its own. **This is a beta
environment, not a certified production system**: Avescor has not (as of
this template) completed a formal security audit, penetration test, or
ISO 27001-style certification of Scopgard. This is precisely why Section
7 of the Terms and Conditions declines to guarantee confidentiality —
the security posture described here is reasonable for a beta, not a
substitute for that disclosure.

## 7. Sub-Processors & International Transfer

Avescor uses the following sub-processors to operate Scopgard. Both
process data on Avescor's instructions under their own standard terms:

- **Supabase** (Supabase Inc.) — database, authentication, and file
  storage. Data location: EU (Ireland — `eu-west-1`).
- **Vercel** (Vercel Inc.) — frontend application hosting. Data location:
  global CDN (Vercel Inc. is US-based).

**This means personal data — including any real data you choose to enter
under Terms Section 4 — is transferred outside Nigeria and processed in
the European Union and/or United States.** Under the NDPA, cross-border
transfer of personal data is only permitted where the destination has an
adequate level of protection (as determined by the Nigeria Data
Protection Commission, "NDPC") or another lawful transfer mechanism
applies (e.g., appropriate contractual safeguards, or your consent to the
specific transfer). By accepting this Policy, you consent to this
transfer for the purpose of Avescor operating the beta on the
infrastructure described above. **This is a template disclosure, not a
substitute for an actual NDPA transfer-mechanism assessment** — a lawyer
should confirm whether Supabase's and Vercel's standard contractual
terms satisfy NDPA's transfer requirements before this is relied upon for
real users' real data.

## 8. Where Your Data Is Stored — Cloud vs. Local

If you use Scopgard in **local/demo mode** (without cloud sign-in), your
data is stored only in your own browser (local storage / IndexedDB) and
is never transmitted to Avescor's servers or the sub-processors above at
all. If you sign in with a real account, your data goes to Supabase as
described in Section 7.

As stated in the Terms and Conditions (Section 2), the beta environment is
a shared, resettable test environment — **data may be wiped at any time**,
without notice, during or at the end of the beta.

## 9. Data Retention

- **Registration data** is kept for as long as your account is active,
  plus a reasonable period afterward for administrative/security records,
  unless you request deletion (Section 10).
- **In-app test data** may be deleted at any time as part of ordinary beta
  resets (Terms Section 2) and is not retained beyond the beta period
  except where needed for legitimate testing/audit purposes.
- **Terms/Privacy acceptance records** are kept indefinitely as an audit
  trail, even after account deletion, unless deletion of these specific
  records is legally required.

## 10. Your Rights

Subject to applicable law (including the NDPA if it applies to you), you
may ask Avescor to:

- **Access** — tell you what registration data we hold about you;
- **Rectification** — correct inaccurate registration data;
- **Erasure** — delete your account and associated registration data;
- **Restriction / Objection** — ask Avescor to stop or limit a particular
  processing activity;
- **Withdraw consent** — at any time, without affecting processing already
  carried out (see Section 5);
- **Portability** — request a copy of your registration data in a
  reasonably usable format;
- **Complain** — lodge a complaint with the **Nigeria Data Protection
  Commission (NDPC)** if you believe your rights have been violated, in
  addition to (not instead of) contacting Avescor directly.

To exercise any of these, write to **info@avescor.com.ng**. This right
covers your own registration data — it does not make Avescor the point of
contact for data-subject requests about real third-party data someone
else chose to enter into the app under Terms Section 4; that
responsibility sits with the tester who entered it.

## 11. Terms/Privacy Acceptance Records

When you accept the Terms and Conditions and/or this Privacy Policy
(e.g., by checking "I Agree" during registration or first sign-in), Avescor
records which version you accepted and the date/time of acceptance. This
record exists so Avescor can demonstrate, if ever needed, that a given
tester agreed to a specific version of these documents — this is
administrative/compliance data, kept separately from your other account
data, and is not shared beyond what's needed for that purpose.

## 12. Data Breach Notification

If Avescor becomes aware of a data breach affecting your registration
data that is likely to result in a risk to your rights, Avescor intends to
notify affected testers and, where legally required, the NDPC, without
undue delay. **This is a stated intention, not a certified incident
response process** — Avescor has not (as of this template) adopted a
formal, tested breach-notification procedure, which a lawyer/security
advisor should help put in place before this beta handles data at any
meaningful scale.

## 13. Cookies and Local Storage

Scopgard uses browser local storage / IndexedDB to keep your session and
locally-created project data working smoothly (e.g., staying signed in,
caching your current project). This is functional storage, not
advertising or tracking cookies.

## 14. Children

Scopgard's beta is not directed at, and should not be used by, anyone
under 18.

## 15. Changes to This Policy

Avescor may update this Privacy Policy during the beta, in the same way
it may update the Terms and Conditions (see Terms Section 12). Material
changes will be flagged in-app where practical, and continued use after an
update takes effect constitutes acceptance of the revised policy.

## 16. Governing Law

This Privacy Policy is governed by the laws of the Federal Republic of
Nigeria.

## 17. Contact

Questions about this Privacy Policy, data requests, or complaints:

**Avescor Limited**
Port Harcourt, Rivers State, Nigeria
Email: **info@avescor.com.ng**
Website: avescor.com.ng

You may also contact the **Nigeria Data Protection Commission (NDPC)**
directly regarding any complaint about how your data has been handled.

---

*Template generated for Scopgard's open beta (Avescor Limited). Review with
qualified Nigerian legal counsel before publishing or requiring
acceptance — especially Sections 5, 7, and 10.*
