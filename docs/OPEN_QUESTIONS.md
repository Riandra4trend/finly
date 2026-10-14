# Open questions

Status: Draft for approval (2026-09-28)

This file lists every gap found while planning Finly: MISSING REQUIREMENT notes where `docs/SPEC.md` is silent, and CONFLICT notes where it contradicts itself, `AGENTS.md` or a verified external fact (§0.4). Planning covered §0–§6 and F1–F14 in full, the visible part of F15, and F16–F21 only to the depth of their scope lines in §2 and their cross-references. The missing text (the rest of F15, F16–F21, §7, §8.1, §8.3, §8.4, §11, §12, §17 and any other unreferenced sections) is itself recorded below, one gap per missing piece. GAP-049 to GAP-067 are product questions raised while writing `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/API.md` and `docs/THREAT_MODEL.md`; each names where it was raised and the engineering default those documents apply until it is answered. GAP-068 to GAP-072 were raised while writing the P6 tasks, where they appear as proposed gaps P6-Q1 to P6-Q5. External facts are cited by their id in `docs/research/VERIFIED_FACTS.md`. Engineering decisions are recorded in `docs/DECISIONS.md` as ADRs; gaps owned by engineering are already applied there.

**How to answer.** Reply with the gap id and the option letter, for example "GAP-020 A" or "GAP-024 C". Several answers can go in one message, and a comment or a different answer is always welcome. GAP-001 keeps its original numbered options, so answer it with the number ("GAP-001 1"). Engineering gaps at the end are already applied as ADRs and need no answer unless you disagree. Tasks that depend on an open gap are marked "Blocked by GAP-NNN" in `tasks/todo/`.

## Index

| Gap | Owner | Kind | Title | Recommended |
|---|---|---|---|---|
| GAP-001 | product | MISSING REQUIREMENT | Complete source specification | 1; 2 meanwhile |
| GAP-002 | product | MISSING REQUIREMENT | §7 split algorithm and worked example | A; ADR-033 meanwhile |
| GAP-003 | product | MISSING REQUIREMENT | §7 multi-payer settlement plan | A; B meanwhile |
| GAP-004 | product | MISSING REQUIREMENT | §8 ML models, licences and hosting | A, else B |
| GAP-005 | product | MISSING REQUIREMENT | §8.1 receipt processing | A |
| GAP-006 | product | MISSING REQUIREMENT | §8.3 AI parsing fallback | A; B meanwhile |
| GAP-007 | product | MISSING REQUIREMENT | §8.4 classifier | A; B ordering regardless |
| GAP-009 | product | MISSING REQUIREMENT | §12 non-functional targets and reference phone | A, else B |
| GAP-010 | product | MISSING REQUIREMENT | §17 priority banks and e-wallets | A, else B |
| GAP-011 | product | MISSING REQUIREMENT | Rest of F15 | A; B meanwhile |
| GAP-012 | product | MISSING REQUIREMENT | F16 personal debts | A, else B |
| GAP-013 | product | MISSING REQUIREMENT | F17 notification center and preferences | A |
| GAP-014 | product | MISSING REQUIREMENT | F18 search, import and export | A, else B |
| GAP-015 | product | MISSING REQUIREMENT | F19 settings, help and Privacy Center | A, else B |
| GAP-016 | product | MISSING REQUIREMENT | F20 admin console | A; B meanwhile |
| GAP-017 | product | MISSING REQUIREMENT | F21 guest bill links | A, else C |
| GAP-018 | product | MISSING REQUIREMENT | Unreferenced sections | A |
| GAP-019 | product | CONFLICT | Push previews with bill amounts | A |
| GAP-020 | product | CONFLICT | IDR stored in sen | A |
| GAP-021 | product | MISSING REQUIREMENT | EAS Update plan and cost | B until A |
| GAP-022 | product | MISSING REQUIREMENT | Analytics tool and data residency | C |
| GAP-023 | product | MISSING REQUIREMENT | SMS build flavor | A |
| GAP-024 | product | MISSING REQUIREMENT | Play Financial features declaration | C, leaning A |
| GAP-025 | product | MISSING REQUIREMENT | Contact discovery scope | A |
| GAP-027 | product | MISSING REQUIREMENT | Authoritative bank code source | A and B |
| GAP-041 | product | MISSING REQUIREMENT | Android developer verification | A |
| GAP-044 | product | MISSING REQUIREMENT | Product name and domains | A |
| GAP-045 | product | MISSING REQUIREMENT | Real samples for templates and corpus | A |
| GAP-046 | product | MISSING REQUIREMENT | Definition of "reimbursements" | A |
| GAP-049 | product | MISSING REQUIREMENT | Date of the Traktir entries | A |
| GAP-050 | product | MISSING REQUIREMENT | Voiding a partly paid bill | A |
| GAP-051 | product | MISSING REQUIREMENT | Who carries a declined share | A |
| GAP-052 | product | MISSING REQUIREMENT | Payer without a paying account at publish | A |
| GAP-053 | product | MISSING REQUIREMENT | Debtor withdrawing their own mark | A |
| GAP-054 | product | MISSING REQUIREMENT | Defaults for privacy, circle and invite settings | A before P4; B meanwhile |
| GAP-055 | product | MISSING REQUIREMENT | New-device trust, PIN reset and recovery | A |
| GAP-056 | product | MISSING REQUIREMENT | Sign in with Apple as the only identity | A |
| GAP-057 | product | MISSING REQUIREMENT | Insight audience vs a card sent to a chat | A |
| GAP-058 | product | MISSING REQUIREMENT | User participants on bills outside circles | A |
| GAP-059 | product | MISSING REQUIREMENT | Circle rights that F7 does not assign | A |
| GAP-060 | product | MISSING REQUIREMENT | Friend QR codes and links when username search is off | A |
| GAP-061 | product | MISSING REQUIREMENT | Which pushes respect quiet hours | A |
| GAP-062 | product | MISSING REQUIREMENT | Session lifetime | A |
| GAP-063 | product | MISSING REQUIREMENT | Android Recents thumbnail | B |
| GAP-064 | product | MISSING REQUIREMENT | Warning for newly added or granted payment methods | A |
| GAP-065 | product | CONFLICT | Can an auto-match confirm a payment by itself | A |
| GAP-066 | product | MISSING REQUIREMENT | Forgiving simplified and personal-debt obligations | A |
| GAP-067 | product | MISSING REQUIREMENT | Blocks inside shared circle threads | B; A meanwhile |
| GAP-068 | product | MISSING REQUIREMENT | "Streaks" in savings insights | A |
| GAP-069 | product | MISSING REQUIREMENT | How budget rollover accumulates | B |
| GAP-070 | product | MISSING REQUIREMENT | Inputs to "Aman dibelanjakan hari ini" | A |
| GAP-071 | product | MISSING REQUIREMENT | Goal on-track status | A |
| GAP-072 | product | MISSING REQUIREMENT | Circle challenge baseline | A |
| GAP-008 | legal | MISSING REQUIREMENT | §11 licensing and legal | A and B |
| GAP-031 | legal | MISSING REQUIREMENT | Flip logo on "Buka Flip" | B until A |
| GAP-032 | legal | MISSING REQUIREMENT | PSE Lingkup Privat registration | A |
| GAP-033 | legal | MISSING REQUIREMENT | Permenkomdigi 9/2026 and published minimum age | A |
| GAP-034 | legal | MISSING REQUIREMENT | Age gate method and contracting age | A |
| GAP-035 | legal | MISSING REQUIREMENT | DPIA and Data Protection Officer | A or B, now |
| GAP-036 | legal | MISSING REQUIREMENT | PP 33/2026 and breach-notice recipient | A and B |
| GAP-037 | legal | MISSING REQUIREMENT | Cross-border transfer basis per processor | Register now; counsel picks |
| GAP-038 | legal | MISSING REQUIREMENT | OJK and BI licensing opinion | A |
| GAP-039 | legal | CONFLICT | App Store 3.2.1(viii) | A |
| GAP-040 | legal | MISSING REQUIREMENT | PT entity and organization store accounts | Confirm PT now |
| GAP-042 | legal | MISSING REQUIREMENT | Dependency licence review | A |
| GAP-026 | partnership | MISSING REQUIREMENT | BI-FAST Request for Payment | A |
| GAP-028 | partnership | CONFLICT | Flip "Minta Uang" may be retired | A and C |
| GAP-029 | partnership | CONFLICT | Opening Flip on iOS and Level 2 pre-fill | A; B meanwhile |
| GAP-030 | partnership | MISSING REQUIREMENT | Flip for Business for "Nama terverifikasi" | B |
| GAP-043 | engineering | MISSING REQUIREMENT | OTP vendor and WhatsApp sender | Applied as ADR-045 |
| GAP-047 | engineering | CONFLICT | F10 account types missing from §5 | Applied as ADR-009 |
| GAP-048 | engineering | CONFLICT | Monthly aggregates vs pay-cycle periods | Applied as ADR-010 |

# Product owner

## GAP-001 (MISSING REQUIREMENT): complete source specification

`docs/SPEC.md` ends in the middle of F15 at line 479. Its final note says that the rest of F15, F16–F21, and Sections 7 onward are missing and must be restored before the file is used for planning. Those sections are referenced by requirements already present: the bill-split worked example (§7), ML and parser requirements (§8), launch/legal requirements (§11), reference device (§12), and source priorities (§17).

Options:

1. **Recommended:** restore the complete original `docs/SPEC.md`, then prepare the architecture, data model, API, threat model, and task plan required by §0.
2. Authorize planning from the available excerpt, explicitly treating all missing sections as out of scope until supplied. This leaves core bill, capture, security, and launch acceptance criteria unresolved.
3. Replace the missing sections with a newly agreed scope and acceptance criteria before planning.

Decision needed from the product owner. No assumptions about the missing requirements have been made.

**Status (2026-09-28):** the product owner replied "continue" without supplying the missing text. Planning is proceeding under option 2, with one refinement:

- F16–F21 are planned only to the depth the available text supports: their one-line scope in §2, plus cross-references elsewhere (for example guests in F3, F4 and F6; data export and deletion entities in §5; admin console in §4 and F1).
- Anything that needs the missing sections (§7 worked example and multi-payer settlement plan, §8 ML, §11 legal, §12 reference device, §17 source priorities, and the details of F16–F21) is recorded here as its own MISSING REQUIREMENT. Tasks that depend on those sections are marked blocked.
- When the full spec is restored, the planning documents will be reconciled against it before any application code is written.

## GAP-002 (MISSING REQUIREMENT): §7 split algorithm and the Andi, Budi and Citra worked example

- **Spec reference:** §7 (missing); F3 and F8 acceptance criteria.
- **What is missing:** F3 and F8 require the §7 worked example to produce exactly the expected shares, obligations and ledgers for Andi, Budi and Citra. Undefined: the calculation order of discounts, service and taxes; tax-inclusive handling; where rounding residue goes; which total governs when the creator accepts a difference from the printed total.
- **Blocks:** F3 and F8 acceptance tests; P5 checkpoint sign-off for itemized splits.
- **Options:**
  - **A.** Restore §7.
  - **B.** Approve the provisional order in ADR-033 and write a replacement worked example together with engineering.
  - **C.** Ship only equal and custom-amount modes until §7 is restored.
- **Recommendation:** A. Development proceeds against ADR-033 meanwhile, with the worked-example tests marked blocked.
- **Owner:** product.

## GAP-003 (MISSING REQUIREMENT): §7 multi-payer settlement plan

- **Spec reference:** §7 (missing); F3 Payers; F8 Rules.
- **What is missing:** F8 says obligations on multi-payer bills come from the §7 settlement plan, which is missing.
- **Blocks:** multi-payer bills in P5.
- **Options:**
  - **A.** Restore §7.
  - **B.** Accept ADR-034: each participant's net (paid minus share), settled with the ADR-035 algorithm within the bill.
  - **C.** Allow a single payer only in v1.
- **Recommendation:** A; B meanwhile.
- **Owner:** product.

## GAP-004 (MISSING REQUIREMENT): §8 ML: models, licences and hosting

- **Spec reference:** §8 (missing); F3 "open-source AI"; F11; §11.
- **What is missing:** model choice, licences, hardware, language coverage and any accuracy target beyond F11's 85% top-1. §0.5 forbids assuming model licences.
- **Blocks:** real receipt extraction, the AI parsing fallback and the classifier (P5, P6, P8). Fixture mocks stand in until then (ADR-032).
- **Options:**
  - **A.** Restore §8 (and the licence policy in §11).
  - **B.** Engineering proposes a shortlist of self-hosted open-source models, with licences verified from primary sources, for product and legal approval.
  - **C.** Launch scanning with OCR plus rule-based extraction only.
- **Recommendation:** A, else B before P5 ends.
- **Owner:** product.
- **Update (2026-10-09):** the product owner asked for the best receipt-scanning model that works for the apps and a Vercel-hosted website. ADR-076 adds a vision-model engine behind `RECEIPT_AI_PROVIDER`; it is off without a key, and tesseract.js remains the fallback. Three choices remain for product:
  - Production provider: `gemini-3.7-flash` (default, best accuracy per cost), `claude-opus-5-5` (most accurate) or the open-weight `Qwen/Qwen3.6-27B` (Apache-2.0) through an OpenAI-compatible host (facts ML-01 to ML-04).
  - Whether F3's "open-source AI" makes the open-weight option binding.
  - The cross-border transfer of receipt photos (ML-05).

  Recommendation: Gemini 3.7 Flash on a paid tier for launch, after a bake-off on consented Finly receipts and CORD (ML-06); Qwen3.6-27B if open source is binding.

## GAP-005 (MISSING REQUIREMENT): §8.1 receipt processing

- **Spec reference:** §8.1 (missing); F3 step 2.
- **What is missing:** pipeline stages and progress states, latency targets, timeouts and cancel semantics, multi-photo long receipts, and receipt image retention.
- **Blocks:** F3 processing beyond the mock; receipt retention rules (ADR-053).
- **Options:**
  - **A.** Restore §8.1.
  - **B.** Engineering drafts a pipeline spec for approval.
- **Recommendation:** A; the async job shape in ADR-032 (progress and cancel) meanwhile.
- **Owner:** product.

## GAP-006 (MISSING REQUIREMENT): §8.3 AI parsing fallback

- **Spec reference:** §8.3 (missing); F1.4.
- **What is missing:** consent wording, the exact redaction rules ("except what matching needs"), the model, where it runs, and retention of inputs and outputs.
- **Blocks:** the F1.4 AI fallback.
- **Options:**
  - **A.** Restore §8.3.
  - **B.** Keep the fallback off in v1; unknown formats go to the Review Inbox quick-fill form.
- **Recommendation:** A; B until then (flag off).
- **Note (THREAT_MODEL 9.2 item 4):** until §8.3 is restored, per-user auto-confirm rules (F1.8) never apply to AI-fallback or OCR-derived candidates, in addition to unverified and redacted ones (M-032). A restored §8.3 should also say whether they may.
- **Owner:** product.

## GAP-007 (MISSING REQUIREMENT): §8.4 classifier

- **Spec reference:** §8.4 (missing); F11.
- **What is missing:** the training data source and consent, the held-out set definition, how the 85% top-1 gate is measured, retraining, and the source of the global merchant directory.
- **Blocks:** the F11 classifier step and its beta gate.
- **Options:**
  - **A.** Restore §8.4.
  - **B.** Ship user rules, history and the merchant directory first; add the classifier once real data exists.
- **Recommendation:** A; the B ordering applies regardless.
- **Owner:** product.

## GAP-009 (MISSING REQUIREMENT): §12 non-functional targets and reference phone

- **Spec reference:** §12 (missing); F14 acceptance criteria.
- **What is missing:** F14 needs "the reference mid-range Android phone". Whatever other targets §12 sets are unknown, so the plan has none for availability, API latency, app size, bandwidth, offline duration or cold start.
- **Blocks:** the F14 performance test; P8 performance gates.
- **Options:**
  - **A.** Restore §12.
  - **B.** Product picks a reference device and engineering proposes targets for approval.
- **Recommendation:** A, else B before P6.
- **Owner:** product.

## GAP-010 (MISSING REQUIREMENT): §17 priority banks and e-wallets

- **Spec reference:** §17 (missing); F1.1 ("Start with the priority list from Section 17").
- **What is missing:** the priority order of sources. Twenty Android packages are verified from their Play listings (facts pkg-* and flip-android-package), but no bank sender email domain is verified and no template exists.
- **Blocks:** P2 and P3 template order and the per-source corpus gates.
- **Options:**
  - **A.** Restore §17.
  - **B.** Product ranks sources from the verified list.
  - **C.** Engineering orders them by the Play download counts recorded in the pkg-* facts.
- **Recommendation:** A, else B before P2 template work.
- **Owner:** product.

## GAP-011 (MISSING REQUIREMENT): Rest of F15 reminders and recurring payments

- **Spec reference:** F15 (cut after "reminders three days before, one day before and on the").
- **What is missing:** the rest of the reminder rules, whether occurrences post automatically or only remind, confirmation of variable amounts, prepaid token handling, circle recurring bills (F7), and the acceptance criteria.
- **Blocks:** F15 completion; F7 recurring bills; the recurring-payment input to F12 "Aman dibelanjakan hari ini".
- **Options:**
  - **A.** Restore F15.
  - **B.** Build the schedule engine with reminder offsets as data, and limit behaviour to the visible text.
- **Recommendation:** A; B in P6 meanwhile.
- **Owner:** product.

## GAP-012 (MISSING REQUIREMENT): F16 personal debts (utang-piutang)

- **Spec reference:** §2 F16; §5 receivable and payable subtypes.
- **What is missing:** everything beyond the scope line "Personal debts (utang-piutang) outside bills".
- **Blocks:** F16 tasks in P7.
- **Options:**
  - **A.** Restore F16.
  - **B.** Model a personal debt as an Obligation without a bill plus per-counterparty receivable and payable accounts, with create, settle and forgive.
  - **C.** Defer F16 until after launch.
- **Recommendation:** A, else B.
- **Owner:** product.

## GAP-013 (MISSING REQUIREMENT): F17 notification center and preferences

- **Spec reference:** §2 F17; §5 Notification, NotificationPreference; F2, F4, F12.
- **What is missing:** notification categories, per-channel toggles, digests, retention and badge rules. Known from other sections: quiet hours 21:00–08:00 (F4), push preview privacy (F2), at most one "Ingatkan" per 12 hours per obligation (F4), and budget alerts once per threshold per period (F12).
- **Blocks:** F17 completion in P7.
- **Options:**
  - **A.** Restore F17.
  - **B.** Derive categories from existing features, with every toggle on by default except marketing.
- **Recommendation:** A; a minimal notification center in P4 meanwhile.
- **Owner:** product.

## GAP-014 (MISSING REQUIREMENT): F18 search, import and export

- **Spec reference:** §2 F18; F1 e-statement import; F14 CSV export; F10 filters.
- **What is missing:** search scope (transactions, bills, messages?), import formats beyond bank e-statements, and export formats and fields. Encrypted fields such as account numbers support exact lookup only (ADR-013).
- **Blocks:** F18 tasks in P7.
- **Options:**
  - **A.** Restore F18.
  - **B.** Search transactions and bills over non-encrypted fields; CSV export of transactions; import limited to the F1 e-statements.
- **Recommendation:** A, else B.
- **Owner:** product.

## GAP-015 (MISSING REQUIREMENT): F19 settings, help and Privacy Center

- **Spec reference:** §2 F19; §5 DataExportJob, DeletionRequest; F9 24-hour lock.
- **What is missing:** export contents and format, a deletion grace period, what happens to bills and obligations shared with other users after deletion, and help content. Both stores require in-app deletion, and Play also requires deletion outside the app, for example on a website (facts android-12-play-prominent-disclosure, ios-05-guideline-4-8).
- **Blocks:** F19 in P7; store submission.
- **Options:**
  - **A.** Restore F19.
  - **B.** Immediate deletion, pseudonymized counterparty snapshots on other users' ledgers, and a machine-readable export.
- **Recommendation:** A, else B with counsel's review.
- **Owner:** product.

## GAP-016 (MISSING REQUIREMENT): F20 admin console

- **Spec reference:** §2 F20; §4 apps/admin; §0.5; F1.
- **What is missing:** roles, what staff may see, support tools and moderation rules. Known obligations: mark unverified integrations (§0.5), 3x24-hour PDP request workflows (fact LEG-01), and takedown within 24 hours, or 4 hours when urgent (fact LEG-05).
- **Blocks:** F20 beyond the P2 registry tools; P7.
- **Options:**
  - **A.** Restore F20.
  - **B.** Adopt ADR-051: no default access to financial data; reasoned, time-limited, audited access.
- **Recommendation:** A; ADR-051 meanwhile.
- **Owner:** product.

## GAP-017 (MISSING REQUIREMENT): F21 guest bill links

- **Spec reference:** §2 F21; F3 Participants; F4; F6.
- **What is missing:** what guests can do (mark paid, upload proof, dispute), whether the guest page shows the receipt image (hidden until answered; API section 6 question 9), how the link is delivered, when it expires, conversion to a user account, and the privacy notice for the guest's phone number. A guest link is a bearer capability: whoever holds it, including someone it was forwarded to, sees the payer's account granted to that bill (THREAT_MODEL abuse case 4 and 9.2 item 5), although F6 requires that people without a grant never receive unmasked details from a guest page.
- **Blocks:** F21 and the F4 guest E2E scenario.
- **Options:**
  - **A.** Restore F21.
  - **B.** A read-only share page plus "Tandai sudah bayar", shared by the creator through the share sheet and expiring when the bill settles.
  - **C.** B, plus a shorter expiry (product sets the length) and, when the creator entered the guest's phone number, a check of its last digits before an account is revealed.
- **Recommendation:** A, else C.
- **Owner:** product.

## GAP-018 (MISSING REQUIREMENT): Unreferenced sections §9, §10, §13–§16 and after §17

- **Spec reference:** §9, §10, §13–§16 and anything after §17 (titles unknown).
- **What is missing:** the section numbering implies more sections whose titles and content are unknown and may change the plan.
- **Blocks:** final plan reconciliation.
- **Options:**
  - **A.** Restore them.
  - **B.** Confirm they do not exist or add nothing.
- **Recommendation:** A.
- **Owner:** product.

## GAP-019 (CONFLICT): Push previews with bill amounts vs no financial data in push

- **Spec reference:** F2 Messaging ("Default: hide balances and insight numbers, show bill amounts"); `AGENTS.md` Boundaries; §4 Push.
- **What is contradictory:** F2 shows bill amounts in push previews by default. `AGENTS.md` forbids raw financial data in push messages, and push payloads pass through Google and Apple, and through Expo if its push service were used (fact MOB-20).
- **Blocks:** push templates (P4), the final form of ADR-041, and the push section of the threat model.
- **Options:**
  - **A.** Provider-visible payloads never carry amounts or names. The app renders the amount text on the device after fetching it (an Android data message; on iOS a Notification Service Extension, whose fit is unverified and stays behind a flag), honouring the F2 setting.
  - **B.** Follow F2 literally: bill amounts in provider payloads by default.
  - **C.** No amounts in any push; change the F2 default.
- **Recommendation:** A.
- **Owner:** product.

## GAP-020 (CONFLICT): IDR stored in sen

- **Spec reference:** §5 Money.
- **What is contradictory:** §5 stores ISO 4217 minor units and displays IDR without decimals. ISO 4217 and dinero.js give IDR two minor digits, so Rp 50.000 is stored as 5000000 (fact S4-19, conflict Q6). The spec does not say how to show captured amounts that carry sen ("Rp1.250.000,00").
- **Blocks:** the money foundation in P0.
- **Options:**
  - **A.** ADR-007: store sen, display 0 fraction digits, accept whole-rupiah input, keep captured sen and show it only when non-zero.
  - **B.** Store whole rupiah (exponent 0), deviating from ISO 4217 and the library.
- **Recommendation:** A. Development proceeds on it; changing later means a data migration.
- **Owner:** product.

## GAP-021 (MISSING REQUIREMENT): EAS Update plan and cost

- **Spec reference:** §4 apps/mobile "EAS Build, Submit and Update".
- **What is missing:** a plan decision. Signed over-the-air updates need EAS Production at $199/month; the Free plan caps updates at 1K MAUs (fact MOB-08, conflict Q11).
- **Blocks:** over-the-air hotfixes; the P8 release process.
- **Options:**
  - **A.** Approve EAS Production with code signing.
  - **B.** Keep EAS Update off in production (store releases only).
  - **C.** Unsigned updates on a cheaper plan.
- **Recommendation:** B until A is approved (ADR-054); never C.
- **Owner:** product.

## GAP-022 (MISSING REQUIREMENT): Analytics tool and data residency

- **Spec reference:** §1 Product metrics; §4 analytics.
- **What is missing:** a sink. PostHog self-hosting is an unsupported hobby deploy, and PostHog Cloud runs only in the US and EU (fact S4-23, conflict Q4). Legal input needed: may pseudonymous analytics leave Indonesia, and does analytics need consent.
- **Blocks:** the analytics sink. The event catalog proceeds in P0 regardless (ADR-047).
- **Options:**
  - **A.** Self-hosted PostHog in Jakarta (unsupported).
  - **B.** PostHog Cloud EU after legal sign-off.
  - **C.** A Finly-owned event table and dashboards in Jakarta behind the ADR-047 catalog.
- **Recommendation:** C for v1.
- **Owner:** product.

## GAP-023 (MISSING REQUIREMENT): Whether to pursue the SMS build flavor

- **Spec reference:** §3.2; F1 channels table (SMS row).
- **What is missing:** the decision. Play grants the SMS money-management exception only when there is no alternative method; READ_SMS and RECEIVE_SMS are hard-restricted, so a sideloaded flavor cannot simply request them; a separate listing and declarations are needed (facts android-13-play-sms-policy, android-24-sms-hard-restricted, conflict Q1).
- **Blocks:** nothing in v1; SMS stays out (ADR-052).
- **Options:**
  - **A.** Do not pursue it in v1.
  - **B.** Apply for the Play exception with a separate applicationId.
  - **C.** Distribute through sideloading or OEM stores (not viable).
- **Recommendation:** A.
- **Owner:** product.

## GAP-024 (MISSING REQUIREMENT): Play Financial features declaration and Data safety form

- **Spec reference:** §3.2; release.
- **What is missing:** which declaration Finly makes. Every app on closed testing, open testing or production must complete the Financial features declaration, and the Data safety form belongs on the same release checklist (facts STORE-01, android-23-play-target-api-and-financial-declaration).
- **Blocks:** the first closed-testing release on Play.
- **Options:**
  - **A.** Declare "Support services > Other".
  - **B.** Declare "My app doesn't provide any financial features".
  - **C.** Ask Play policy support first.
- **Recommendation:** C, leaning to A.
- **Owner:** product.

## GAP-025 (MISSING REQUIREMENT): Contact discovery scope

- **Spec reference:** F2 Friends; F9 step 8.
- **What is missing:** the scope. Full address-book matching needs READ_CONTACTS, and Play's Contacts policy (a preview effective 2027-01-27) requires a Play Console declaration for apps targeting API 37+ that request it (fact android-22-play-contacts-policy).
- **Blocks:** the F2 contact discovery scope in P4.
- **Options:**
  - **A.** Picker-first only (ADR-044).
  - **B.** Full address-book matching with the declaration.
- **Recommendation:** A.
- **Owner:** product.

## GAP-027 (MISSING REQUIREMENT): Authoritative bank code source

- **Spec reference:** F5 bank registry.
- **What is missing:** an authoritative list. BI publishes no consolidated public list; the BCA "TABEL SANDI BANK" is a bank publication whose columns are misaligned in the extracted text (fact bank-codes-source).
- **Blocks:** marking registry rows verified. Pickers work meanwhile (ADR-040).
- **Options:**
  - **A.** Request a list from BI.
  - **B.** Accept bank-published tables with a verification date per row.
- **Recommendation:** both: seed as unverified per ADR-040 and request BI's list.
- **Owner:** product.

## GAP-041 (MISSING REQUIREMENT): Android developer verification in Indonesia

- **Spec reference:** §3.2; release.
- **What is missing:** the distribution decision. Android developer verification starts in Indonesia on 2026-09-30 for installs from participating stores on certified devices. Play registers most apps automatically; apps distributed outside Play register through the Android Developer Console (fact android-21-developer-verification-indonesia).
- **Blocks:** Android distribution in Indonesia, starting with the first internal-track build in P2.
- **Options:**
  - **A.** Distribute only through Play and confirm the registration of each applicationId and signing key.
  - **B.** Also distribute through OEM stores and register there.
- **Recommendation:** A.
- **Owner:** product.

## GAP-044 (MISSING REQUIREMENT): Product name and domains

- **Spec reference:** SPEC header "[APP_NAME]"; §4 apps/admin and Deep links; F1 inbound address.
- **What is missing:** "Finly" is assumed as the name. Needed: domains for the web app, the admin console (separate), the link association files, the inbound email subdomain and the outbound sender.
- **Blocks:** inbound email (P3), deep links (P4), the admin domain, SPF and DKIM (ADR-055).
- **Options:**
  - **A.** Product provides registered domains.
  - **B.** Engineering proposes names for approval.
- **Recommendation:** A, before P3.
- **Owner:** product.

## GAP-045 (MISSING REQUIREMENT): Real samples for templates, sender domains and the corpus

- **Spec reference:** §0.5; F1.1; F1 acceptance criteria (99%).
- **What is missing:** consented samples. No real bank or e-wallet notification or email samples exist, and no bank sender domain or Gmail forwarding-confirmation sender is verified.
- **Blocks:** enabling any source template; email capture sources; the F1 99% gate.
- **Options:**
  - **A.** A staff and beta donation program with explicit consent, manual redaction review and a consent reference per sample.
  - **B.** Synthetic samples only (cannot verify any source).
- **Recommendation:** A, starting in P1 so P2 has data.
- **Owner:** product.

## GAP-046 (MISSING REQUIREMENT): Definition of "reimbursements"

- **Spec reference:** F2 Savings insights.
- **What is missing:** F2 excludes reimbursements from spending, but no entity, category or flow defines them.
- **Blocks:** spending-definition tests in P6.
- **Options:**
  - **A.** Treat only receivable and payable movements (bills, debts) as reimbursements.
  - **B.** Add a reimbursement link to the original expense, like refunds.
- **Recommendation:** A, unless employer reimbursements are wanted.
- **Owner:** product.

## GAP-049 (MISSING REQUIREMENT): Date of the Traktir entries

- **Spec reference:** F8 posting rules (both "Payer forgives (Traktir)" rows); F14.
- **Raised in:** DATA_MODEL section 8.
- **What is missing:** F8 gives the lines but not the date. The date decides which period's spending, budget and insights change.
- **Blocks:** DATA_MODEL 5.2 rows 5 and 6 and their ledger tests (P5).
- **Options:**
  - **A.** The participant's entry is dated to the bill, because it reverses their own share; the payer's is dated to the forgiveness day. A past period's spending can change for the participant.
  - **B.** Both entries are dated to the forgiveness day. Past periods never change, but the participant sees the expense in one period and its reversal in a later one.
- **Recommendation:** A (applied in DATA_MODEL 5.2).
- **Owner:** product.

## GAP-050 (MISSING REQUIREMENT): Voiding a partly paid bill

- **Spec reference:** F8 "Bill voided: Everyone: Reversing entries"; F3 step 9; F4.
- **Raised in:** DATA_MODEL section 8.
- **What is missing:** what a void does when someone has already paid, been forgiven, or when the payer's payment to the merchant really left their account.
- **Blocks:** the void action and its ledger tests (P5).
- **Options:**
  - **A.** Voiding is allowed at any time. Unpaid obligations are cancelled; for paid ones a refund obligation runs from the payer back to the participant; settlement entries stay because the money moved; a captured payer payment stays as the payer's own expense (DATA_MODEL 5.2 row 8).
  - **B.** Voiding is blocked once any obligation is marked paid, confirmed or forgiven; the creator edits the bill instead (F3 step 9).
- **Recommendation:** A (applied provisionally in DATA_MODEL 5.2 row 8).
- **Owner:** product.

## GAP-051 (MISSING REQUIREMENT): Who carries a declined share

- **Spec reference:** F8 Rules ("Bukan tagihanku"); F3 step 9.
- **Raised in:** DATA_MODEL section 8.
- **What is missing:** F8 voids the decliner's entries after the creator is notified, but does not say who then carries that share.
- **Blocks:** the decline flow (P5).
- **Options:**
  - **A.** The share waits: the payer's receivable for it stays until the creator publishes a new version that reallocates it, and reconciliation shows it as awaiting reallocation (DATA_MODEL 5.2 row 9).
  - **B.** Automatic reallocation: a new version splits the share among the remaining participants, who are notified.
- **Recommendation:** A.
- **Owner:** product.

## GAP-052 (MISSING REQUIREMENT): A payer without a paying account at publish

- **Spec reference:** F3 step 5 ("optionally from which of their accounts"); F8 "Bill published: Payer ... credit the paying account".
- **Raised in:** DATA_MODEL section 8.
- **What is missing:** F3 makes the paying account optional, but F8's payer entry needs it. On a multi-payer bill the creator cannot know the other payers' accounts.
- **Blocks:** publishing without a paying account (P5).
- **Options:**
  - **A.** The payer's entry waits until they choose an account or a captured debit supplies it; a Review Inbox task asks for it. Participants' entries post at once (DATA_MODEL 5.2 rows 1 and 10).
  - **B.** Require every payer's account at publish, which changes F3's "optionally" and needs each other payer to act before publishing.
- **Recommendation:** A.
- **Owner:** product.

## GAP-053 (MISSING REQUIREMENT): The debtor withdrawing their own mark

- **Spec reference:** F4 participant view ("Tandai sudah bayar", "Menunggu konfirmasi").
- **Raised in:** DATA_MODEL section 8 and 3.9.
- **What is missing:** F4 lets the payer confirm a marked payment but does not say whether the participant can undo a mistaken mark.
- **Blocks:** the obligation and settlement state machines (P5).
- **Options:**
  - **A.** While the mark awaits confirmation, the debtor can withdraw it; their payment entry is reversed and the status returns to "Belum bayar" (engineering addition in DATA_MODEL 3.9).
  - **B.** Only the payer can reject a mark; the debtor asks the payer or uses "Ajukan koreksi".
- **Recommendation:** A.
- **Owner:** product.

## GAP-054 (MISSING REQUIREMENT): Defaults for privacy, circle and invite settings

- **Spec reference:** F2 privacy settings; F7 invites and Settings.
- **Raised in:** DATA_MODEL section 8.
- **What is missing:** F2 gives a default only for "who can add me to circles" (friends only), and F4 only for the reminder schedule (day 1, 3 and 7). No default is given for: find me by phone, find me by username, who sees my shared insights, the circle default split mode, who can create bills, self-claim by default, and an invite link's or QR code's lifetime and maximum uses.
- **Blocks:** F2 privacy settings (P4); circle creation and invites (F7).
- **Options:**
  - **A.** Product sets each value. Circle and invite values live in remote config (DATA_MODEL `circles`, `circle_invites`), so later changes need no release.
  - **B.** Keep the most private values DATA_MODEL applies (find by phone off, shared insights visible to nobody), keep find by username on, and let engineering propose the circle and invite values for approval.
- **Recommendation:** A before P4; B's privacy values meanwhile.
- **Owner:** product.

## GAP-055 (MISSING REQUIREMENT): New-device trust, PIN reset and account recovery

- **Spec reference:** F9 "App lock and sensitive actions"; F9 "Sessions and recovery".
- **Raised in:** THREAT_MODEL 9.2 item 1 and API section 6 question 1, merged here. It closes the only High residual risk in THREAT_MODEL 9.1 (SIM swap, abuse case 2).
- **What is missing:** F9 calls the 24-hour lock "a defense against SIM swaps", but it fires only on a phone or email change, and a SIM-swap attacker keeps the number. F9 lists approving a new device as a step-up action but does not say what an unapproved device may do, how a forgotten PIN is reset, or how a user with no other trusted device recovers.
- **Blocks:** device approval, PIN reset and recovery (P1).
- **Options:**
  - **A.** A new device becomes trusted after sign-in plus the account's existing Finly PIN, checked by the server, or after approval from a trusted device. Until then it is pending: it opens only the profile, the device list and the approval or recovery screens, and every API 1.3 action is refused. A forgotten PIN is reset from a trusted device; with none left, through a second verified channel (email after a phone sign-in, or the reverse), after which the device stays pending for 24 hours and a 24-hour SecurityLock covers payment-method changes, export and reveals, with notices on every channel. An account with no trusted device and no second channel recovers only through support (GAP-016).
  - **B.** The spec minimum: OTP sign-in, new-device alerts, a lock only after a phone or email change, and pending devices allowed everything except the API 1.3 actions.
  - **C.** No PIN check at sign-in: a pending device gets read-only access to non-sensitive data until a trusted device approves it or a 24-hour hold passes.
- **Recommendation:** A. It replaces the two earlier defaults: API section 6 question 1 (pending devices may do everything except the 1.3 actions) and THREAT_MODEL 9.2 item 1 (A, with C's hold). It adds `pin_reset` and `new_device` lock reasons and a `reveal` scope to `security_locks` (THREAT_MODEL 9.4) and lowers the SIM-swap risk to Medium.
- **Owner:** product.

## GAP-056 (MISSING REQUIREMENT): Sign in with Apple as the only identity

- **Spec reference:** F9 sign-in methods ("One account can link several identities"); F20.
- **Raised in:** API section 6 question 2.
- **What is missing:** Apple notifies the server when a user revokes consent or deletes their Apple account (`consent-revoked`, `account-deleted`; fact ios-06-siwa-private-relay). Finly then unlinks the Apple identity and revokes its sessions (API 1.2). If it was the only identity, the user can no longer sign in, and the spec has no recovery path.
- **Blocks:** the last-identity case of the Apple notification handler (P1).
- **Options:**
  - **A.** Prompt users who have only an Apple identity to link a phone number or email; without one, recovery goes through support (GAP-016, GAP-055).
  - **B.** Require a verified phone number or email on every account, whatever the sign-in method.
  - **C.** Treat losing the only identity as account deletion after a notice, under the F19 rules (GAP-015).
- **Recommendation:** A.
- **Owner:** product.

## GAP-057 (MISSING REQUIREMENT): "Who sees my shared insights" vs a card sent to a chat

- **Spec reference:** F2 privacy settings and Share composer.
- **Raised in:** API section 6 question 3.
- **What is missing:** F2 has a setting "who sees my shared insights" and a composer that sends a card to a chosen friend or circle chat, but does not say which wins when they differ, for example when the setting is the most private value (GAP-054).
- **Blocks:** insight card visibility (`can_view_insight_card` in DATA_MODEL) and its tests.
- **Options:**
  - **A.** A card the user explicitly sends is visible to that thread's members who are not blocked; the setting governs any other exposure.
  - **B.** The setting caps everything: a card sent to a chat is hidden from members the setting excludes.
- **Recommendation:** A (the API and DATA_MODEL default).
- **Owner:** product.

## GAP-058 (MISSING REQUIREMENT): User participants on bills outside circles

- **Spec reference:** F3 step 4 ("Pick a circle ... or friends; add guests"); F8 (publishing posts to each participant's ledger).
- **Raised in:** API section 6 question 4.
- **What is missing:** whether a Finly user who is not the creator's friend can be a participant on a bill outside a circle.
- **Blocks:** the participant picker and publish checks (P5).
- **Options:**
  - **A.** User participants outside a circle must be the creator's friends; anyone else joins as a guest.
  - **B.** Any Finly user the creator can find, with that user's entries posted only after they accept the bill.
- **Recommendation:** A (the API default).
- **Owner:** product.

## GAP-059 (MISSING REQUIREMENT): Circle rights that F7 does not assign

- **Spec reference:** F7 roles, invites and "Simplify debts"; F2 optional circle challenges.
- **Raised in:** API section 6 question 5.
- **What is missing:** F7 names owner, admin and member and lets admins remove members, but does not say who may apply a debt simplification, start a challenge, add members directly, or create invite links and QR codes. Who can create bills is a circle setting (GAP-054).
- **Blocks:** the circle rows of the authorization matrix (API section 5) and their tests.
- **Options:**
  - **A.** Owner and admins apply simplifications (when enabled), add members and create invites; any active member starts a challenge.
  - **B.** Any active member can do all of these; owner and admins only remove members and change settings.
- **Recommendation:** A (the API default).
- **Owner:** product.

## GAP-060 (MISSING REQUIREMENT): Friend QR codes and invite links when "find by username" is off

- **Spec reference:** F2 Friends and privacy settings.
- **Raised in:** API section 6 question 6.
- **What is missing:** friend QR codes and invite links carry the username and use the same lookup as username search. F2 does not say whether a user who turned off "find by username" can still be added that way.
- **Blocks:** the friend QR code and invite link flows (P4).
- **Options:**
  - **A.** No: with "find by username" off, QR codes and links stop working too.
  - **B.** Yes: QR codes and links carry a separate revocable token that works whatever the setting.
- **Recommendation:** A (the API default); B needs one more token type.
- **Owner:** product.

## GAP-061 (MISSING REQUIREMENT): Which pushes respect quiet hours

- **Spec reference:** F4 quiet hours 21:00–08:00; F12 budget alerts "respecting quiet hours"; F9 new-device alerts; F17 (GAP-013).
- **Raised in:** API section 6 question 7.
- **What is missing:** quiet hours are defined only for circle reminders (F4) and budget alerts (F12).
- **Blocks:** push scheduling (P4).
- **Options:**
  - **A.** Security pushes (such as new-device sign-ins) ignore quiet hours; reminders, nudges, budget alerts, capture pushes and recaps respect them; other categories wait for GAP-013.
  - **B.** Quiet hours apply to every push, security pushes included.
- **Recommendation:** A (the API default).
- **Owner:** product.

## GAP-062 (MISSING REQUIREMENT): Session lifetime

- **Spec reference:** F9 "Sessions and recovery".
- **Raised in:** API section 6 question 8.
- **What is missing:** F9 has remote sign-out and an app auto-lock but no session expiry.
- **Blocks:** nothing; changing the value later needs no data change.
- **Options:**
  - **A.** A session expires after 60 days without use (API 1.2); the app lock guards day-to-day use.
  - **B.** Product sets a different idle limit, or an absolute limit that forces a periodic sign-in.
- **Recommendation:** A.
- **Owner:** product.

## GAP-063 (MISSING REQUIREMENT): Android Recents thumbnail

- **Spec reference:** F9 "App lock and sensitive actions".
- **Raised in:** THREAT_MODEL 9.2 item 2.
- **What is missing:** F9 hides app content in the iOS app switcher and uses FLAG_SECURE only on two kinds of Android screens so users can still screenshot bills. On Android the Recents thumbnail still shows the last screen, which can hold amounts or account details.
- **Blocks:** the Android privacy-screen work (P1).
- **Options:**
  - **A.** F9 as written.
  - **B.** Also hide the Recents thumbnail app-wide on Android 13 (API 33) and later with `setRecentsScreenshotEnabled(false)`, which affects only the thumbnail, so screenshots still work (fact android-18-biometric-flag-secure).
- **Recommendation:** B.
- **Owner:** product.

## GAP-064 (MISSING REQUIREMENT): Warning for newly added or newly granted payment methods

- **Spec reference:** F6 ("Rekening pembayar berubah" for 72 hours); F4 receiving methods per bill.
- **Raised in:** THREAT_MODEL 9.2 item 3 (abuse case 3).
- **What is missing:** F6's warning covers a changed account number or holder name, not a method newly added or newly granted to a bill or circle while the viewer has open obligations to its owner. Such a method can redirect payments just as well.
- **Blocks:** the payment-method change and acknowledgement tests (P5).
- **Options:**
  - **A.** Apply the same 72-hour warning and acknowledgement to such methods, and send affected participants an in-app notification with a neutral push (M-063).
  - **B.** F6 as written.
  - **C.** A, plus a history that shows the owner who revealed each method and when.
- **Recommendation:** A.
- **Owner:** product.

## GAP-065 (CONFLICT): Can an auto-match confirm a payment by itself?

- **Spec reference:** F1.7 settlement match; F4 payer and participant views.
- **Raised in:** ARCHITECTURE 4.4.
- **What is contradictory:** F1.7 says a settlement match "produces the suggestion 'Tandai sudah diterima?'", and the F4 payer view shows it as a banner ending in "Konfirmasi?". The F4 participant view says the status stays "Menunggu konfirmasi" "until the payer confirms or an auto-match confirms it", which reads as confirmation without the payer. The two prompts also differ in wording.
- **Blocks:** the settlement-match flow (P5); M-032.
- **Options:**
  - **A.** Every match is a suggestion the payer confirms with one tap, using the F4 banner text; "an auto-match confirms it" means the accepted suggestion (ARCHITECTURE 4.4, M-032).
  - **B.** A match confirms by itself when strict conditions hold (the participant already marked it paid, the amount is exact, the source is verified), with a notice and an undo for the payer.
  - **C.** B as a per-user opt-in, off by default.
- **Recommendation:** A.
- **Owner:** product.

## GAP-066 (MISSING REQUIREMENT): Forgiving simplified and personal-debt obligations

- **Spec reference:** F4 "Traktir"; F8 Traktir rows; F7 "Simplify debts"; F16 (GAP-012).
- **Raised in:** review of DATA_MODEL 5.2 and 5.3.
- **What is missing:** F8 records Traktir on the participant's side by reversing their own share of a bill. A simplified obligation (F7, ADR-035) replaces several bill obligations and can link two people who never shared a bill, and a personal debt (F16) has no bill, so there is no share to reverse. F4 also places Traktir in a bill's payer view, while simplified obligations belong to the circle.
- **Blocks:** Traktir on `simplified` and `personal_debt` obligations (API `forgive`; DATA_MODEL 5.2 rows 5 and 6, 5.3).
- **Options:**
  - **A.** Traktir applies only to bill obligations. Simplified obligations cannot be forgiven, and a personal debt can be forgiven only by a Finly user who is its creditor (DATA_MODEL 5.3), until F16 is restored.
  - **B.** Allow it on every obligation; when there is no bill share, the debtor's side is recorded as income "Hadiah" (F11).
  - **C.** Allow it on every obligation; when there is no bill share, the debtor's side moves to a system account that is never income or spending.
- **Recommendation:** A.
- **Owner:** product.

## GAP-067 (MISSING REQUIREMENT): Blocks inside shared circle threads

- **Spec reference:** F2 acceptance ("Blocked users cannot message the blocker, see their shared insights, or add them to circles"); F7.
- **Raised in:** review of API 3.4 and the DATA_MODEL `thread` policy.
- **What is missing:** what a block does when both users are already members of one circle, whose thread, bills and balances they share.
- **Blocks:** the `thread` policy, realtime delivery rules (API 3.4) and the F2 blocked-user tests (P4).
- **Options:**
  - **A.** Blocks act on direct threads, insights and circle adds only; in a shared circle thread both still see each other's messages, and the blocker can leave the circle (current API 3.4 and DATA_MODEL `thread` policy).
  - **B.** In shared circle threads the server also withholds the blocked user's messages and reactions from the blocker; bill cards, system events and obligations stay visible to both, because they carry money owed.
- **Recommendation:** B, because F2 does not limit "cannot message the blocker" to direct threads; A applies until answered.
- **Owner:** product.

## GAP-068 (MISSING REQUIREMENT): "Streaks" in savings insights

- **Spec reference:** F2 savings insights ("goal progress; streaks").
- **Raised in:** `tasks/todo/P6-planning-reports.md`, proposed gap P6-Q1.
- **What is missing:** F2 lists streaks among the insight figures without defining them.
- **Blocks:** T-P6-034 only; the monthly insight omits `streaks` until answered.
- **Options:**
  - **A.** Consecutive months in which spending was lower than the month before.
  - **B.** Consecutive weeks with at least one confirmed transaction.
  - **C.** Drop streaks from v1.
- **Recommendation:** A, because it measures F2's own promise and comes from the report aggregates.
- **Owner:** product.

## GAP-069 (MISSING REQUIREMENT): How budget rollover accumulates

- **Spec reference:** F12 ("Rollover per budget: none (default), carry over the surplus, or carry over the overspend").
- **Raised in:** `tasks/todo/P6-planning-reports.md`, proposed gap P6-Q2.
- **What is missing:** whether a carried amount carries on into later periods.
- **Blocks:** nothing; T-P6-017 and T-P6-018 apply option B.
- **Options:**
  - **A.** Carry only the previous period's remainder, measured against its base amount.
  - **B.** Carry the previous period's remainder measured against its effective amount, so the "remaining" shown at period end is what moves forward; the chain restarts when the amount, start day or rollover setting changes.
- **Recommendation:** B.
- **Owner:** product.

## GAP-070 (MISSING REQUIREMENT): Inputs to "Aman dibelanjakan hari ini"

- **Spec reference:** F12 ("remaining budget minus bills and recurring payments due before the period ends, divided by the days left"); F8.
- **Raised in:** `tasks/todo/P6-planning-reports.md`, proposed gap P6-Q3.
- **What is missing:** which budget and which "bills" count. Split-bill shares and card purchases already count as spending when posted (F8), so subtracting them again counts them twice.
- **Blocks:** nothing; T-P6-020 applies option A.
- **Options:**
  - **A.** Use the overall budget only; subtract only expenses not yet in the ledger (pending recurring expense occurrences due before the period ends); divide by the days left including today; round down to whole rupiah; without an overall budget, ask the user to create one.
  - **B.** As A, and also subtract open Utang obligations due before the period ends (a cash view that counts those shares twice).
  - **C.** As A, but without an overall budget use the sum of the category budgets.
- **Recommendation:** A.
- **Owner:** product.

## GAP-071 (MISSING REQUIREMENT): Goal on-track status

- **Spec reference:** F13 ("the suggested monthly amount and an on-track status").
- **Raised in:** `tasks/todo/P6-planning-reports.md`, proposed gap P6-Q4.
- **What is missing:** the definition of "on track".
- **Blocks:** nothing; T-P6-025 applies option A.
- **Options:**
  - **A.** On track when progress is at least the target times the share of time elapsed between goal creation and the target date.
  - **B.** On track when the last full month added at least the suggested monthly amount.
- **Recommendation:** A.
- **Owner:** product.

## GAP-072 (MISSING REQUIREMENT): Circle challenge baseline

- **Spec reference:** F2 ("scored as percent improvement against each person's own baseline").
- **Raised in:** `tasks/todo/P6-planning-reports.md`, proposed gap P6-Q5.
- **What is missing:** the baseline period.
- **Blocks:** nothing; T-P6-041 applies option A.
- **Options:**
  - **A.** The same number of days immediately before the challenge starts, compared as average daily spending.
  - **B.** The previous calendar month.
  - **C.** The average of the last three complete months.
- **Recommendation:** A, which works for any challenge length.
- **Owner:** product.

# Legal (Indonesian counsel)

## GAP-008 (MISSING REQUIREMENT): §11 licensing and legal

- **Spec reference:** §11 (missing); §1 Non-custodial; F5 Level 3; F9 minimum age.
- **What is missing:** §11 is referenced for licensing boundaries, the minimum age and legal approval of fund-handling flows. The terms of service, privacy policy and licence policy for dependencies and models are unknown.
- **Blocks:** launch (P8); the F9 age gate; F5 Level 3; model licence approval.
- **Options:**
  - **A.** Restore §11.
  - **B.** Commission Indonesian counsel to draft it from facts LEG-01 to LEG-07.
- **Recommendation:** A, and engage counsel now in parallel.
- **Owner:** legal.

## GAP-031 (MISSING REQUIREMENT): Flip logo use on "Buka Flip"

- **Spec reference:** F5 Level 1; F5 bank registry logos.
- **What is missing:** permission. Flip's brand guideline PDF is image-only and states no terms for third-party apps (fact brand-guidelines).
- **Blocks:** the Flip logo in the UI.
- **Options:**
  - **A.** Review the PDF and ask Flip for approval.
  - **B.** A neutral text button without a logo.
- **Recommendation:** B until A succeeds.
- **Owner:** legal.

## GAP-032 (MISSING REQUIREMENT): PSE Lingkup Privat registration

- **Spec reference:** §1; §4 hosting.
- **What is missing:** timing. PP 71/2019 and PM Kominfo 5/2020 require private PSEs to register through OSS before the system is used; the scope covers financial transaction services, chat and personal data processing (fact LEG-05).
- **Blocks:** external beta and launch.
- **Options:**
  - **A.** Register before any external beta.
  - **B.** Register before public launch.
- **Recommendation:** A.
- **Owner:** legal.

## GAP-033 (MISSING REQUIREMENT): Permenkomdigi 9/2026 self-assessment and published minimum age

- **Spec reference:** F9 minimum age; §11.
- **What is missing:** the regulation's status. Komdigi's JDIH lists it as in force since 6 Mar 2026 while the PDF is still headed "RANCANGAN". If it is in force, the self-assessment was due about 6 Jun 2026 and may have passed, and every PSE must publish the minimum age of children who may use its products (fact LEG-04, conflict Q12).
- **Blocks:** launch; store listing text.
- **Options:**
  - **A.** Counsel confirms the status urgently, then files.
  - **B.** File now on a precautionary basis.
- **Recommendation:** A this week, and publish "minimal 18 tahun" now.
- **Owner:** legal.

## GAP-034 (MISSING REQUIREMENT): Age gate method and contracting age

- **Spec reference:** F9 "Minimum age 18 by default (Section 11)".
- **What is missing:** how age is established. Whether a civil contracting age of 21 (KUHPerdata) matters for the terms of service is unverified (fact LEG-04).
- **Blocks:** the F9 onboarding step (`users.date_of_birth`) and the terms of service.
- **Options:**
  - **A.** Collect date of birth and block under-18s.
  - **B.** A self-declaration checkbox.
  - **C.** Use 21 for terms validity.
- **Recommendation:** A, with counsel's answer on 21.
- **Owner:** legal.

## GAP-035 (MISSING REQUIREMENT): DPIA and Data Protection Officer

- **Spec reference:** §1 Privacy first.
- **What is missing:** the DPO appointment and the DPIA. UU PDP Pasal 34 requires a DPIA for processing specific personal data, and Pasal 53(1)(c) requires a DPO when core activities are large-scale processing of specific data; 3x24-hour rights and breach workflows are also needed (fact LEG-01).
- **Blocks:** external beta and launch.
- **Options:**
  - **A.** Appoint an internal DPO.
  - **B.** Use an external DPO service.
- **Recommendation:** appoint now (A or B); draft the DPIA alongside `docs/THREAT_MODEL.md` and finish it before external beta.
- **Owner:** legal.

## GAP-036 (MISSING REQUIREMENT): PP 33/2026 status and breach-notice recipient

- **Spec reference:** §1.
- **What is missing:** PP 33/2026 is unverified (secondary sources report it in force from 16 Jan 2027), and the PDP agency that receives breach notices does not exist yet (facts LEG-02, LEG-03).
- **Blocks:** the breach runbook and the DPIA format (P8).
- **Options:**
  - **A.** Counsel obtains the official LN 2026 No. 88 text.
  - **B.** Plan on UU PDP alone until then.
- **Recommendation:** both. The breach runbook names "Badan/Lembaga PDP, or Komdigi (Ditjen Pengawasan Ruang Digital) until it exists".
- **Owner:** legal.

## GAP-037 (MISSING REQUIREMENT): Cross-border transfer basis per processor

- **Spec reference:** §4 hosting, Push, Observability and analytics; F9 sign-in.
- **What is missing:** a transfer basis for each foreign processor. The plan uses Google (FCM, Google sign-in), Apple (APNs, Sign in with Apple), Sentry, an OTP and WhatsApp vendor, EAS and possibly an analytics vendor. The research treats Google Firebase, Twilio and Meta as US processors; where the others process data is unverified (facts MOB-20, INF-03, conflicts Q5, Q7). UU PDP Pasal 56 sets the bases (fact LEG-01).
- **Blocks:** enabling each foreign processor in production (P8).
- **Options:**
  - **A.** Rely on user consent.
  - **B.** Rely on adequacy or binding contracts under Pasal 56.
  - **C.** Minimize: use in-country alternatives where they exist.
- **Recommendation:** keep a transfer register now; counsel picks the basis per processor; payloads stay free of financial data (ADR-041, ADR-046).
- **Owner:** legal.

## GAP-038 (MISSING REQUIREMENT): OJK and BI licensing opinion

- **Spec reference:** §1 Non-custodial; F5.
- **What is missing:** a legal opinion. A non-custodial PFM and split-bill app appears to fall outside OJK ITSK, PAJK and PKA and outside BI PJP licensing, but the POJK 3/2024 catch-all leaves doubt and later amendments to PBI 22/23/PBI/2020 were not checked. These readings are interpretations, not legal opinions (facts LEG-06, LEG-07).
- **Blocks:** launch; any Level 2 or Level 3 work.
- **Options:**
  - **A.** A written legal opinion.
  - **B.** An OJK or BI consultation.
- **Recommendation:** A before external beta, listing the features that would trigger reassessment.
- **Owner:** legal.

## GAP-039 (CONFLICT): App Store 3.2.1(viii) for money-management apps

- **Spec reference:** §2 (native iOS app); F10–F14.
- **What is contradictory:** Apple says financial trading, investing or money-management apps should be submitted by the financial institution and licensed (fact STORE-02). Finly is neither.
- **Blocks:** iOS App Store submission.
- **Options:**
  - **A.** Counsel review, then position Finly to App Review as expense tracking and bill splitting that holds and moves no money: in the review notes (fact STORE-02), and in a pre-submission inquiry if Apple offers one (unverified).
  - **B.** Launch iOS later; web and PWA first.
- **Recommendation:** A, before the first external TestFlight.
- **Owner:** legal.

## GAP-040 (MISSING REQUIREMENT): PT entity and organization store accounts with D-U-N-S

- **Spec reference:** release; F9 WhatsApp OTP.
- **What is missing:** the legal entity. Play requires an organization account, which needs a D-U-N-S number, for financial products and services (fact STORE-01). Apple 5.1.1(ix) expects apps in regulated financial fields to be submitted by a legal entity (fact ios-05-guideline-4-8). The PT also owns the WhatsApp Business Account (fact OTP-01), the PSE registration and any Flip KYB.
- **Blocks:** store publishing, OTP sender registration, PSE registration.
- **Options:**
  - **A.** Use an existing PT.
  - **B.** Incorporate a new PT.
- **Recommendation:** confirm the PT now, then apply for the D-U-N-S number and both organization accounts immediately.
- **Owner:** legal.

## GAP-042 (MISSING REQUIREMENT): Dependency licence review

- **Spec reference:** §0.7.
- **What is missing:** a licence answer for two dependencies. The official Unleash Docker image: the v8.0.0 release notes say Apache 2.0, while a PR review comment says AGPL-v3 (fact S4-24). mailauth: MIT-style text without the notice-retention clause, which GitHub reports as NOASSERTION (fact LIB-01).
- **Blocks:** Unleash and mailauth in production.
- **Options:**
  - **A.** Counsel review, recorded in the dependency register.
  - **B.** Replace the ambiguous dependencies.
- **Recommendation:** A, before staging.
- **Owner:** legal.

# Partnerships

## GAP-026 (MISSING REQUIREMENT): BI-FAST Request for Payment as a future route

- **Spec reference:** F5 Level 3.
- **What is missing:** a position. Bank Indonesia says BI-FAST Request for Payment can be used for split bills, but only BI-FAST participants can initiate it (fact bi-fast-fee-limit).
- **Blocks:** nothing in v1.
- **Options:**
  - **A.** Record it as a possible future partner route and build nothing.
  - **B.** Start partner exploration now.
- **Recommendation:** A.
- **Owner:** partnership.

## GAP-028 (CONFLICT): Flip "Request Money" (Minta Uang) may be retired

- **Spec reference:** F5 Known facts and Level 1; F6; §5 PaymentMethod kind `flip_request_link`.
- **What is contradictory:** F5 says Flip offers Request Money links, and F6 validates them against Flip's verified domains. On 2026-09-28 every Flip help article on "Minta Uang" returned "not found", no primary source gives the link domain, and news coverage describes the payers as Flip users (facts flip-minta-uang-feature, flip-minta-uang-domain, conflict C1).
- **Blocks:** the F6 Flip link method; the F5 path where "Buka Flip" opens a saved link.
- **Options:**
  - **A.** Ask Flip in writing whether the feature exists, its link domain and who can pay.
  - **B.** Remove the `flip_request_link` kind from v1.
  - **C.** Keep it behind a default-off flag (ADR-038).
- **Recommendation:** A and C.
- **Owner:** partnership.

## GAP-029 (CONFLICT): Opening Flip on iOS and Level 2 pre-fill

- **Spec reference:** F5 Level 1 and Level 2; §3.5.
- **What is contradictory:** F5 expects "Buka Flip" to open Flip when it is installed. Flip publishes no URL scheme, so an iOS app can neither detect nor open an installed Flip; flip.id universal-link paths are undocumented for third parties and take no bank, account or amount parameters (facts flip-deeplink, flip-ios-appstore-id, conflict C2).
- **Blocks:** F5 Level 2; iOS "Buka Flip" opening the app.
- **Options:**
  - **A.** Ask Flip whether third parties may use its universal links and whether pre-fill is planned.
  - **B.** iOS always opens the App Store link (`https://apps.apple.com/app/id1439301290`).
- **Recommendation:** A, with B until Flip says yes in writing (ADR-037).
- **Owner:** partnership.

## GAP-030 (MISSING REQUIREMENT): Flip for Business for "Nama terverifikasi"

- **Spec reference:** F5 Level 3.
- **What is missing:** Flip's terms. Unknown: whether Bank Account Inquiry may be used without disbursement, its cost per inquiry, whether a signed agreement (PKS) is needed, and whether Finly would pass KYB. Known: it needs a PT, sandbox and UAT, a production deposit and static IPs (facts flip-business-apis, flip-business-onboarding, conflict Q3).
- **Blocks:** the "Nama terverifikasi" badge.
- **Options:**
  - **A.** Pursue it after the PT exists.
  - **B.** Skip Level 3 in v1.
- **Recommendation:** B, and open the conversation with Flip.
- **Owner:** partnership.

# Engineering (applied as ADRs)

## GAP-043 (MISSING REQUIREMENT): OTP vendor, WhatsApp Business Account and sender IDs

- **Spec reference:** F9 Sign-in methods.
- **What is missing:** a vendor. Data location, BSP status and processor terms of the candidates are unverified; alphanumeric sender-ID registration takes 3–4 weeks (facts OTP-01, OTP-02).
- **Blocks:** real OTP in staging and production.
- **Options:**
  - **A.** A local vendor after due diligence.
  - **B.** Twilio Verify with Finly's own WhatsApp sender.
- **Recommendation:** shortlist and due diligence in P1; the mock stays until a vendor is chosen.
- **Resolution:** Applied as ADR-045 (an `OtpProvider` interface with a mock). The vendor's processor terms also go through GAP-037.
- **Owner:** engineering.

## GAP-047 (CONFLICT): F10 account types missing from §5 subtypes

- **Spec reference:** §5 Ledger; F10.
- **What is contradictory:** F10 lists prepaid e-money cards, investments held elsewhere and loans; §5 has no subtypes for them.
- **Blocks:** nothing.
- **Options:**
  - **A.** Add subtypes.
  - **B.** Map them onto existing subtypes.
- **Recommendation:** A.
- **Resolution:** Applied as ADR-009. No product action needed.
- **Owner:** engineering.

## GAP-048 (CONFLICT): Monthly aggregates vs pay-cycle periods

- **Spec reference:** F14; F12.
- **What is contradictory:** F14 says reports read per-user monthly aggregates, but F12 and F14 periods can start on any day.
- **Blocks:** nothing.
- **Options:**
  - **A.** Daily aggregates summed per period.
  - **B.** Monthly aggregates plus line scans for partial months.
- **Recommendation:** A.
- **Resolution:** Applied as ADR-010. No product action needed.
- **Owner:** engineering.
