# Scopgard — Data Processing Agreement (Beta)

**Version:** 1.0 (Open Beta)
**Between:** Avescor Limited ("Processor," "Avescor") and the company
identified in the signature block below ("Controller," "Company")

---

> ⚠️ **Before you use this document:** This is a starting template, not a
> finished legal instrument, and I'm not a lawyer. Have it reviewed by
> Nigerian legal counsel before sending it to any real company —
> particularly Section 9 (Liability), which is written to stay consistent
> with the beta's existing "no warranty / at your own risk" framing rather
> than accidentally creating new liability Avescor didn't intend to take
> on for a free product. A lawyer should confirm that balance is struck
> correctly before this is signed by anyone.

---

## Why This Document Exists

The Scopgard Beta Testing Terms and Conditions bind the **individual
tester** who creates an account. But Terms §4 now permits real data, and
Scopgard's HR module is built to hold real employee records — leave,
certifications, sign-offs, designations. When a tester enters their real
employer's real employee data, Avescor becomes a **processor** of that
data on behalf of the employer, who never signed the individual Terms and
never agreed to anything.

This Agreement exists to close that gap: it's a separate document between
Avescor and the **Company itself** (not the individual tester), formalizing
Avescor's obligations as processor under the Nigeria Data Protection Act
2023 ("NDPA") for whatever real employee/personnel data the Company's
authorized testers choose to enter into Scopgard.

**If the Company only ever uses fictitious test data, this Agreement is
unnecessary** — it's the Beta Terms and Privacy Policy alone that apply.

---

## 1. Definitions

- **"Company Personal Data"** means any personal data of the Company's
  employees, contractors, or personnel that an authorized user enters into
  Scopgard on the Company's behalf during the beta.
- **"Processing," "Controller," "Processor," "Data Subject," and "Personal
  Data Breach"** have the meanings given in the NDPA.
- **"Sub-processor"** means Supabase Inc. and Vercel Inc., as disclosed in
  the Scopgard Privacy Policy §7, and any additional sub-processor Avescor
  later engages under Section 6 below.

## 2. Subject Matter, Nature, and Purpose of Processing

- **Subject matter:** Avescor's processing of Company Personal Data as
  part of operating the Scopgard beta platform.
- **Duration:** For as long as the Company (or its authorized testers)
  maintains an active Scopgard beta account, subject to the beta's
  general terms (data may be reset — see Beta Terms §2).
- **Nature and purpose:** Storage, display, and processing of HR-related
  records (employee names, contact details, designations, leave records,
  certifications, digital sign-offs, and similar fields) strictly to
  provide the Scopgard application's functionality to the Company's
  authorized users — not for any independent purpose of Avescor's own.
- **Categories of Data Subjects:** the Company's employees, contractors,
  or other personnel whose records an authorized user chooses to enter.
- **Categories of Personal Data:** name, contact details, job title/
  designation, employment dates, leave records, certification records,
  and sign-off records — whatever fields the Company's authorized users
  choose to populate. The Company controls what it enters; Avescor does
  not request or require any specific category.

## 3. Controller's Instructions

Avescor will process Company Personal Data only:

(a) to provide the Scopgard application's documented functionality, as
    directed by the Company's authorized users' ordinary use of the app; and
(b) to comply with applicable law.

Avescor will promptly inform the Company if, in its reasonable opinion, an
instruction from the Company (including one given simply by how the
software is used) would infringe the NDPA or other applicable data
protection law.

## 4. Confidentiality

Avescor will ensure that any personnel authorized to access Company
Personal Data are subject to a duty of confidentiality (whether
contractual or statutory) and access it only to the extent necessary to
operate, support, or troubleshoot Scopgard.

## 5. Security Measures

Avescor relies on the security measures described in the Scopgard Privacy
Policy §6 — principally Supabase's managed database access controls and
row-level security policies, and Vercel's TLS-encrypted hosting. **As
stated there, Avescor has not completed a formal security audit,
penetration test, or certification (e.g., ISO 27001) of Scopgard as of
this Agreement's date.** The Company should weigh this honestly against
the sensitivity of any data it chooses to enter, and is encouraged to
start with lower-sensitivity records while the beta is validated.

## 6. Sub-Processing

The Company authorizes Avescor's use of the sub-processors disclosed in
Privacy Policy §7 (Supabase, Vercel) as of this Agreement's date. Avescor
will notify the Company of any intended change to this list (adding or
replacing a sub-processor) with reasonable advance notice where
practical, giving the Company an opportunity to object on reasonable
data-protection grounds. Avescor remains responsible for each
sub-processor's performance of its obligations to the same extent Avescor
would be if performing that processing itself.

## 7. Assistance with Data Subject Rights and DPIAs

Avescor will provide reasonable assistance to the Company in responding to
a Data Subject's request to exercise their NDPA rights (access,
rectification, erasure, etc.) concerning Company Personal Data, and in any
data protection impact assessment the Company reasonably needs to carry
out — to the extent the information is available to Avescor and the
request relates to Scopgard specifically. The Company remains the primary
point of contact for its own Data Subjects; Avescor is not obligated to
respond directly to a Data Subject's request unless the Company asks it to.

## 8. Personal Data Breach Notification

If Avescor becomes aware of a Personal Data Breach affecting Company
Personal Data, Avescor will notify the Company **without undue delay**
after becoming aware, providing what information is reasonably available
at the time (nature of the breach, categories and approximate number of
Data Subjects/records affected, likely consequences, and measures taken
or proposed). As disclosed in Privacy Policy §12, Avescor has not yet
adopted a formal, tested incident-response process — this notification
commitment is a good-faith undertaking, not a guarantee of any particular
response time beyond "without undue delay."

## 9. Liability

This Agreement operates within, and does not expand, the liability
framework already disclosed in the Beta Testing Terms and Conditions
(§9–10), which the Company acknowledges having reviewed. Specifically:

- Scopgard is provided **"as is"** during the beta, free of charge, with
  no warranty of uptime, accuracy, or fitness for a particular purpose.
- Avescor's liability to the Company under this Agreement is limited to
  the same extent as under Beta Terms §10, **except** to the extent the
  NDPA imposes processor obligations or liability that cannot lawfully be
  limited or excluded by agreement — in which case only that
  non-excludable minimum applies, and nothing else in this Agreement or
  the Beta Terms should be read to exceed it.
- Nothing in this Agreement creates a payment obligation, service-level
  commitment, or guarantee of data persistence beyond what the Beta Terms
  already disclose.

## 10. Deletion or Return of Data

On termination of the Company's use of Scopgard, or on reasonable written
request, Avescor will delete Company Personal Data from its production
systems within a reasonable period, except where retention is required by
law or for legitimate administrative/audit purposes consistent with
Privacy Policy §9. Given the beta's shared, resettable nature (Beta Terms
§2), the Company should not treat this as a substitute for keeping its own
copies of anything it considers important.

## 11. Audit Rights

On reasonable written request, no more than once per year absent a
specific concern, Avescor will provide the Company with reasonably
available information to demonstrate compliance with this Agreement
(e.g., a copy of the Supabase/Vercel DPAs referenced in Privacy Policy
§7). Given Avescor's scale during the beta, on-site audits are not
offered; documentary evidence is the agreed mechanism.

## 12. Term and Termination

This Agreement is effective from the date the Company's authorized user
first enters Company Personal Data into Scopgard, and continues for as
long as the Company maintains an active account or Company Personal Data
remains in Avescor's systems, whichever is longer. Either party may
terminate this Agreement by written notice if the Company stops using
Scopgard; Section 10 (Deletion or Return of Data) survives termination.

## 13. Governing Law

This Agreement is governed by the laws of the Federal Republic of
Nigeria, consistent with the Beta Testing Terms and Conditions §13.

---

## Signature

By signing below, the Company confirms it has authority to bind the
organization named, and has read and understood this Agreement together
with the Scopgard Beta Testing Terms and Conditions and Privacy Policy.

| | Avescor Limited | Company |
|---|---|---|
| Name | | |
| Title | | |
| Signature | | |
| Date | | |

**Company legal name:** _______________________
**Company registration/RC number (if applicable):** _______________________
**Authorized Scopgard account email(s):** _______________________

---

*Template generated for Scopgard's open beta (Avescor Limited). Review
with qualified Nigerian legal counsel before sending to, or accepting
signature from, any real company — particularly Sections 5, 8, and 9.*
