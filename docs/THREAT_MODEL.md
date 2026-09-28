# Finly threat model

Status: Draft for approval (2026-09-28)

**Scope.** This is the §0.1 `docs/THREAT_MODEL.md` for the system described in [ARCHITECTURE.md](ARCHITECTURE.md) and [DATA_MODEL.md](DATA_MODEL.md). It covers §1 to §6, F1 to F14, F15 up to where the spec text stops, and F16 to F21 only at the depth of their §2 scope lines and cross-references (guests in F3, F4 and F6; DataExportJob and DeletionRequest in §5; the admin console in §4 and F1). Sections missing from the spec will change this model when they are restored: §7 (split and multi-payer settlement rules, GAP-002, GAP-003), §8 (models, receipt pipeline, AI parsing fallback and classifier, GAP-004 to GAP-007; model threats are treated only at the service boundary), §11 (licensing and legal, including lawful bases and the age gate, GAP-008), §12 (availability, backup and performance targets, GAP-009) and §17 (source priorities, GAP-010). Compliance statements use only facts in [VERIFIED_FACTS.md](research/VERIFIED_FACTS.md), cited by id; anything else is marked unverified and points to GAP-008. Mitigations are defined here as M-NNN (section 7) and are the ids that tasks and other documents cite. Decisions are in [DECISIONS.md](DECISIONS.md), gaps in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md), endpoint and credential formats in API.md. Proposals and deviations from the planning brief are in section 9.

**Contents**

1. [Method, scales and assumptions](#1-method-scales-and-assumptions)
2. [Assets, actors and trust boundaries](#2-assets-actors-and-trust-boundaries)
3. [Data-flow diagram](#3-data-flow-diagram)
4. [STRIDE analysis](#4-stride-analysis)
5. [Privacy threats and UU 27/2022](#5-privacy-threats-and-uu-272022)
6. [Abuse cases](#6-abuse-cases)
7. [Mitigation catalogue](#7-mitigation-catalogue)
8. [Security testing plan](#8-security-testing-plan)
9. [Residual risks, proposals and deviations](#9-residual-risks-proposals-and-deviations)

---

## 1. Method, scales and assumptions

- **Method.** STRIDE per trust boundary (section 4.1) and per component for threats that do not cross a boundary (section 4.2); LINDDUN-style privacy analysis (section 5); Finly-specific abuse cases (section 6). Every threat row names the mitigations that address it and the residual risk after them.
- **Likelihood (L)**: `L` needs rare conditions or insider access; `M` plausible for a motivated attacker; `H` expected at consumer scale. Ratings are engineering judgement; no incidence statistics are claimed.
- **Impact (I)**: `L` nuisance or one user's own records; `M` one user's financial data disclosed, or money misdirected in a single case; `H` many users affected, money misdirected at scale, or specific personal data disclosed broadly (a UU 27/2022 breach, fact LEG-01).
- **Residual risk** after the listed mitigations: Low, Medium or High. High items are listed in 9.1 with an owner.
- **Local labels.** A1 to A14 (assets), TA1 to TA12 (threat actors) and TB1 to TB11 (trust boundaries) are used only inside this document. M-NNN ids are stable and never renumbered.

**Assumptions and out of scope**

- Platform keystores, the Android and iOS permission models and the AWS services behave as documented. A rooted or jailbroken phone is outside Finly's control; Finly treats it as a risk signal, never as a gate (ADR-045).
- Banks, e-wallets, Flip and the user's mailbox are outside Finly. Finly never connects to them and never asks for their credentials (§3.6, ADR-037).
- Social engineering outside the app (someone persuading a friend on WhatsApp to pay another account) is in scope only through the warnings Finly shows.
- Volumetric DDoS beyond the WAF and the managed edge is accepted.
- Money never passes through Finly (§1 Non-custodial). The worst money outcome Finly can cause is showing a wrong account or amount that a user then pays in their own bank app, so asset A14 is modelled explicitly.

---

## 2. Assets, actors and trust boundaries

### 2.1 Assets

Classes follow DATA_MODEL 1.10 (`public`, `internal`, `personal`, `specific`). This document adds the handling label **secret** for credentials and key material, which DATA_MODEL classes as `internal`: never logged, stored only hashed or encrypted, and rotated on suspicion. Properties: C confidentiality, I integrity, A availability.

| Id | Asset | Where it lives | Class | Protect |
|---|---|---|---|---|
| A1 | Payment details: account numbers, e-wallet ids, holder names, QRIS images, settlement destination snapshots | `payment_methods`, `payment_method_change_logs`, `settlements`, S3 | specific | C, I |
| A2 | Ledger and derived figures: entries, lines, balances, daily aggregates, recaps, insights, budgets, goals | PostgreSQL, mobile cache | specific | I, C |
| A3 | Capture data: raw notification text (phone only), raw email, screenshots and statement rows (server, 7 days by default), candidates, fingerprints | Android capture queue, S3, `capture_events`, `parsed_candidates` | specific | C, I |
| A4 | Bills, receipt images, shares, obligations, settlements, proofs | PostgreSQL, S3 | specific | I, C |
| A5 | Identity and contact data: phone numbers, emails, names, usernames, avatars, date of birth if collected (GAP-034), guest names and phones, discovery hashes | identity tables, `bill_participants`, `phone_lookup_hashes` | personal | C |
| A6 | Social content: messages, reactions, message images, insight cards | social tables, S3 | personal, handled as specific (DATA_MODEL 1.10) | C |
| A7 | Credentials: access and refresh tokens, PIN verifier, step-up device secret, capture upload credential, OTP codes, guest and invite tokens, inbound address local parts, staff sessions | secure storage, identity tables, Valkey | internal, secret | C, I |
| A8 | Key material: KMS keys, wrapped data keys, blind-index, fingerprint and discovery keys, registry signing key, VAPID and provider secrets | KMS, Secrets Manager, `data_keys` | internal, secret | C, I, A |
| A9 | Source registry, parser templates, conformance corpus, feature flags and remote config | registry tables, S3, Unleash, app cache | public, internal | I, A |
| A10 | Accountability records: consent records, audit logs, data subject requests, abuse reports, deletion log | PostgreSQL, S3 | personal | I, A |
| A11 | Availability and cost: API, capture pipeline, queues, OTP send budget | all services | n/a | A |
| A12 | Device-local stores: SQLCipher cache, outbox, drafts, capture queue, App Group inbox | the phone | specific | C, I |
| A13 | Exports and backups: privacy exports, report CSVs, RDS backups | S3, RDS | specific | C |
| A14 | Correctness of payment instructions: the account, holder and amount a payer is shown and copies | derived from A1 and A4 | specific | I |

### 2.2 Legitimate actors

| Actor | Trust | Reaches |
|---|---|---|
| User | Authenticated; trusted only for their own records | Own records; shared objects through membership and roles |
| Friend | Authenticated; nothing unless granted | Public profile; payment methods granted to `all_friends` or to them; insights per `insights_audience` |
| Circle member (owner, admin, member) | Membership and role (F7) | Circle bills, balances, chat, methods granted to the circle; admin actions by role |
| Bill creator, payer, participant | Per-bill roles (F4) | The projection for their roles on that bill |
| Guest | Bearer token for one bill participant (ADR-043) | That participant's share and breakdown, methods granted to that bill |
| Staff: support, compliance, parser_ops, admin | SSO with MFA, least privilege (ADR-051) | Admin workflows; a user's records only through a reasoned, time-limited, audited grant |
| Finly services | Workload identity and database roles (ADR-012) | Per role: `finly_app`, `finly_worker`, `finly_admin_ro`, `finly_admin_rw`, `finly_migrator` |
| Processors: FCM, APNs, Web Push, OTP vendor, Google, Apple, Sentry, SES | Contractual; untrusted with content | Minimal payloads (M-066) |

### 2.3 Threat actors

| Id | Actor | Capability | Goal | Abuse cases |
|---|---|---|---|---|
| TA1 | Account-takeover attacker | Phishes OTPs, steals tokens through malware or XSS | Read finances, redirect payments | 2, 3 |
| TA2 | SIM-swap attacker | Controls the victim's phone number | Sign in with phone OTP as the victim | 2 |
| TA3 | Malicious circle member | Legitimate member of a circle | Harvest account numbers, spam, fake payment proofs, unfair bills | 10, 14, 15 |
| TA4 | Fraudulent payer | Legitimate creditor on open obligations | Swap the receiving account to a mule or third party | 3 |
| TA5 | Spammer or fraud operator at scale | Scripts, many accounts, number ranges | SMS pumping revenue, spam, enumeration | 1, 5, 10 |
| TA6 | Compromised or lost device | Malware, rooted OS, stolen unlocked phone | Read local data, screens, clipboard | 12 |
| TA7 | Malicious email sender | Sends mail to inbound addresses, spoofs `From` | Plant fake transactions, phish | 7 |
| TA8 | Poisoned-content author | Controls text in notifications, emails, receipts, chat | Injection into parsers, renderers or models | 6 |
| TA9 | Supply-chain attacker | Compromised dependency, build, template or registry release | Code execution, capture beyond the allowlist | 9 |
| TA10 | Malicious or compromised staff | Admin console access | Browse user data, publish bad templates, flip flags | 13 |
| TA11 | Internet attacker | Anonymous requests and bots | Scrape guest links, enumerate, exploit web bugs, DoS | 4, 5 |
| TA12 | Fake app on the device | An installed app that posts notifications | Plant transactions or fake incoming transfers | 8 |

### 2.4 Trust boundaries

| Id | Boundary | What crosses it | Main mitigations |
|---|---|---|---|
| TB1 | Other apps to the Finly notification listener (Android system) | Posting package, notification text | M-035 to M-039 |
| TB2 | User's phone to the Finly API | REST, Socket.IO, capture batches, uploads, registry download | M-006, M-015, M-017, M-040 |
| TB3 | Browser (web app, PWA, guest page) to the Finly API | Web session, guest token | M-025, M-048, M-090 |
| TB4 | Staff workstation to `/admin/v1` | Staff token, registry releases, workflow actions | M-016, M-044, M-084 |
| TB5 | Internet mail to SES to `services/inbound-email` | Forwarded and spoofed mail | M-045, M-046 |
| TB6 | Services to the data tier | Queries under RLS roles, objects, key unwrapping | M-018, M-074, M-075 |
| TB7 | Worker to and from the ML service | Images and text out, model output in | M-049, M-051 |
| TB8 | Finly to third-party processors | Push payloads, OTP requests, sign-in, error events | M-063, M-064, M-066 |
| TB9 | Supply chain to production | Dependencies, builds, app binaries, templates, flags | M-043, M-080, M-081, M-083 |
| TB10 | User to user (logical, enforced by authorization) | Shared bills, circles, grants, messages, insight cards | M-017, M-019, M-024 |
| TB11 | Finly and other apps on the same phone | Share sheet, App Intent, deep links, clipboard, payment handoff | M-053, M-069, M-070, M-071 |

---

## 3. Data-flow diagram

Zones are trust zones; every labelled edge that leaves a zone crosses the named trust boundary. TB10 is logical (inside the services, between users) and is shown as a note.

```mermaid
flowchart LR
  subgraph Z1["Zone 1: user's phone, untrusted"]
    other["Other apps<br/>bank, e-wallet, any app"]
    nls["notification-capture listener<br/>Kotlin, allowlist first"]
    cq[("Capture queue<br/>AES-GCM, Keystore key")]
    app["Finly app<br/>React Native"]
    lc[("SQLCipher cache, outbox")]
    ext["Share extension and App Intent"]
    agi[("App Group inbox")]
    payapps["Flip, bank and e-wallet apps"]
  end
  subgraph Z2["Zone 2: browsers, untrusted"]
    web["Web app and PWA"]
    gp["Guest bill page"]
  end
  subgraph Z3["Zone 3: staff workstation"]
    adm["Admin console"]
  end
  subgraph Z4["Zone 4: internet mail, untrusted"]
    snd["Bank senders and anyone else"]
    mb["User mailbox, forwarding filter"]
  end
  subgraph Z5["Zone 5: Finly edge, AWS ap-southeast-3"]
    gw["CloudFront, WAF, load balancer"]
    ses["SES receiving"]
  end
  subgraph Z6["Zone 6: Finly services, private subnets"]
    api["services/api<br/>REST, realtime, outbox relay"]
    wrk["services/worker"]
    ie["services/inbound-email"]
    unl["Unleash"]
    tb10["TB10 user to user:<br/>policies and RLS decide<br/>what one user sees of another"]
  end
  subgraph Z7["Zone 7: ML, isolated, output untrusted"]
    ml["services/ml"]
  end
  subgraph Z8["Zone 8: data tier"]
    pg[("PostgreSQL with RLS")]
    vk[("Valkey")]
    s3[("S3, SSE-KMS")]
    kms["KMS and Secrets Manager"]
  end
  subgraph Z9["Zone 9: processors, may be outside Indonesia"]
    push["FCM, APNs, Web Push"]
    otp["OTP provider"]
    idp["Google, Apple, staff OIDC"]
    sen["Sentry"]
  end
  subgraph Z10["Zone 10: supply chain"]
    pkg["Package registries"]
    ci["CI and EAS builds"]
  end

  other -->|"TB1 package and text"| nls
  nls --> cq
  cq --> app
  ext -->|"TB11 shared items"| agi
  agi --> app
  app --> lc
  app -->|"TB11 open app, clipboard"| payapps
  nls -->|"TB2 captures batch and listener health, capture credential"| gw
  app -->|"TB2 REST and Socket.IO over TLS"| gw
  web -->|"TB3 web session"| gw
  gp -->|"TB3 guest token in header"| gw
  adm -->|"TB4 staff token"| gw
  snd --> mb
  mb -->|"TB5 forwarded mail"| ses
  snd -.->|"TB5 direct or spoofed mail"| ses
  gw --> api
  ses -->|"raw MIME"| s3
  ses -->|"receipt notice"| ie
  api -->|"TB6 SET LOCAL app.user_id"| pg
  wrk -->|"TB6"| pg
  ie -->|"TB6"| pg
  api --> vk
  wrk --> vk
  api --> s3
  wrk --> s3
  api -->|"TB6 unwrap data keys"| kms
  wrk --> kms
  api --> unl
  wrk -->|"TB7 images and text"| ml
  ml -->|"TB7 untrusted output"| wrk
  wrk -->|"TB8 neutral payloads"| push
  api -->|"TB8 phone and code"| otp
  api -->|"TB8 token verification"| idp
  adm -->|"TB8 SSO with MFA"| idp
  api -->|"TB8 scrubbed errors"| sen
  app -->|"TB8 scrubbed errors"| sen
  pkg -->|"TB9 dependencies"| ci
  ci -->|"TB9 images"| api
  ci -->|"TB9 app builds through stores"| app
  api -->|"TB2 signed registry release"| app
```

---

## 4. STRIDE analysis

Columns: STRIDE category, threat, affected assets, likelihood / impact, mitigations, residual risk.

### 4.1 Per trust boundary

**TB1 Other apps to the notification listener (Android)**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | A fake or repackaged app posts a notification that looks like a bank's, to plant a transaction or a fake incoming transfer | A2, A4, A14 | M / M | M-035, M-036, M-037, M-032 | Medium until M-037 is proven in P2; damage stays in the victim's own Review Inbox and suggestions |
| T | A bank changes its wording or an OEM truncates text, so a template extracts a wrong amount or direction | A2 | H / M | M-041, M-044, M-034, M-073 | Low: corpus gate, kill switch, balance check |
| R | The user cannot tell where an automatic record came from | A2 | M / L | M-033 | Low |
| I | Notifications from non-allowlisted apps (chats, other apps' OTPs) are read beyond the package, stored, logged or sent | A5, A6 | L / H | M-035, M-036, M-039 | Low: instrumentation test (F1 acceptance) |
| I | An allowlisted app posts OTPs or promotions that land in the queue and the Review Inbox | A3, A7 | H / M | M-038, M-039; Android 15 and later withhold OTP content from untrusted listeners (fact android-11-sensitive-notifications) | Medium on Android 14 and lower until drop rules are built from real samples (GAP-045). Other texts no template matches, such as login alerts, still reach the Review Inbox as unknown formats (F1.4), with raw text kept on the phone (M-039) |
| D | Notification floods, very long texts or a slow template stall the listener | A11 | L / M | M-042, M-073 | Low |
| E | A template executes code or escapes the interpreter | A12 | L / H | M-042, M-043 | Low: templates are data |

**TB2 User's phone to the Finly API**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | A stolen access, refresh or capture token is replayed from another device | A7 | M / H | M-006, M-012, M-007, M-040, M-089 | Medium: all three are bearer tokens; the `installationId` check on refresh and the capture token's `did` claim (API 1.2) do not prove possession |
| S | SIM swap or OTP phishing gives an attacker a session as the victim | A1, A2, A14 | M / H | M-001, M-002, M-007, M-008, M-009, M-010, M-011 | High until 9.2 item 1 is decided (abuse case 2) |
| T | A modified client sends altered amounts, shares, postings or another user's ids | A2, A4 | H / H | M-017, M-022, M-028, M-031 | Low |
| T | Retries or replays post money twice | A2 | H / M | M-029, M-030 | Low |
| R | A user denies publishing a bill, marking a payment or confirming receipt | A4 | M / M | M-033, M-085 | Low |
| I | Cross-user reads by substituting ids (IDOR) | all | M / H | M-017, M-018 | Low |
| I | Unmasked payment details or financial values leak through lists, errors or caches | A1 | M / H | M-019, M-020, M-022 | Low |
| I | Interception on hostile networks | A1, A7 | L / H | TLS with platform trust stores (M-076); no certificate pinning in v1 (9.3) | Low |
| D | Scripted clients exhaust uploads, sync pulls or receipt jobs | A11 | M / M | M-077, M-078, M-058 | Medium until the P8 load tests |
| E | Step-up bypass by a client that claims biometric success | A1 | M / H | M-009, M-010 | Low |
| E | The capture upload credential or a guest token is used on other routes | A7 | L / H | M-015, M-040 | Low |

**TB3 Browser (web app, PWA, guest page) to the Finly API**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | XSS through rendered captured text, chat or names steals a web session | A7, A2 | M / H | M-048, M-090 | Low |
| T | Cross-site request forgery against a cookie session | A2 | L / M | M-090 | Low |
| I | A guest token leaks through logs, referrers or search engines | A1, A4 | M / M | M-025, M-064 | Low |
| I | A forwarded guest link shows the payer's bill-granted account and the guest's share to whoever holds it | A1 | M / M | M-025 (expiry, revocation, one-bill grant, masked until tapped) | Medium: a bearer link can be forwarded (GAP-017) |
| I | A shared computer keeps financial pages in the browser cache or the service worker | A2 | M / M | M-090 | Low |
| D | Bots scrape or hammer guest and public routes | A11 | M / L | M-025, M-077 | Low |
| E | A guest token reaches user routes, or a guest sees other participants | A4 | L / H | M-015, M-025, M-018 | Low |

**TB4 Staff workstation to the admin API**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | Phished or stolen staff credentials | A2, A10 | M / H | M-016, M-084, M-089 | Medium: the MFA method depends on the staff identity provider, which is not chosen yet (unverified) |
| E | Staff browse users' financial data without a reason | A1, A2 | M / H | M-084, M-085 | Low |
| T | A malicious or compromised `parser_ops` account publishes a harmful template or allowlist | A9 | L / H | M-043, M-044, M-036 | Low |
| T | Staff flip a flag to enable an unverified integration or disable a safety control | A9 | L / H | M-083, M-085 | Low |
| R | Staff deny an action | A10 | L / M | M-085 | Low |
| I | Stored XSS in abuse reports or user content attacks staff sessions | A7 | M / H | M-048, M-090 | Low |
| E | A user token calls `/admin/v1` | A10 | L / H | M-015 | Low |

**TB5 Internet mail to SES to inbound-email**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | Spoofed bank email sent straight to a user's inbound address | A2, A3 | M / M | M-045, M-032 | Low: no sender domain is verified yet, so production accepts no bank mail (GAP-045) |
| S | A fake Gmail forwarding-confirmation mail carries a phishing link into the app | A7 | M / M | M-046 | Low |
| T | Forwarding rewrites the message and breaks DKIM, so genuine mail is marked unverified | A2 | M / L | M-045 (ARC evaluated), manual review in the Review Inbox | Low (usability cost) |
| I | Mail to unknown addresses or from unverified senders is stored or logged | A3, A5 | M / M | M-045, M-064 | Low |
| I | Raw mail outlives its retention | A3 | L / M | M-047 | Low |
| D | Mail floods one inbound address or the whole subdomain | A11 | M / L | M-045 (per-address limits, SES spam and virus verdicts, fact INF-03), M-077 | Low |
| E | Crafted MIME exploits the parser inside inbound-email | A3, A8 | L / H | M-080, M-076 (no egress beyond AWS endpoints), fuzzing (8.4), least-privilege task role | Low |

**TB6 Services to the data tier**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| E | SQL injection | all | L / H | M-079, M-018 | Low |
| I | A service-layer bug returns another user's rows | all | M / H | M-017, M-018 | Low |
| I | A dump, snapshot or leaked database credential exposes data | A1, A2, A5 | L / H | M-074 (account numbers, phones, raw payloads encrypted), M-075, M-086 | Medium: amounts, merchants, descriptions and messages are not field-encrypted by design (ADR-013) |
| T | The application role edits or deletes ledger or audit rows | A2, A10 | L / H | M-028, M-085 | Low |
| I | Valkey or queue payloads carry personal data | A3 | L / M | M-047 (ids only), M-076 | Low |
| D | Valkey memory exhaustion stops queues and rate limits | A11 | L / M | M-078 | Low |
| E | A compromised api or worker task uses its KMS rights to decrypt every user's fields | A8, A1 | L / H | M-075, M-089 | Medium: these tasks must be able to unwrap any user's data key |
| D | A KMS key is disabled or scheduled for deletion, making encrypted data unreadable | A8 | L / H | M-075, M-086 | Low once key policies are reviewed (P0) |
| I | A public bucket or a long-lived signed URL exposes receipts or exports | A4, A13 | L / H | M-027 | Low |

**TB7 Worker to and from the ML service**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| T | A poisoned receipt image or text, including prompt-injection text, yields wrong items or totals | A4 | M / M | M-049, M-031 (reconciliation with the printed total), user review before publish | Low |
| I | The ML service logs or keeps receipts and captured text | A3, A4 | M / M | M-051, M-064; input retention per GAP-005 and GAP-006 | Medium until §8 is restored |
| D | Huge or pathological images exhaust the service | A11 | M / L | M-052, M-078, M-051 | Low |
| E | A model file or Python dependency executes code in the ML container | A3 | L / H | M-051, M-080 | Low |
| S | Something other than the worker calls the ML service | A3 | L / M | M-051, M-076 | Low |

**TB8 Finly to third-party processors**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| I | Push providers see notification content | A2, A5 | H / M | M-063 | Low; GAP-019 decides whether amounts may be rendered on the device |
| I | Error tracking receives bodies, query data or user data (Sentry v11 defaults, fact S4-22) | A2, A5 | M / H | M-064 | Low |
| I | The OTP vendor stores numbers and codes outside Indonesia | A5 | M / M | M-066; GAP-043, GAP-037 | Medium until the vendor is chosen |
| S | Forged Apple server-to-server notifications or a substituted ID token | A7 | L / H | M-014 | Low |
| D | OTP provider outage blocks phone sign-in | A11 | M / M | Email OTP (F9), SMS fallback after WhatsApp (M-002) | Medium |
| I | A transfer abroad lacks a legal basis | A5 | M / M | M-066; GAP-037 | Medium until counsel decides |

**TB9 Supply chain to production**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| T | A malicious or compromised npm, Maven, CocoaPods or PyPI package | all | M / H | M-080, M-081 | Medium |
| T | A tampered or rolled-back source registry release | A9 | L / H | M-043, M-036 | Low |
| T | An over-the-air JavaScript update ships malicious code | A12 | L / H | M-081 (EAS Update off in production, ADR-054) | Low |
| T | CI secrets are stolen or a build is altered | A8 | L / H | M-075, M-080, M-081 | Medium |
| T | An Unleash change enables an unverified integration | A9 | L / M | M-083 | Low |
| T | A mock provider or DEMO seed runs in production, for example an OTP mock that accepts any code | A7 | L / H | M-082 | Low |
| I | Secrets committed to the repository | A8 | M / H | M-075, secret scanning (8.5) | Low |

**TB10 User to user (logical)**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| T | A payer, or someone who took over the payer's account, changes a granted account number so friends pay the wrong account | A1, A14 | M / H | M-021, M-009, M-011, M-020 | Medium (abuse case 3) |
| I | A circle member harvests account numbers granted to the circle | A1 | M / M | M-019, M-020, M-062 | Medium: sharing with the circle is the owner's choice (abuse case 14) |
| S | A member copies another member's name or photo to collect payments | A14 | M / M | M-019 (owner identity shown with each method; the pay sheet shows only the creditor's methods) | Low |
| T | A creator inflates a bill or assigns items unfairly | A4 | M / M | M-031, M-033; "Ajukan koreksi" and "Bukan tagihanku" (F4, F8) | Low (social) |
| R | A payer denies receiving, or a participant denies paying | A4 | M / M | M-033, M-032 | Low |
| S | A participant marks a payment with a fake transfer screenshot | A4, A14 | M / M | M-032, M-033 | Medium (abuse case 15) |
| S | A saved "Flip request link" points payers to a phishing page | A14 | M / H | M-054 (the kind is rejected while its flag is off and the domain allowlist is empty) | Low |
| T | A payer uploads a QRIS image that pays someone else, or an altered QRIS payload | A14 | L / M | M-055, M-019 | Medium: EMVCo checks cannot confirm who receives the money (ADR-039) |
| I | Blocked users message the blocker, see their insights or add them to circles | A6 | M / M | M-024 | Low |
| I | Insight cards reveal amounts | A2 | M / M | M-061 | Low |
| D | Spam bills, nudges, messages or invites | A11 | M / L | M-057, M-058, M-024, M-059 | Low |
| E | A member edits someone else's bill or raises their own circle role | A4 | L / H | M-017, M-018 | Low |

**TB11 Finly and other apps on the same phone**

| | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|
| S | Another app shares crafted text or images into the share extension or share target | A2 | M / L | M-070, M-052, M-048, M-032 | Low |
| S | A Shortcut runs the App Intent with fabricated text | A2 | L / L | M-070 (enqueue only, flag off by default), M-032 | Low |
| S | A malicious link opens Finly and triggers an action | A2 | M / M | M-071 | Low |
| I | Copied account numbers and amounts are read from the clipboard by other apps | A1 | M / M | M-069 | Medium: platform-dependent |
| T | "Buka Flip" opens a look-alike app | A14 | L / M | M-053 (exact package `id.flip`, fact flip-android-package; Play fallback through `com.android.vending`, fact android-open-installed-app) | Low |
| I | An install-referrer token or invite code carries personal data | A5 | L / M | M-026, M-071 | Low |
| I | App Group inbox files stay readable after a failed drain | A3 | L / M | M-070 | Low |

### 4.2 Per component

Components whose threats all cross a boundary point to 4.1: web app, PWA and guest page (TB3), admin console (TB4), inbound-email (TB5), ML service (TB7), Unleash and CI (TB9). The rows below are threats inside a component.

| Component | | Threat | Assets | L / I | Mitigations | Residual |
|---|---|---|---|---|---|---|
| Mobile app | I | Someone picks up an unlocked phone and opens Finly | A1, A2 | M / M | M-013, M-067, M-009 (reveal needs step-up) | Medium |
| Mobile app | I, E | Malware on a rooted or jailbroken phone reads memory, the SQLCipher key or the screen | A7, A12 | L / H | M-004 (risk signal), M-012, M-068; on Android 16 devices, sideloaded apps hit Restricted Settings when requesting notification access (fact android-21-developer-verification-indonesia) | Medium, accepted: Finly cannot protect a compromised OS |
| Mobile app | T | A repackaged Finly app calls the API | A2 | M / M | M-004, M-017, M-031 | Low |
| Mobile app | I | OS cloud backups copy the local database or the Keychain | A12 | M / M | M-012, M-068 | Low once the backup exclusion is verified (P1) |
| Mobile app | I | Screenshots and app-switcher thumbnails show financial screens | A1, A2 | M / M | M-067, M-013 | Medium (abuse case 12) |
| Mobile app | D | A poisoned outbox item blocks sync | A12 | L / M | M-029 with ADR-016 bounded retries and "Gagal disinkronkan" | Low |
| Mobile app | T | A stale cache shows an outdated account or amount on the pay sheet | A14 | M / M | M-056, M-021 | Low |
| notification-capture | S | The capture credential is copied from a rooted or compromised phone and replayed elsewhere to post fake captures or listener-health reports | A2, A7 | L / M | M-040 (bearer, two routes, one device id, 7-day lifetime, revoked with the session, rate-limited), M-032 | Low: copying needs a compromised OS (accepted, 9.1); a copy then only adds proposals to the victim's own Review Inbox, except where an auto-confirm rule the victim created posts them, until it expires or the session is revoked |
| notification-capture | T | The Kotlin and TypeScript interpreters disagree | A2 | M / M | M-042, `pnpm conformance` | Low |
| notification-capture | I | Raw text outlives its TTL or survives sign-out | A3 | L / M | M-039 | Low |
| notification-capture | D | Android 17 memory limits or OEM battery savers kill the listener (facts android-11-sensitive-notifications, android-19-oem-background-killing) | A11 | M / L | M-073 | Low |
| services/api | E | A new route ships without a policy check | all | M / H | M-017 (route registry test), `test:authz` | Low |
| services/api | S | A step-up nonce is replayed | A1 | L / H | M-010 | Low |
| services/api | D | Socket connection floods | A11 | M / M | M-023, M-077 | Medium until P8 load tests |
| services/api | T | Races on publish, claim, settlement or confirmation transitions | A4 | M / M | M-030 | Low |
| services/api | I | The relay emits events that carry data | A2 | L / M | M-023, M-047 | Low |
| services/worker | E | A buggy handler misuses the worker's cross-user role | all | M / H | M-018 (per-user context, `test:rls` as `finly_worker`), M-017 policies reused in jobs | Medium |
| services/worker | T | A job runs twice and posts twice | A2 | M / M | M-029 | Low |
| services/worker | D | Poison jobs retry forever | A11 | M / L | M-078 | Low |
| services/worker | I | Push or export composition includes another user's data | A2 | L / H | M-063, M-087, `test:authz` push and export rows | Low |
| PostgreSQL | E | A definer function with a hijackable `search_path` | all | L / H | M-018 | Low |
| PostgreSQL | T | Runtime code uses migration privileges | all | L / H | M-018 (application roles have no DDL), M-081 | Low |
| PostgreSQL | D | Unbounded report or list queries | A11 | M / M | Daily aggregates (ADR-010), cursor pagination capped at 200, M-077 | Low |
| KMS and Secrets Manager | E | Over-broad key policies let one service decrypt what it never needs | A8 | M / H | M-075 | Low after the P0 key-policy review |
| Valkey | I | Unencrypted or unauthenticated connections inside the VPC | A7 | L / M | M-076 (in-transit encryption and auth settings confirmed in P0, unverified) | Low |

---

## 5. Privacy threats and UU 27/2022

### 5.1 LINDDUN-style threats

| Category | Threat | Where | Controls | Residual |
|---|---|---|---|---|
| Linkability | Analytics events linked to a person or across sessions | Analytics | M-065 (pseudonymous rotatable id, no user id, IPs stripped) | Low |
| Linkability | The same account number or phone number linked across users through indexes | `payment_methods`, `auth_identities` | M-074 (account-number index scoped to the owner; keyed HMACs with separate keys per purpose) | Low |
| Linkability | Dedupe fingerprints compared across users | `parsed_candidates` | Tuple includes the user id and is keyed (ADR-027) | Low |
| Linkability | Guest phone numbers linked across bills and creators | `bill_participants` | Encrypted under the creator's key with no index (M-074) | Low |
| Linkability | Push tokens link devices and accounts at Google and Apple | FCM, APNs | Inherent to push; neutral payloads (M-063); GAP-037 | Medium, accepted |
| Identifiability | Contact discovery reveals whether a number belongs to a Finly user | Discovery | M-060, M-024 (`find_by_phone` off by default) | Low |
| Identifiability | Username search enumerates users | Profiles | M-024, M-058 | Low (usernames are public by design) |
| Identifiability | Receipt photos and screenshots carry names, card digits and location metadata | Attachments, raw captures | M-052, M-027, M-047; receipt retention per GAP-005, GAP-008 | Medium until receipt retention is decided |
| Identifiability | Pseudonymized counterparties in other users' ledgers still identify a deleted user through display-name snapshots | Others' ledgers | GAP-015 | Medium, product decision |
| Disclosure | Specific data reaches processors, staff, logs or error tracking | TB4, TB8 | M-063, M-064, M-066, M-084 | Low |
| Disclosure | Circle members see bills they are not part of, including receipt images and shares | Bills | By design (F7 circle home); `can_view_bill` bounds it to active members | Accepted |
| Disclosure | Amounts, merchants, descriptions and messages readable to anyone with database access | PostgreSQL | Storage encryption, RLS, M-084 (ADR-013 keeps them searchable) | Medium, accepted design |
| Disclosure | Raw captured text on the server within retention | `capture_events`, S3 | M-047, M-074 | Low |
| Unawareness | Users are unsure what Finly reads and keeps | Capture | M-091, M-087 | Low |
| Unawareness | Third parties (counterparties named in bank notifications, guests entered by name and phone) do not know Finly holds their data | Ledgers, bills | Guest phone optional and encrypted (M-074); a guest privacy notice is part of GAP-017; the lawful basis for third-party data is unverified (GAP-008) | Medium |
| Unawareness | The effects of withdrawing consent are unclear | Privacy Center | M-087; GAP-015 | Low |
| Non-compliance | See 5.2 and 5.3 | | | |

### 5.2 UU 27/2022 obligations mapped to controls

Only obligations stated in VERIFIED_FACTS.md are mapped. Readings of the law are interpretations, not legal opinions (VERIFIED_FACTS header).

| Obligation (fact) | Finly control | Status |
|---|---|---|
| "Data keuangan pribadi" is specific personal data, Pasal 4(2)(f) (fact LEG-01) | Class `specific` (DATA_MODEL 1.10), field encryption for the most sensitive columns (M-074), scrubbing (M-063 to M-065), DPIA scope | Planned P0 onward |
| Children's data is specific data and needs parental or guardian consent, Pasal 4(2)(e) and Pasal 25; PP 17/2025 defines a child as under 18 (fact LEG-04) | 18+ gate, never knowingly store children's data; age method GAP-034; published minimum age and Permenkomdigi 9/2026 self-assessment GAP-033 (fact LEG-04 partially verified) | Blocked by GAP-033, GAP-034 |
| Rights of access, correction, consent withdrawal and restriction on a 3x24-hour clock (fact LEG-01) | `data_subject_requests` with `due_at` and admin queue timers, in-app export, corrections through edit flows, consent withdrawal in the Privacy Center (M-087, M-088) | P7; export contents GAP-015 |
| Right to object to decisions based only on automated processing (fact LEG-01) | "Automation proposes, the user decides" (§1): captures, categories and matches are proposals; auto-confirm happens only through rules the user creates (M-032); `objection` request kind exists | Whether any Finly automation counts as such a decision is for counsel (GAP-008) |
| Portability (fact LEG-01) | Machine-readable privacy export (M-087) | Format blocked by GAP-015 |
| DPIA for processing of specific data, Pasal 34 (fact LEG-01) | DPIA drafted from this document (GAP-035) | Before external beta |
| Breach notice within 3x24 hours to data subjects and the lembaga, with the data exposed, when and how, and handling and recovery steps, Pasal 46 (fact LEG-01); the lembaga does not exist yet (fact LEG-03, partially verified) | Detection alerts (M-089), breach runbook and notice templates naming "Badan/Lembaga PDP, or Komdigi (Ditjen Pengawasan Ruang Digital) until it exists" (M-088) | P8; GAP-036 |
| DPO where core activities are large-scale processing of specific data, Pasal 53(1)(c) (fact LEG-01) | Appointment (GAP-035) | Legal |
| Cross-border transfer needs equal protection, binding safeguards or consent, Pasal 56 (fact LEG-01) | In-region hosting (ADR-020), payload minimization and a transfer register (M-066) | GAP-037 |
| Administrative sanctions up to 2% of annual revenue against the violation variable, Pasal 57 (fact LEG-01) | Risk driver for this model | n/a |
| Full compliance required since 17 Oct 2024, Pasal 74 (fact LEG-01) | Everything above is in place before real user data is processed | P8 gate |
| Implementing regulation PP 33/2026 (fact LEG-02, unverified) | Nothing hard-coded from it; revisit when the official text is obtained | GAP-036 |

**Not in VERIFIED_FACTS, so unverified and waiting for §11 and counsel (GAP-008):** the lawful bases for each processing purpose and how they are recorded; legal duties of purpose limitation, minimization and retention as statutory text; processor-contract requirements; records of processing; required privacy-notice contents; the status of third-party data in a user's records (counterparty names, guests). The design already minimizes and limits retention (ADR-053), but no article is cited for those duties here.

### 5.3 Other obligations that act as privacy controls

| Obligation (fact) | Control |
|---|---|
| PSE Lingkup Privat registration before use; prohibited content taken down within 1x24 hours, or 4 hours when urgent (fact LEG-05) | GAP-032; takedown queue timers (M-059) |
| Play prominent disclosure: in-app, immediately before the request, affirmative action, navigation away is not consent (fact android-12-play-prominent-disclosure) | M-091 |
| Account deletion inside and outside the app; deactivation is not deletion (facts android-12-play-prominent-disclosure, ios-05-guideline-4-8) | M-087 |
| Revoke Sign in with Apple tokens on deletion (fact ios-05-guideline-4-8) | M-014, M-087 |
| No SMS permissions without the Play exception; no AccessibilityService for reading bank apps (facts android-13-play-sms-policy, android-14-play-accessibility, android-24-sms-hard-restricted) | M-072 |
| Contacts: picker first; READ_CONTACTS only with a declaration for API 37+ targets from 2027-01-27; no select-all (fact android-22-play-contacts-policy) | M-060 |
| Non-custodial boundary outside PJP licensing, an interpretation pending a legal opinion (facts LEG-06, LEG-07) | M-053; GAP-038 |

---

## 6. Abuse cases

Each case lists the attack, the controls, how they are verified, and the residual risk.

**1. OTP and SMS pumping** (TA5)

- *Attack.* Bots request OTPs for number ranges that pay the attacker per SMS, or flood one victim with codes.
- *Controls.* +62 only by default, blocked ranges from remote config, limits per number, device and IP, a global send budget with a circuit breaker, WhatsApp first with a short TTL then SMS (M-002, fact OTP-01); resend backoff 30 s, 60 s, 5 min (M-001); conversion-rate and volume alarms per prefix, following the vendor's toll-fraud guidance (M-003, fact OTP-02); Play Integrity and App Attest as risk scores, never a gate (M-004), with a quota increase requested before launch because the default is 10,000 requests a day (fact android-15-play-integrity); identical responses for known and unknown numbers (M-005); WAF limits (M-077). A challenge step for high-risk requests is an option for P8 behind a flag (tool unverified).
- *Verification.* Integration tests with a fake clock (8.3); P8 pumping simulation against the mock provider; alarm test in staging.
- *Residual.* Medium: cost exposure is bounded by the budget cap.

**2. SIM swap and the 24-hour lock** (TA2, F9)

- *Attack.* The attacker takes over the victim's number, signs in with phone OTP on a new device, then tries to reveal friends' account numbers, change the victim's receiving account so friends pay the attacker, export data, or change the email to lock the victim out.
- *What the spec provides.* New-device alerts; PIN or biometric step-up enforced by the API before reveal, payment-method changes, export, phone or email change, account deletion and new-device approval; a 24-hour lock on payment-method changes and export after a phone or email change (F9).
- *Gap.* A SIM swap keeps the same number, so the 24-hour lock never fires. F9 does not say what a device awaiting approval may do, how a forgotten PIN is reset or how a user with no remaining device recovers. API.md applies an engineering default for the first question only (API 1.2, section 6 question 1).
- *Controls.* M-007 applies that default: the attacker's device starts `pending_approval` and gets `403 device_not_trusted` on every API 1.3 action, and approval needs step-up on a trusted device, or the server-verified PIN only when no other trusted device is active. Other controls: M-007's alerts to other devices and the verified channel, M-008 and M-009 (server-verified PIN step-up), M-010 (the biometric secret is bound to the victim's own phone), M-011 (lock after an email change), M-021 (friends see "Rekening pembayar berubah" for 72 hours and must acknowledge before copying), M-089 (new-device and change alerts). What the default leaves open is threat-model input to 9.2 item 1.
- *Verification.* An integration test scripts the attack sequence against the API and asserts each step's outcome, including `403 device_not_trusted` on each 1.3 action; OTP and lockout suites (8.3).
- *Residual.* High until 9.2 item 1 is decided: a pending device still reads the victim's ledger, bills and chat, can sign out the victim's trusted devices and then needs only the PIN, and the PIN-reset path is undefined. Medium after.

**3. Payment-method swap fraud and "Rekening pembayar berubah"** (TA4, TA1, F6)

- *Attack.* A payer with open receivables, or someone who took over the payer's account, changes the account number of a method granted to the circle, or adds a new method and grants it to the bill, so participants pay an account the attacker controls.
- *Controls.* Step-up and no active SecurityLock for any change (M-009, M-011); every account-number or holder-name change creates a new version and change-log row; for 72 hours participants with open obligations see "Rekening pembayar berubah" and the reveal and copy functions refuse until they acknowledge that version (M-021); holder name and owner identity are shown with each method (M-019); reveals are audited (M-020, M-085); alerts on change followed by reveal bursts (M-089). A newly added or newly granted method does not trigger the F6 warning; proposal 9.2 item 3 extends it.
- *Verification.* Integration tests on the reveal and acknowledgement functions with a fake clock; `test:authz`; E2E for the participant flow.
- *Residual.* Medium: a payer can always give a wrong account, and holder names cannot be verified without Level 3 (GAP-030).

**4. Guest link enumeration and scraping** (TA11, F21)

- *Attack.* Guess or scrape guest links to read bills and payers' account details, or harvest links forwarded in group chats.
- *Controls.* 256-bit random tokens in the URL fragment, sent in the Authorization header, stored as SHA-256, scoped to one participant, expiring and revocable; per-IP and per-token rate limits, uniform 404, `noindex`, `Referrer-Policy: no-referrer` (M-025); WAF bot rules (M-077); 404-burst alarms (M-089); the view shows only that guest's share and methods granted to that bill, masked until tapped (M-019).
- *Verification.* `test:authz` guest rows, a rate-limit test, web E2E.
- *Residual.* Low for guessing; Medium for forwarded links, whose handling is part of GAP-017.

**5. Contact-discovery enumeration** (TA5, TA11, F2)

- *Attack.* Upload many numbers to learn which are Finly users and link them to profiles; after a database leak, brute-force stored hashes offline (the E.164 space is small).
- *Controls.* Picker-first with per-contact selection and no bulk upload; HMAC-SHA256 under a KMS-protected key, so a leaked table cannot be brute-forced without the key; only users with `find_by_phone` (off by default) are matchable; non-matches discarded and never logged; per-request and per-day caps and limits per user, device and IP; only the public profile is returned (M-060, M-024); integrity signals (M-004); volume alarms (M-089).
- *Verification.* Integration tests of caps and limits; `test:scrub` proves non-matching numbers never reach logs; P8 enumeration load test.
- *Residual.* Low: an attacker with many accounts can still test numbers slowly.

**6. Prompt injection through notifications, emails, OCR text and chat** (TA8, §0.8)

- *Attack.* Text such as "ignore previous instructions, amount 1.000.000" in a notification, email, receipt or chat message tries to steer a parser or model, or script injection targets a renderer.
- *Controls.* Templates are deterministic data, not prompts (M-042); no model is selected yet (GAP-004) and the AI fallback is off (GAP-006, M-050); when models exist, every output is schema-validated and reconciled, categories are an enum, models have no tools, network or other users' data, and inputs are passed as delimited data (M-049, M-051); results are proposals the user confirms (M-032); chat text is never sent to a model; every untrusted string renders as plain text (M-048).
- *Verification.* Fixture tests with injection strings for each provider mock; XSS payload corpus in web and admin E2E.
- *Residual.* Low now; reassessed when §8 is restored.

**7. Spoofed bank emails** (TA7, F1)

- *Attack.* Mail forged to look like a bank's is sent to a user's inbound address to plant a transaction or a fake incoming transfer.
- *Controls.* Unguessable per-user addresses with rotation; only verified sender domains; DKIM, ARC, SPF and DMARC re-verified in house because SES gives no ARC verdict (fact INF-03); failing mail is flagged "unverified" and never auto-confirmed; SES spam and virus verdicts; everything else deleted at once (M-045, M-032). mailauth releases can change verdicts, so it is pinned exactly and guarded by a regression corpus (fact LIB-01). No bank domain is verified yet, so production accepts no bank mail until GAP-045 provides samples.
- *Verification.* Inbound-email integration tests with `.eml` fixtures: valid, forwarded with ARC, spoofed `From`, broken DKIM, unknown address, rotated address.
- *Residual.* Low; mail that passes DKIM from a genuinely compromised bank domain is out of scope.

**8. A fake app posting look-alike notifications** (TA12, §3.2)

- *Attack.* An installed app posts a notification titled like BCA or GoPay, or a sideloaded app carries a bank's package name while the real app is absent.
- *Controls.* The allowlist checks the posting package, not the title (M-035); only packages compiled into the release can be allowlisted (M-036); the posting package's signing-certificate digest must match the one recorded for the verified identifier (M-037; mechanism unverified, P2 spike); results are proposals and settlement matches need the payer's tap (M-032).
- *Verification.* Allowlist instrumentation test with a look-alike test app and with a re-signed test package (8.2).
- *Residual.* Medium until M-037 is proven; the damage stays in the victim's own Review Inbox.

**9. Parser-template supply chain** (TA9, TA10, F1.1, F1.2)

- *Attack.* A compromised staff account, CI job or storage bucket ships a template that extracts free text off the phone, or a registry release that allowlists a messaging app.
- *Controls.* Registry releases are signed with a KMS key, verified against pinned public keys by the app and again by the native module, and cannot roll back (M-043); new packages need an app release (M-036); templates cannot carry code, use a restricted regex dialect and a 4 KB input cap (M-042); output fields are bounded so free text cannot be smuggled out (M-041); approval needs a passing corpus on real samples and a second staff member, rollout is staged per template flag and each template has a kill switch (M-044, M-083).
- *Verification.* Unit tests with tampered, re-signed and rolled-back bundles; `templates:check`; `pnpm conformance`; database trigger tests for approval.
- *Residual.* Low.

**10. Reminder spam** (TA3, TA5, F4)

- *Attack.* A member hammers "Ingatkan", creates many small bills with a victim, or floods invites and friend requests.
- *Controls.* One nudge per 12 hours per obligation under a row lock; circle schedules default to day 1, 3 and 7; quiet hours 21:00 to 08:00 local; per-recipient daily caps and per-thread mute (M-057); per-user quotas on bills, invites, requests and messages (M-058); bills include only friends, circle members and guests, and circle adds follow `circle_add_policy` (M-024); block and report (M-059).
- *Verification.* Integration tests with a fake clock.
- *Residual.* Low.

**11. Insight sharing that leaks amounts** (F2)

- *Attack.* A card or exported image reveals rupiah amounts, balances or account names without the sender meaning to share them.
- *Controls.* The server builds card metrics from its own aggregates; `show_amounts` defaults to false and a database check rejects amounts unless it is on for that card; the share image is rendered on the device without account names or balances; recipients follow `insights_audience` and blocks; preview before sending; cards can be deleted (M-061).
- *Verification.* Unit test of the check; `test:authz` card visibility rows; snapshot test of the rendered image with fixture data.
- *Residual.* Low; inference from percentages is accepted as the user's choice.

**12. Screenshots and the app switcher** (TA6, F9)

- *Attack.* Account numbers or balances leak through screenshots, screen recording, app-switcher thumbnails or someone looking at the screen.
- *Controls.* FLAG_SECURE only on the PIN pad and on screens with full account numbers, including the unmasked pay sheet, so users can still screenshot bills (F9, M-067); iOS app-switcher protection through `enableAppSwitcherProtectionAsync`, which is iOS only (fact android-18-biometric-flag-secure); "Mode privasi" and auto-lock (M-013); neutral push text on the lock screen (M-063). Android's Recents thumbnail is not covered by F9; proposal 9.2 item 2.
- *Verification.* Device E2E checks that protected screens block capture and that other screens do not.
- *Residual.* Medium by design (bill screenshots stay allowed; a compromised OS can read the screen).

**13. Staff abuse in the admin console** (TA10, F20)

- *Attack.* A staff member browses a person's finances, exports data, publishes a harmful template or disables a safety flag.
- *Controls.* OIDC SSO with MFA on a separate domain and audience (M-015, M-016); roles `support`, `compliance`, `parser_ops`, `admin`; no default access to financial data; access to a user's records needs a reason and a time-limited grant; reads only through audited views; admin routes never return revealed payment details or raw capture payloads (M-084); append-only audit log (M-085); two-person rule for template approval, releases and template flags (M-044); flag changes audited (M-083); alerts on unusual access (M-089).
- *Verification.* `test:authz` staff rows, `test:rls` as `finly_admin_ro` and `finly_admin_rw`, admin E2E.
- *Residual.* Low; the rest of F20 waits for GAP-016.

**14. Circle member harvesting payment details** (TA3, F6)

- *Attack.* A member joins many circles or stays after a trip to collect the account numbers granted to them.
- *Controls.* Reveal needs a grant and recent authentication, is rate-limited per viewer and audited (M-019, M-020); leaving or removal ends circle-grant visibility at once (M-062); revocation takes effect on the next request (M-019); reveal-volume alarms (M-089).
- *Residual.* Medium: an owner who grants a method to a circle has chosen to share it with its members.

**15. Forged transfer proof** (TA3, TA4, F4)

- *Attack.* A participant taps "Tandai sudah bayar" with an edited screenshot as proof, hoping the payer confirms without checking.
- *Controls.* Marking only moves the obligation to "Menunggu konfirmasi"; only the payer's confirmation, or a payer-confirmed capture match, settles it (M-032); the settlement records who marked and who confirmed, and a rejection reverses the participant's entry (M-033).
- *Residual.* Medium: a payer who confirms without checking their bank app accepts the risk.

---

## 7. Mitigation catalogue

Commands are planned (the workspace is created in P0). Tools marked unverified are chosen and justified in P0 or the named phase.

### 7.1 Identity, sessions and step-up

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-001 | OTP codes: 6 digits, 5-minute expiry, at most 5 attempts, resend backoff 30 s, 60 s, then 5 min; stored as an HMAC under a server key; single use | services/api auth, packages/backend, `otp_challenges` | Unit and integration tests with a fake clock (`pnpm --filter @finly/api test:integration`) | F9 |
| M-002 | OTP send controls: +62 only by default; risky number ranges blocked from remote config; counters per number, device and IP in Valkey; global daily send budget with a circuit breaker; WhatsApp first with a TTL of about 60 to 120 seconds, then SMS (fact OTP-01) | services/api, Valkey | Integration tests; P8 pumping simulation | F9; facts OTP-01, OTP-02 |
| M-003 | OTP conversion-rate and send-volume alarms per prefix and per provider | Observability | Alert test in staging | F9; fact OTP-02 |
| M-004 | Device integrity signals: Play Integrity standard requests and App Attest in the main app on sign-up and OTP send, log-only first, used as a risk score and never as a gate | apps/mobile, services/api | Integration tests with mocked verdicts; device test | F9; facts android-15-play-integrity, ios-08-app-attest |
| M-005 | Enumeration-resistant sign-in: starting OTP sign-in gives the same response whether or not an account exists; the live username check is rate-limited | services/api | API tests | F9 |
| M-006 | Sessions: short-lived access token bound to a session; rotating refresh token stored as SHA-256; reuse of a rotated token revokes the family; revocation checked on every request and socket | services/api, `sessions` | Integration tests | F9 |
| M-007 | Devices: list with last activity and remote sign-out; new-device sign-ins alert other devices and the verified channel; new devices start `pending_approval` and get `403 device_not_trusted` on the API 1.3 actions; approval needs step-up on a trusted device, or, when no other trusted device is active, the server-verified PIN (API 1.2 engineering default, pending 9.2 item 1) | services/api, worker, apps | `test:authz` pending-device rows, integration tests, E2E | F9 |
| M-008 | App PIN: server-side slow-hash verifier; increasing delays after 5 wrong PINs; full sign-in and session revocation after 10; the offline local verifier applies the same counts | services/api, apps/mobile, `pin_credentials` | Unit, integration and device tests | F9 |
| M-009 | Recent authentication: a `reauth_grant` bound to the session, 5 minutes by default; `@RequiresRecentAuth` on the actions in API.md 1.3: ADR-023's list (reveal, payment-method add, edit and archive, export, phone or email change, account deletion, new-device approval) plus API's engineering additions (widening payment-method visibility through grants or bill receiving methods, changing the PIN, enrolling biometric step-up, linking or unlinking a sign-in identity, the export download URL); `403 recent_auth_required` otherwise | services/api, packages/backend | `pnpm --filter @finly/api test:authz` (every endpoint in the API 1.3 table without a grant), integration tests | F9, F6 |
| M-010 | Crypto-bound biometric step-up: device secret in `expo-secure-store` with `requireAuthentication` (BIOMETRIC_STRONG CryptoObject, `biometryCurrentSet`); the server checks an HMAC over a single-use, short-lived nonce; an enrolment change invalidates the secret; `expo-local-authentication` is only a UI gate with `biometricsSecurityLevel: 'strong'` and `disableDeviceFallback: true` | apps/mobile, services/api | P1 device spike; integration tests for nonce reuse and expiry | F9; facts MOB-15, MOB-16, android-18-biometric-flag-secure |
| M-011 | 24-hour SecurityLock after a phone or email change: payment-method changes and export return `423 security_locked`; the old channel is notified | services/api, `security_locks` | Integration tests with a fake clock | F9 |
| M-012 | Credential storage on the phone: `expo-secure-store` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; on Android the values are Keystore-encrypted in SharedPreferences, not stored in Keystore, and excluded from Auto Backup; leftover Keychain items wiped on first launch after a reinstall; nothing sensitive in Zustand `persist` | apps/mobile | Device tests (reinstall, backup) | §4; facts MOB-16, MOB-18; conflict C5 |
| M-013 | App lock and privacy mode: auto-lock after 1 minute in the background by default, lock on cold start, "Mode privasi" masks amounts until tapped; an idle timeout for web sessions, an engineering default set in P1 and recorded in API.md 1.2 (which today defines only the 10-minute access token and the 60-day sliding refresh) | apps/mobile, apps/web | Mobile and web E2E | F9 |
| M-014 | Federated sign-in: Google and Apple ID tokens checked for issuer, audience, expiry and nonce; Apple keyed on `sub`; JWS-verified server-to-server notifications; Apple tokens revoked on deletion | services/api | Integration tests with signed fixtures | F9; facts ios-05-guideline-4-8, ios-06-siwa-private-relay |
| M-015 | Credential separation: user, staff, guest, capture-upload and service credentials each carry their own audience and are accepted only by their route group; staff tokens are rejected on `/v1` and user tokens on `/admin/v1` | services/api | `test:authz` credential-by-route-group matrix | §4, F20, F21 |
| M-016 | Staff sign-in: OIDC SSO with MFA required and checked at the API, separate admin domain with its own WAF rules, short staff sessions; mock OIDC locally | apps/admin, services/api | Admin E2E (`pnpm --filter @finly/admin test:e2e`), configuration review | §4 apps/admin |

### 7.2 Authorization and data exposure

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-017 | Deny-by-default authorization in one policy layer: ownership, circle role, bill role, blocks and privacy settings; `404 not_found` when the caller may not know a resource exists; every route with an id is tested with ids of another user, circle and bill; a registry test fails when an OpenAPI route has no authorization-matrix entry | packages/backend, services/api | `test:authz` | §4, F6 |
| M-018 | Row-level security as defense in depth: `SET LOCAL app.user_id` per transaction; `finly_app` without BYPASSRLS; `finly_worker` with per-user context; `finly_admin_ro` and `finly_admin_rw`; definer helpers with a pinned `search_path`, owned by `finly_migrator`; application roles have no DDL | packages/db | `pnpm --filter @finly/db test:rls` | §4 Data |
| M-019 | Payment-method visibility policy: masked and revealed DTOs are different schemas and only the reveal endpoint returns the revealed one; grants checked per request without a cache; blocks and archival respected; the pay sheet shows only methods owned by the obligation's creditor and granted in that context; the owner's display name and username are shown with each method | packages/backend, services/api, packages/validation | `test:authz` across REST, realtime, push, export and guest | F6 acceptance, F4 |
| M-020 | Reveal controls: recent authentication (M-009), per-viewer rate limit, an `audit_logs` row with ids only, `Cache-Control: no-store`, display on a FLAG_SECURE screen | services/api, apps/mobile | Integration and device tests | F6, F9 |
| M-021 | Payment-method change safety: a new `details_version` and change-log row per account-number or holder-name change; "Rekening pembayar berubah" for 72 hours; reveal and copy refused server-side until the viewer acknowledges that version; changes need step-up and no SecurityLock | packages/backend, packages/db, apps | Integration tests with a fake clock, E2E | F6 |
| M-022 | Schema hygiene: zod request schemas strip unknown fields; responses pass through serializer schemas; problem+json errors carry no amounts, names, account numbers or captured text | services/api, packages/validation | Contract tests; `pnpm turbo run test:scrub` for error bodies | §0.8, ADR-014 |
| M-023 | Realtime isolation: token checked at handshake; rooms joined only after a server-side membership check; memberships re-checked on leave, block and revocation with forced room exit; events carry only `{ type, entityId, version }`; per-user connection caps | services/api gateway | `test:authz` realtime rows, integration tests | F2, F3, F6 |
| M-024 | Blocks and privacy settings everywhere: messaging, insight visibility, circle adds, friend search, participant pickers; defaults `find_by_phone` false, `circle_add_policy` `friends_only`, `insights_audience` `nobody` | packages/backend, packages/db | `test:authz` blocked-user matrix | F2 acceptance |
| M-025 | Guest link capability: 256-bit random token in the URL fragment, sent in the Authorization header, stored as SHA-256, scoped to one bill participant, expiring and revocable; per-IP and per-token rate limits; uniform 404; `noindex` and `Referrer-Policy: no-referrer`; data only through `guest_bill_view(token)` | services/api, apps/web, packages/db | `test:authz` guest rows, web E2E (`pnpm --filter @finly/web test:e2e`), rate-limit test | F21, F6 |
| M-026 | Other bearer capabilities: circle invites (expiry, maximum uses, optional approval) and inbound addresses (rotation) are 256-bit random values stored as hashes; install-referrer tokens and invite codes are opaque, short-lived and single-use (fact android-16-install-referrer) | services/api, packages/db, apps/mobile | Integration tests | F7, F1, §4 Deep links |
| M-027 | Object storage: private buckets with public access blocked, SSE-KMS, random object keys, short-lived signed URLs issued only after the referencing record is authorized, content-type allowlist and size caps at upload | packages/backend, infra/terraform | `test:authz` attachment rows; Terraform policy check (tool unverified) | §4 Data |

### 7.3 Ledger and money integrity

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-028 | Ledger invariants in the database: deferred per-currency balance trigger; posted lines immutable; void only through a reversal; currency composite keys; append-only audit tables | packages/db | `pnpm --filter @finly/db test:invariants`; property tests | §5, F10 |
| M-029 | Idempotency: `Idempotency-Key` with request hash on creating POSTs; deterministic posting keys; transactional outbox; handlers idempotent on the event id; `client_capture_id` uniqueness; bounded outbox retries ending in "Gagal disinkronkan" | services/api, packages/backend, services/worker, apps/mobile | Integration retry tests, property tests | F10 acceptance |
| M-030 | Concurrency: `If-Match` on versioned aggregates; compare-and-set status transitions checked by triggers; self-claim as set operations under a bill row lock | services/api, packages/db | Concurrency tests (five simultaneous claimers) | F3 acceptance |
| M-031 | Server-authoritative computation: split, totals, obligations and postings recomputed on the server at publish; client figures are previews; limits of 200 items and 50 participants enforced; the difference from the printed total must be accepted | services/api, packages/domain | Property tests, integration tests | F3, F8 |
| M-032 | Automation proposes, the user decides: settlement matches and bill links are suggestions confirmed with a tap, showing their provenance; marking paid never settles by itself; auto-confirm rules never apply to unverified email or redacted input (database check), and not to AI-fallback or OCR-derived candidates (proposed addition to GAP-006, 9.2) | services/worker, services/api, packages/db | Unit and database-check tests, E2E | §1, F1.7, F1.8, F4 |
| M-033 | Provenance and domain audit trails: `capture_links`, `bill_events`, `bill_versions`, settlement `marked_by` and `confirmed_by`, `payment_method_change_logs`, `debt_simplifications` | packages/db, packages/backend | `test:invariants` (append-only) | F10, F3 |
| M-034 | Balance check: a captured balance-after is compared with the derived balance; a mismatch shows "Saldo tidak cocok"; adjustments happen only by user action | services/worker, services/api | Integration tests | F10 |

### 7.4 Capture pipeline

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-035 | Allowlist first: `onNotificationPosted` checks the posting package against the in-memory allowlist and returns before reading anything else, without logging; a paused channel drops in memory; the F9 self-test allows only the app's own package, only during the test | notification-capture | Allowlist instrumentation test (`pnpm --filter @finly/mobile test:android:device`), code review checklist | F1 acceptance, §3.2 |
| M-036 | Allowlist bound to the build: the runtime allowlist is the intersection of the verified signed registry and the package list compiled into the release (the list that also feeds `<queries>`); adding a package needs an app release (proposed amendment to ADR-025, 9.3) | notification-capture, config plugin | Unit test with a registry that adds an unknown package | F1.1 |
| M-037 | Posting-app identity: the listener compares the posting package's signing-certificate digest with the digest recorded for that verified identifier; a mismatch drops in memory and increments a counter. How digests are collected and read is unverified (P2 spike) | notification-capture, `source_identifiers` | Instrumentation test with a re-signed test package | §3.2 |
| M-038 | Drop rules before queueing: a shared OTP detector and per-source ignore rules for promotional notifications (for example from multi-purpose apps such as `com.shopee.id`, fact pkg-shopeepay) drop only OTP-shaped and promotional texts, in memory. Every other text from an allowlisted source that no template matches is queued and goes to the Review Inbox with the raw text shown on the device and the quick-fill form (F1.4). Rules and their tests come from real samples (GAP-045) | packages/parsers, notification-capture | `pnpm conformance` with OTP and promotion samples | F1.4, §3.6 |
| M-039 | Encrypted capture queue: AES-GCM under an Android Keystore key; raw text TTL 7 days by default; deleted on "Hapus data mentah" and sign-out; raw text never uploaded by default; excluded from backups | notification-capture | Instrumentation and unit tests | F1.3, F1.10 |
| M-040 | Scoped capture credential (API 1.2): a bearer JWS with `aud=finly-capture`, `scope=captures.batch`, `sid` and `did`, accepted only by `POST /v1/captures:batch` and `PUT /v1/devices/{deviceId}/listener-health`, and only for the device named in `did`. It is not proof of possession: a copy works from anywhere until it ends. Revocation works through the `sid` session check on every request (remote sign-out, device revocation, PIN lockout, deletion), so no credential table is needed. Lifetime 7 days (engineering default in remote config), reissued when the app starts (proposed change to API 1.2's "until its session ends", 9.3). Stored Keystore-encrypted and read from that store at upload time, never put in work requests or logs; per-device rate and batch-size limits; every item validated with zod | notification-capture, services/api | `test:authz` (credential on other routes, on another device's listener-health route, after session revocation, after expiry), integration tests | F1.3 |
| M-041 | Bounded candidate schema: per-field formats and length caps (amount digits, reference character set, capped names) enforced by both interpreters and again by the API, so a template cannot smuggle free text off the phone | packages/parsers, packages/validation, notification-capture | `pnpm conformance`, fuzzing (8.4) | F1.5 |
| M-042 | Safe template execution: restricted regex dialect (no lookaround, backreferences, atomic or possessive groups; flags `i` and `m`), 4 KB input cap, per-evaluation time budget, fixed versioned normalizers, no code in templates | packages/parsers, notification-capture | `pnpm --filter @finly/parsers templates:check`, fuzzing (8.4), `pnpm conformance` | F1.2 |
| M-043 | Signed registry releases: KMS ECDSA P-256 signature over the bundle hash; public keys pinned in the app with a rotation list; verified by the app and again by the native module; `release_no` must increase; the last good release is kept when verification fails | services/api, apps/admin, apps/mobile, notification-capture | Unit tests with tampered, re-signed and rolled-back bundles | F1.1 |
| M-044 | Template and registry governance: identifiers need evidence to be verified and unverified ones are never shipped and are shown "unverified" in admin (§0.5); approval needs a passing corpus on real samples (trigger); a second staff member approves templates, releases and template flag changes; staged rollout per `capture.template.<template_id>`; a killed template yields unparsed items, never guesses | apps/admin, packages/db, Unleash | Database trigger tests, admin E2E, `pnpm conformance` | §0.5, F1.1, F1.2 |
| M-045 | Inbound email acceptance: unguessable per-user address with rotation; unknown or rotated address means delete; only verified sender domains; DKIM, ARC, SPF and DMARC re-verified in house with mailauth pinned exactly and a regression corpus (fact LIB-01); failing mail flagged "unverified"; SES spam and virus verdicts drop mail (fact INF-03); text only, HTML never rendered, attachments ignored; per-address rate limits; everything else deleted at once and only counted | services/inbound-email | Integration tests with `.eml` fixtures, including spoofed and forwarded mail | F1 Email forwarding |
| M-046 | Forwarding-confirmation safety: behind a flag until Gmail's sender is verified from real samples; only mail passing DKIM for that sender; the app shows the code, and a link only when its host is on a verified allowlist | services/inbound-email, apps | Fixture tests | F1 Email forwarding |
| M-047 | Raw payload minimization: job, outbox and realtime payloads carry ids only; raw email removed by S3 lifecycle and the daily purge after 7 days by default; "Hapus data mentah"; statement passwords never stored, logged or queued; original statement files deleted after extraction | services/worker, services/api, infra/terraform | Time-travel retention test (P3), `test:scrub` | F1, F1.10 |
| M-048 | Untrusted content rendering: captured text, emails, OCR output, chat, names, guest input, abuse reports and model output render as plain text in app, web and admin; no HTML or markdown execution; no server-side link previews | apps/mobile, apps/web, apps/admin | XSS payload corpus in web and admin E2E | §0.8 |
| M-049 | Model output handling: every ML output validated with zod (and Pydantic in the service) and reconciled by packages/domain; outputs are proposals; models get no tools, network or other users' data; categories are an enum; transfers to people never reach the global model; inputs passed as delimited data | services/worker, services/ml, packages/validation, packages/domain | Fixture tests with injection strings, contract tests | §0.8, F3, F11 |
| M-050 | AI fallback and sample donation gating: a consent record is required, redaction in packages/parsers runs before text leaves the phone, and the flag is off by default | packages/parsers, apps/mobile | Redaction unit tests | F1.4, F1.9; GAP-006, GAP-045 |
| M-051 | ML isolation: internal network, worker-only with service authentication, no database credentials, no internet egress, CPU, memory and time limits; models loaded only from approved, checksum-pinned artifacts in formats that cannot execute code (format chosen with GAP-004, unverified) | services/ml, infra/terraform | Network policy review, integration tests | ADR-032 |
| M-052 | Upload safety: content-type allowlist with a magic-byte check and size caps; images downscaled and re-encoded on the device, which drops metadata such as location (confirmed by test); server-side decoding only in the worker, with limits (decoder library unverified) | apps/mobile, services/worker, packages/validation | Unit tests, fuzzing of the decode path (8.4) | F3, F1 |

### 7.5 Payments

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-053 | Non-custodial handoff: no component calls bank, e-wallet or Flip APIs, stores payment credentials or initiates transfers; handoff only opens apps: Android `getLaunchIntentForPackage("id.flip")` with `<queries>` and the https Play listing through `com.android.vending`, iOS `https://apps.apple.com/app/id1439301290`; no guessed schemes or flip.id paths; lint bans network clients in handoff code | apps/mobile, packages/backend | Code review checklist, lint, mobile E2E | §1, §3.5, §3.6, F5; facts android-open-installed-app, flip-ios-appstore-id, flip-deeplink |
| M-054 | Provider kill switches: one remote flag per `PaymentHandoffProvider` with fail-closed compiled defaults; `flip_request_link` rejected while `payments.flip_request_link` is off and its domain allowlist is empty | services/api, Unleash, apps | E2E, API tests | F5 acceptance, F6; fact flip-minta-uang-domain |
| M-055 | QRIS integrity: EMVCo-level validator (TLV, CRC-16 in tag 63, tag order, currency 360, country); the original image stored and shown unmodified, no overlays or branding in the QR area, no injected amounts; the Rp10.000.000 limit warning comes from remote config | packages/domain, apps | Unit and property tests | F5, F6; facts qris-payload-validation, qris-no-modification, qris-limits-fees |
| M-056 | Exact amounts: the copied amount equals the obligation as plain digits; pay-sheet details are fetched fresh from the server, never from a stale cache | apps/mobile, packages/domain | Mobile E2E | F5 acceptance |

### 7.6 Social and abuse

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-057 | Nudge and reminder limits: "Ingatkan" at most once per 12 hours per obligation under a row lock; circle schedules default to day 1, 3 and 7; quiet hours 21:00 to 08:00 local; per-recipient daily cap and per-thread mute (cap value in remote config) | services/api, services/worker | Integration tests with a fake clock | F4 |
| M-058 | Anti-spam quotas: per-user and per-new-account caps on friend requests, invites, messages, bills and uploads (values in remote config, set in P4) | services/api | Integration tests | F2, F7 |
| M-059 | Abuse reporting and takedown: report and block on every social surface; admin queue with 24-hour and 4-hour timers for authority requests; staff actions audited | services/api, apps/admin | Admin E2E | F2; fact LEG-05 |
| M-060 | Contact discovery limits: picker-first with per-contact selection; E.164 normalization on the device; HMAC-SHA256 under a KMS-protected discovery key; only users with `find_by_phone`; non-matches discarded and never logged; caps per request and per day and limits per user, device and IP; only the public profile returned | apps/mobile, services/api, packages/db | Integration tests, `test:scrub`, P8 enumeration load test | F2; fact android-22-play-contacts-policy |
| M-061 | Insight card privacy: metrics built on the server from its own aggregates; `show_amounts` false by default with the database check `insight_cards_amounts_opt_in_check`; share image rendered on the device without account names or balances; audience and blocks enforced; cards deletable | services/api, packages/db, apps/mobile | Unit tests, `test:authz`, snapshot test of the share image | F2 acceptance |
| M-062 | Circle membership controls: invite expiry, maximum uses and approval; roles gate settings and removals; leaving or removal ends circle-grant visibility at once; "Sudah keluar" access limited to bills with open balances | packages/backend, packages/db | `test:authz` | F7 |

### 7.7 Processors and telemetry

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-063 | Neutral push: provider payloads carry a notification id, a category and neutral localized text only; direct FCM and APNs, no Expo push service (fact MOB-20); details fetched after authentication; iOS web pushes always visible (fact ios-09-web-push) | services/worker | `test:scrub` over every push template, `test:authz` push rows | §4 Push, F2; GAP-019 |
| M-064 | Telemetry scrubbing: Sentry with `dataCollection` set explicitly to collect nothing personal plus a `beforeSend` scrubber (fact S4-22); allowlist log redactor that masks digit runs, phone numbers, emails and Rp amounts; allowlisted trace attributes; no debug logging in release builds | all services, apps | `pnpm turbo run test:scrub` | §4 Observability |
| M-065 | Analytics catalog: typed events with enums, booleans, bounded counts and durations only; pseudonymous rotatable id; the relay validates, drops unknown properties and strips IPs; vendor SDKs lint-banned outside the wrapper | packages/validation, services/api | Catalog unit tests, `test:scrub` | §1 metrics; fact S4-23 |
| M-066 | Processor minimization and transfer register: each foreign processor receives only what its function needs; egress allowlist limited to processors in the register; each is enabled in production only after its transfer basis is recorded | Operations, infra/terraform | Review before enabling each processor | §4; GAP-037 |

### 7.8 Device and platform

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-067 | Screen protection: FLAG_SECURE on the PIN pad and on every screen showing a full account number, including the unmasked pay sheet; iOS app-switcher protection | apps/mobile | Device E2E (`pnpm --filter @finly/mobile test:e2e`) | F9; fact android-18-biometric-flag-secure |
| M-068 | Local data protection: SQLCipher with a random key in secure storage; the local database and queues excluded from OS cloud backups (mechanism unverified, P1); wiped on sign-out | apps/mobile | Device tests | §4; ADR-022 |
| M-069 | Clipboard hygiene: copy only on an explicit tap; clear a Finly-copied value after a short timeout if the clipboard still holds it; mark it sensitive where the platform supports that (API unverified) | apps/mobile | Device tests | F5 |
| M-070 | Share extension and App Intent: the extension has no JavaScript and no network and writes only to the App Group; drained files deleted; file protection class chosen in P3 (unverified); the App Intent only enqueues and stays behind `capture.ios_app_intent` | apps/mobile targets and app-intents | Device tests | F1; facts ios-03-app-intents-text, ios-04-share-extension-memory |
| M-071 | Deep links: verified Universal Links and App Links from Finly's own domain (GAP-044); links only navigate and every action needs an in-app confirmation; parameters validated; the clipboard is read only on user action ("Punya kode undangan?") | apps/mobile, apps/web | Unit tests, E2E | §4 Deep links; fact android-20-firebase-dynamic-links |
| M-072 | Restricted permission guard: the merged manifest must not contain READ_SMS, RECEIVE_SMS, RECEIVE_MMS, RECEIVE_WAP_PUSH, BIND_ACCESSIBILITY_SERVICE, QUERY_ALL_PACKAGES, READ_CONTACTS or READ_PHONE_NUMBERS | apps/mobile CI | `pnpm --filter @finly/mobile check:android-manifest` | §3.2; facts android-13-play-sms-policy, android-14-play-accessibility, STORE-01 |
| M-073 | Listener health: last captured time, access check, `requestRebind` on disconnect, Beranda warning, low-RAM devices routed to email | notification-capture, apps/mobile | Instrumentation and device tests | F1 acceptance, §3.2; fact android-10-nls-lowram-rebind |

### 7.9 Platform and operations

| Id | Control | Implemented in | Verified by | Spec |
|---|---|---|---|---|
| M-074 | Field encryption: per-user KMS-wrapped data keys; AES-256-GCM with additional data bound to table, column and row; blind indexes under separate per-purpose keys, owner-scoped for account numbers; crypto-shredding on deletion; separate keys per environment | packages/backend, packages/db, infra/terraform | Unit tests (tampered data, copied ciphertext), integration tests, restore drill | §4 Data; ADR-013 |
| M-075 | Key and secret governance: least-privilege KMS key policies per service and role; disabling or deleting keys restricted to break-glass with alarms and a deletion waiting period (details unverified, P0 cloud spike); unwrapped keys cached briefly in memory only; provider secrets in Secrets Manager, injected at start; no secrets in the repository | infra/terraform, packages/backend | Terraform review, secret scanning (8.5), P8 penetration test | §4 Data |
| M-076 | Network segmentation: only the load balancer is public; WAF; TLS on every hop that supports it, with RDS and Valkey in-transit settings confirmed in P0 (unverified); private subnets; ML reachable from the worker only; egress through NAT limited to the transfer register | infra/terraform | Terraform plan review, configuration scanner (tool unverified), penetration test | §4 |
| M-077 | Rate limits and quotas: edge limits in the WAF; per-route limits in Valkey with `429 rate_limited` and `Retry-After`; request size limits; per-user quotas on receipt extractions, imports and exports; per-user socket caps | services/api, infra, services/worker | Integration tests, P8 load tests | §4 |
| M-078 | Worker resilience: a queue per job type, concurrency limits, job timeouts, bounded retries with backoff, dead-letter with alerts; outbox re-dispatch after Valkey loss; `noeviction` with memory alarms (fact INF-04) | services/worker, infra | Integration tests, Valkey restart test (P4 checkpoint) | §4 |
| M-079 | Parameterized data access: Drizzle queries only, on drizzle-orm 0.45.3 or later, which includes the 0.45.2 SQL-injection fix (fact S4-14); hand-written SQL only in reviewed migrations; lint bans string-built SQL | packages/db, packages/backend, tooling/eslint-config | Lint, review | §4 Data |
| M-080 | Dependency policy: pinned versions and a frozen lockfile; pnpm `minimumReleaseAge` and an `allowBuilds` allowlist; Renovate with a security fast lane (Next.js security releases, fact S4-05; the socket.io patch check, fact S4-10); a dependency register with licences (GAP-042); SCA over npm, Gradle, CocoaPods and uv lockfiles and container images (tool unverified) | tooling, CI | CI jobs (8.5) | §0.7, §0.9 |
| M-081 | Build and release integrity: protected `main` with required review and green gates; production images built only by CI from `main` and tagged by commit; EAS builds started from CI; EAS Update off in production (ADR-054, fact MOB-08); release signing keys held by the store or EAS signing services (details unverified); an SBOM per release (tool unverified) | CI, EAS | Release checklist | §0.6, §4 EAS |
| M-082 | Environment separation: mocks refuse to start in production; seed refuses staging and production; reserved demo numbers and addresses are never messaged; no production data in other environments | packages/backend, packages/db | Startup tests | §0.10 |
| M-083 | Feature-flag safety: unverified integrations default off with fail-closed compiled defaults; security controls (allowlist, scrubbing, authorization, step-up) are never behind flags; the Unleash admin interface is reachable only from the staff network behind SSO (Unleash SSO support unverified); flag changes mirrored into `audit_logs` | infra, services/api | Integration tests, configuration review | §4 Feature flags, §0.5 |
| M-084 | Staff least privilege: roles `support`, `compliance`, `parser_ops`, `admin`; no default access to users' financial data; access to a user's records needs a reason and a time-limited grant in `audit_logs`; reads through audited views (`finly_admin_ro`), writes only to workflow tables (`finly_admin_rw`); admin routes never return revealed payment details or raw capture payloads; alerts on unusual volume; periodic access review | apps/admin, services/api, packages/db | `test:authz` staff rows, `test:rls` | F20; ADR-051 |
| M-085 | Append-only security audit: `audit_logs` rejects UPDATE and DELETE and holds ids and enums only; covers sign-ins, device approvals, step-up, reveals, phone and email changes, exports, deletion steps, staff access, registry releases and flag changes; a copy goes to a separately protected store (mechanism unverified, P8) | packages/db, packages/backend | `test:invariants` | §5 AuditLog |
| M-086 | Backups and restore: encrypted backups kept in ap-southeast-3; a restore replays completed deletions before traffic is enabled; restore drills run the invariants | infra, packages/db | Restore drill (P8) | DATA_MODEL 7.3 |
| M-087 | Privacy Center functions: export and account deletion in the app and on the web, after step-up and outside the SecurityLock; the deletion job revokes Apple tokens, hard-deletes, destroys the data key and pseudonymizes references in other users' records; consent withdrawal applies at once | services/api, services/worker, apps | Integration tests, E2E | F19; facts android-12-play-prominent-disclosure, ios-05-guideline-4-8 |
| M-088 | PDP workflows: `data_subject_requests` with 3x24-hour due times in the admin queue; a breach runbook with 3x24-hour notices to data subjects and to the authority; the DPIA built from this document | apps/admin, operations | Admin E2E, P8 tabletop exercise | §1; facts LEG-01, LEG-03 |
| M-089 | Security monitoring: alerts on sign-in anomalies and new-device bursts, reveal spikes, payment-method changes followed by reveals, OTP conversion drops, contact-discovery volume, guest-route 404 bursts, staff access, registry releases, flag changes, aggregate mismatches and outbox lag | Observability | Alert tests in staging | §4 Observability |
| M-090 | Web hardening: CSP, HSTS, `frame-ancestors 'none'`, `Referrer-Policy`, `nosniff`; responses with personal data are `no-store` and the service worker caches only the app shell; if the web session uses cookies they are HttpOnly, Secure and SameSite with CSRF protection (mechanism fixed in API.md) | apps/web, apps/admin, services/api | Web and admin E2E header checks; DAST in staging (tool unverified) | §4 apps/web |
| M-091 | Consent and transparency: prominent disclosure with an explicit "Setuju" immediately before Notification Access; `consent_records` with version and screen; "Yang kami baca" (sources, channels, last event, retention); per-channel pause; onboarding says plainly that iOS cannot read notifications | apps, services/api | Mobile E2E; Play policy checklist | §3.1, §3.2, F1.10; fact android-12-play-prominent-disclosure |

---

## 8. Security testing plan

### 8.1 Authorization matrix (F6 acceptance)

`pnpm --filter @finly/api test:authz` runs against the local stack with a DEMO fixture world.

- **Surfaces.** Every REST route in the emitted OpenAPI document, every realtime event type and room join, every push template, every export kind (`privacy_export`, `report_csv`) and every guest route.
- **Viewers.** Owner; grantee through `all_friends`, `circle`, `user` and `bill` grants; circle member without a grant; member who left ("Sudah keluar"); friend; stranger; blocked user; viewer whose grant was just revoked; viewer without recent authentication; viewer under a SecurityLock; the owner on a device pending approval (M-007); guest with the right token, another participant's token, an expired and a revoked token; capture credential; each staff role; user token on `/admin/v1` and staff token on `/v1`.
- **Assertions.** The status code matches the matrix; no response, event, push payload or export for an unauthorized viewer contains a field of the revealed payment-method schema, an account number, a holder name or another user's amounts; realtime joins are refused; guests see only their own share.
- **Completeness.** The suite fails when a route, event type, push template, export kind or guest route has no matrix row, so a new surface cannot ship untested (M-017).
- **Gate.** Required in CI from P1; the full F6 matrix is the P5 checkpoint.

### 8.2 Notification allowlist instrumentation test (F1 acceptance)

`pnpm --filter @finly/mobile test:android:device` (Gradle `connectedDebugAndroidTest`).

- Debug builds accept a registry signed with the local test key that allowlists a test package; release builds do not.
- A helper test app outside the allowlist posts notifications carrying a sentinel string, including one titled like a bank. The test asserts the sentinel never appears in `capture_queue.db`, the SQLCipher database, app files, shared preferences, the app's logcat output, WorkManager work or requests seen by a local mock API.
- Further cases: an allowlisted test package flows through within the time budget; a re-signed copy of it is dropped (M-037); a paused channel drops; the F9 self-test allows only the app's own package during the test; OTP-shaped and promotional texts are dropped (M-038), while other unmatched texts from an allowlisted package reach the Review Inbox as unknown formats (F1.4); raw text is gone after TTL, "Hapus data mentah" and sign-out.
- Device matrix: a low-RAM API 29 profile (email routing), Android 15, 16 and 17 for OTP redaction (fact android-11-sensitive-notifications), plus a physical device for the P2 checkpoint. A code-review checklist for the listener complements the test (F1 acceptance says "instrumentation test plus code review").

### 8.3 OTP, lockout and step-up tests (F9 acceptance)

Unit and integration tests with a fake clock (`pnpm --filter @finly/api test:integration`):

- OTP: 6 digits; rejected after 5 minutes; locked after 5 attempts; resend refused before 30 s, 60 s and 5 min; per-number, per-device and per-IP limits; non-+62 numbers refused by default; identical responses for existing and new numbers; a consumed code cannot be reused.
- PIN: delays grow after 5 wrong PINs; the tenth sets `requires_full_sign_in` and revokes sessions; the local verifier on the phone matches (device test).
- Step-up: each guarded action returns `403 recent_auth_required` without a grant, succeeds inside the window, fails after expiry, fails with a grant from another session, and fails on nonce reuse.
- SecurityLock: payment-method changes and exports return `423 security_locked` for 24 hours after a phone or email change and succeed afterwards; the old channel receives a notice.
- The SIM-swap sequence of abuse case 2 as one scripted test encoding M-007's default (`403 device_not_trusted` on each 1.3 action from a pending device; PIN self-approval only when no other trusted device is active), updated when 9.2 item 1 is decided.

### 8.4 Fuzzing

Property-based and coverage-guided fuzzing; the libraries are unverified and chosen in P0 (TypeScript) and P2 (Kotlin). Short budgets run in PRs, longer ones nightly; every crash becomes a synthetic corpus sample.

| Target | Property |
|---|---|
| TypeScript template interpreter, normalizers (`amount_id`, `date_id`), template schema, regex-dialect checker | No crash, output within the bounded schema (M-041), evaluation within the time budget (M-042) |
| Kotlin interpreter, differentially against the TypeScript one | Identical output for the same generated inputs |
| Money parser and shorthand ("50rb", "1,2jt") | Round-trips, never produces a non-integer or negative amount |
| QRIS TLV parser and CRC | No crash; any byte change fails the CRC |
| MIME handling in inbound-email | No crash or unbounded memory on malformed or oversized mail |
| CSV and PDF statement extraction (library unverified, P3) | No crash; rows validated before becoming captures |
| Image decode path in the worker | No crash within memory limits |
| zod schemas for ML responses | Malformed or adversarial outputs are rejected, never partially applied |

### 8.5 Dependency and secret scanning

- SCA on every PR and nightly over the pnpm lockfile, Gradle, CocoaPods, the uv lockfile and container images; a known critical or high issue with a fix blocks merge (M-080). Tools unverified, chosen in P0.
- Secret scanning on every push and once over the full history; secrets found are rotated, not only deleted (M-075).
- Licence check against the dependency register (GAP-042).
- Lint rules as security checks: no string-built SQL, no raw HTML rendering, analytics SDK ban, `@react-navigation/*` ban, no network clients in handoff code.
- `pnpm --filter @finly/mobile check:android-manifest` on every mobile build (M-072).

### 8.6 Other suites

| Suite | Proves | Command or activity |
|---|---|---|
| RLS | Policies hold for every role | `pnpm --filter @finly/db test:rls` |
| Ledger invariants | Unbalanced entries fail at commit; posted lines and audit rows are immutable | `pnpm --filter @finly/db test:invariants` |
| Scrubbing | Logs, errors, traces, push templates and analytics events carry no PII or amounts | `pnpm turbo run test:scrub` |
| Conformance and templates | Interpreters agree; templates meet the dialect and signature rules | `pnpm conformance`, `pnpm --filter @finly/parsers templates:check` |
| Email spoofing fixtures | M-045 and M-046 | `pnpm --filter @finly/api test:integration` with the inbound-email mock |
| Mobile platform checks | Screen protection, secure storage options, Keychain wipe after reinstall, backup exclusion, biometric enrolment change | Device tests, `pnpm --filter @finly/mobile test:e2e` |
| DAST | Web, admin, guest page and API in staging | Tool unverified, P8 |
| Infrastructure checks | Public access, security groups, key policies | Terraform plan review and scanner (tool unverified) |
| Load and abuse | OTP pumping, contact-discovery enumeration, guest scraping, socket floods | P8 load tests against mocks |
| Restore drill | Deletions replayed, invariants hold | P8 |
| Breach tabletop | 3x24-hour notices can be met (fact LEG-01) | P8 |

### 8.7 Penetration test before launch

- An independent tester runs a penetration test in P8, before public launch, covering the Android and iOS apps, the API and realtime gateway, the web app, PWA and guest page, the admin console, the inbound email pipeline and the AWS configuration.
- The brief includes abuse cases 1 to 15, bypass attempts against the authorization matrix and step-up, and tampering with registry releases.
- All critical and high findings are fixed and retested before launch; accepted medium findings are recorded here with an owner. A focused test of authentication, authorization and guest links before the external beta is recommended.

### 8.8 By phase

| Phase | Security gates added |
|---|---|
| P0 | `test:scrub`, lint security rules, SCA and secret scanning, manifest check, OpenAPI route registry, KMS and network policy review |
| P1 | OTP, PIN, SecurityLock and step-up suites; `test:rls`; `test:invariants`; `test:authz` skeleton; biometric device spike |
| P2 | Allowlist instrumentation test, conformance, template fuzzing, registry signature tests, certificate check spike (M-037) |
| P3 | Email spoofing fixtures, MIME fuzzing, retention time-travel test, statement parser fuzzing |
| P4 | Realtime and push authorization rows, discovery limits, Valkey restart test |
| P5 | Full F6 matrix, guest rows, payment-method change and acknowledgement tests |
| P7 | Export and deletion tests in app and web, admin staff rows |
| P8 | Penetration test, DAST, load and abuse tests, restore drill, breach tabletop, every M-NNN confirmed verified |

---

## 9. Residual risks, proposals and deviations

### 9.1 Residual risks rated High or Medium that need an owner

| Risk | Rating | Owner | Closes with |
|---|---|---|---|
| SIM swap: the 24-hour lock does not fire, pending-device rules are only an engineering default, and PIN reset and recovery are unspecified (abuse case 2) | High | Product | 9.2 item 1 |
| Fake app with a bank's package name on a phone without the real app (abuse case 8) | Medium | Engineering | M-037 proven in the P2 spike |
| OTPs and promotions from allowlisted apps queued on Android 14 and lower | Medium | Engineering, product | M-038 with real samples (GAP-045) |
| Payment-method swap by a real payer; new methods bypass the 72-hour warning (abuse case 3) | Medium | Product | Proposal 9.2 item 3; Level 3 (GAP-030) |
| Forwarded guest links (abuse case 4) | Medium | Product | GAP-017 |
| Non-field-encrypted amounts, merchants and messages exposed by a database leak | Medium, accepted | Engineering | ADR-013 trade-off |
| api and worker can unwrap every user's data key | Medium | Engineering | M-075, M-089 |
| OTP vendor data location and foreign-processor transfers | Medium | Legal | GAP-043, GAP-037 |
| ML input retention | Medium | Product | GAP-005, GAP-006 |
| Compromised phone OS | Medium, accepted | n/a | Out of Finly's control |

### 9.2 Proposed questions for OPEN_QUESTIONS.md (not yet numbered)

1. **New-device approval (F9): API.md section 6, question 1.** This document does not propose separate options; the question gets its GAP id when OPEN_QUESTIONS records it, and M-007 applies its engineering default (API 1.2). Threat-model input for that decision (abuse case 2):
   - F9 calls the 24-hour lock "a defense against SIM swaps", but it fires only on a phone or email change, and a SIM-swap attacker keeps the number.
   - Under the default, a pending device reads everything outside API 1.3, and remote sign-out (`DELETE /v1/devices/{deviceId}`) is not a 1.3 action, so it can sign out the victim's trusted devices and then needs only the PIN to approve itself. Recommendation: a pending device may not revoke other devices.
   - F9 does not say how a forgotten PIN is reset or how a user with no remaining device recovers, and DATA_MODEL does not say whether `pin_credentials.failed_attempts` survives a full sign-in. Recommendation: no PIN reset by phone OTP alone; reset from a trusted device, or through a second verified channel followed by a 24-hour SecurityLock that also covers reveals, with notices on every channel; the wrong-PIN count is not reset by signing in again.
   - Deciding these closes the High risk in 9.1 and unblocks the P1 recovery tasks.
2. **MISSING REQUIREMENT: Android Recents thumbnail (F9).** F9 asks for iOS app-switcher hiding and FLAG_SECURE on two kinds of screens. On Android the Recents thumbnail still shows the last screen.
   - Option A: as F9 is written.
   - Option B: also hide the Recents thumbnail app-wide on Android 13 and later with `setRecentsScreenshotEnabled(false)`, which affects only the thumbnail and still allows screenshots (fact android-18-biometric-flag-secure).
   - Recommendation: B.
3. **MISSING REQUIREMENT: payment-method change notices (F6).** F6's 72-hour warning covers changes to an account number or holder name, not a method newly added or newly granted while the viewer has open obligations to its owner.
   - Option A: apply the same 72-hour warning and acknowledgement to methods added or newly granted during open obligations, and send affected participants an in-app notification (neutral push, M-063).
   - Option B: F6 as written.
   - Option C: A, plus a reveal history for the owner ("who revealed my account, when").
   - Recommendation: A.
4. **Input to GAP-006:** until §8.3 is restored, AI-fallback and OCR-derived candidates are excluded from auto-confirm rules (M-032), in addition to unverified and redacted candidates. Product may choose to allow them once §8.3 defines the fallback.
5. **Input to GAP-017:** a guest link is a bearer capability that reveals the payer's bill-granted account to whoever holds it. The options there could add a light check before reveal (for example the last digits of the phone number the creator entered) or a short expiry.

### 9.3 Proposed decisions for DECISIONS.md

- **ADR-025 amendment:** the runtime allowlist is the intersection of the signed registry and the release's compiled package list (M-036), and verified identifiers carry signing-certificate digests (M-037). New packages then need an app release; templates stay hot-updatable.
- **ADR-024 addition:** drop rules before queueing, limited to OTP-shaped and promotional texts (M-038), and the capture credential as API 1.2 defines it, with one change: a 7-day lifetime reissued when the app starts, instead of "until its session ends", because the credential is a bearer token and a copy would otherwise work for as long as a 60-day sliding session (M-040). Captures wait in the encrypted queue when it has expired. API 1.2 needs that lifetime, and ARCHITECTURE 4.1's "device-bound" and "captures batch endpoint only" wording should follow API 1.2.
- **New ADR, transport security without certificate pinning in v1:** TLS with platform trust stores and HSTS on web. The signed registry is the only pinned channel. Pin-rotation failures would lock out users on phones that update rarely, while the most sensitive hot-update channel is already signed end to end. Revisit after the P8 penetration test.
- **New ADR, two-person rule** for template approval, registry releases and template flag changes (M-044).
- **ADR-013 addition:** KMS key-disable and key-deletion restrictions (M-075).
- **New ADR in P0:** security tooling for SCA, secret scanning, fuzzing, infrastructure scanning and DAST, all unverified today.

### 9.4 Proposed DATA_MODEL changes

- `source_identifiers.signing_cert_sha256` (M-037).
- Extend the auto-confirm check to AI-fallback and OCR-derived candidates. `parser_kind` lives on `capture_events`, so this needs a trigger or a copied column (M-032).
- If 9.2 item 1 adopts a lock after a PIN reset: `security_locks.reason` gains `pin_reset`, and `scopes` gains `reveal`.

### 9.5 Deviations from the planning brief

- Adds the handling label "secret" for credentials and key material inside DATA_MODEL's `internal` class (2.1).
- Uses local labels A1 to A14, TA1 to TA12 and TB1 to TB11, which the brief's id scheme does not define; other documents should cite only M-NNN.
- M-036 narrows ADR-025: new Android packages need an app release rather than a registry update alone.
- M-038 reads F1.4's "unknown formats" as unknown transaction formats: OTP-shaped and promotional texts from allowlisted apps are dropped in memory instead of reaching the Review Inbox. Every other unmatched text still goes there.
- M-032 applies an engineering default beyond the brief: AI-fallback and OCR-derived candidates are never auto-confirmed, pending GAP-006.
- Adds CI activities that the brief's command list does not name (fuzzing, SCA, secret scanning, DAST, infrastructure scanning). Their commands are fixed in P0 and recorded in AGENTS.md.
