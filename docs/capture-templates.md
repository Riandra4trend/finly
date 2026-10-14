# Capture templates: from a real sample to a verified template

Finly records a bank or e-wallet payment by itself only when it can read the bank's notification or email with certainty. That certainty comes from a **parser template** (a pattern for one message type of one app or sender) that has been checked against **real, consented, redacted samples**. Today only DEMO templates exist, because no real sample has been provided yet (GAP-045). This document explains what happens to a real notification or email today, which samples the product owner should provide, how to redact them, and how a developer turns them into a verified template.

The rule behind all of it is SPEC §0.5: bank notification texts, email templates, package names and sender domains come from primary sources or real samples, never from guesses. A template is never written from a remembered or imagined format.

## What happens today

| Channel | Real bank or e-wallet today | With a verified template |
|---|---|---|
| Android notification from an allowlisted app (the packages in `CAPTURE_SOURCE_SEED`, each with a VERIFIED_FACTS id) | Captured after the user's consent, read by the heuristic extractor with low confidence (direction at most 0.7), and kept in the Review Inbox for the user to confirm | Read by the template with confidence 0.95; recorded automatically when the user has an auto-confirm rule for that source, otherwise kept in the Review Inbox with the fields filled in |
| Android notification from any other app | Dropped on the phone before it is stored or sent | Same: a new app needs its package verified first |
| Email forwarded to the user's Finly address from a bank sender | Dropped, because no real sender domain is verified | Accepted when the From domain is a verified sender domain; recorded automatically only when DKIM passes (aligned with From) or a trusted forwarder's ARC seal vouches for it, and a rule exists |
| Email that fails DKIM | Not applicable (dropped) | Kept in the Review Inbox, never auto-confirmed |
| iOS | Apps cannot read other apps' notifications | Email forwarding is the iOS path |

Gmail is a further blocker for email forwarding: before Gmail forwards anything, it mails a confirmation code to the Finly address, and Finly shows that code only when `FORWARDING_CONFIRMATION_DETECTION` is on with Gmail's sender verified (`FORWARDING_CONFIRMATION_SENDERS`), which it is not yet (GAP-045). So a Gmail user cannot finish the forwarding setup today. Outlook rules need no code.

When the same payment arrives as a notification and as an email, Finly records it once: the second copy is merged into the first (same direction and amount within 15 minutes, with compatible account hints and references).

An auto-confirm rule records a capture only when all of these hold, and otherwise the capture waits in the Review Inbox:
- the channel is an Android notification from a verified package, or an email that passed DKIM aligned with its From domain
- the amount and direction come from a template (confidence at least `AUTO_CONFIRM_MIN_CONFIDENCE`, 0.9; the heuristic never reaches it)
- the user has mapped the source to one of their accounts
- the category prediction is at least 0.5 confident
- it is not a transfer between the user's own accounts and has no bill or settlement suggestion
- the user's rule for that source allows the direction and the amount

## The samples to provide

For each of the eight sources below, provide six samples: three notifications and the three matching emails (QRIS payment, outgoing transfer, incoming transfer). If the bank or e-wallet sends no email for one of them, write "no email" for that cell instead: that is useful information too.

| Bank or e-wallet | Android app the notification must come from (verified package) | Notifications | Emails |
|---|---|---|---|
| BCA | BCA mobile (`com.bca`) or myBCA (`com.bca.mybca.omni.android`); say which one | QRIS payment, outgoing transfer, incoming transfer | the same three |
| Mandiri | Livin' by Mandiri (`id.bmri.livin`) | QRIS payment, outgoing transfer, incoming transfer | the same three |
| BRI | BRImo (`id.co.bri.brimo`) | QRIS payment, outgoing transfer, incoming transfer | the same three |
| BNI | wondr by BNI (`id.bni.wondr`) or BNI Mobile Banking (`src.com.bni`); say which one | QRIS payment, outgoing transfer, incoming transfer | the same three |
| GoPay | GoPay (`com.gojek.gopay`) | QRIS payment, money sent to another account, money received | the same three |
| OVO | OVO (`ovo.id`) | QRIS payment, money sent to another account, money received | the same three |
| DANA | DANA (`id.dana`) | QRIS payment, money sent to another account, money received | the same three |
| ShopeePay | ShopeePay (`com.shopeepay.id`) or Shopee (`com.shopee.id`); say which one | QRIS payment, money sent to another account, money received | the same three |

That is 48 samples. Add one more: the **Gmail forwarding-confirmation email** that Gmail sends when the Finly address is added as a forwarding address (saved as an `.eml` with its headers, the code replaced by made-up digits of the same length). Its sender and DKIM domain let the confirmation detection be verified and switched on, which unblocks Gmail forwarding.

Name each one `<source>.<kind>.<channel>.<n>`, for example `livin.qris.notification.1`, `livin.transfer_out.email.1` or `dana.transfer_in.notification.1`, where the source is the code of the app's capture source (`bca_mobile`, `mybca`, `livin`, `brimo`, `bni`, `gopay`, `ovo`, `dana`, `shopeepay`).

A second sample of the same kind on another day (or with a fee, or a different amount size) makes a template sturdier, but one of each is enough to start.

If a notification comes from an app that is not in the table (for example GoPay payments notified by the Gojek app), say so: that app's package has to be verified and added to VERIFIED_FACTS before Finly may listen to it.

### How to capture a notification

- Copy the exact title and text of the notification as Android shows it expanded. When notification history is switched on (Settings, Notifications, Notification history), Android keeps the text of recent notifications there
- Note the app that posted it (long-press the notification to see the app) and the time it arrived
- A screenshot of the expanded notification is a good companion, but the text itself is what the template reads

### How to capture an email

- Save the original message (in Gmail: the three-dot menu, then "Download message", which gives an `.eml` file). The headers matter: the From address, the `DKIM-Signature` domain (`d=`) and the `Authentication-Results` line
- Provide the redacted text body and, separately, the From address domain and the DKIM domain exactly as the headers show them. The sender domain becomes a verified fact only from these headers

## Redaction rules

Redact before a sample leaves the phone or the mailbox, and keep everything else exactly as it was, character for character.

- **Account and card numbers:** keep the last four digits and replace the rest with `x`, as in `xxxx1234`. If the bank already masks the number, keep its mask unchanged
- **Names of people** (yours, recipients, senders): replace them with capital placeholders such as `NAMA PENERIMA` or `NAMA PENGIRIM`, keeping the word count when you can. A business or merchant name can stay unless it names a person
- **Phone numbers and email addresses:** replace them with `08xx-xxxx-xxxx` and `nama@contoh.example`
- **References and transaction ids:** replace the digits with made-up digits of the same length. List any made-up number of ten digits or more exactly as the text writes it (with its spaces or hyphens), so the redaction check accepts it
- **Balances:** replace them with a made-up balance written in the same format (same separators, same decimals)
- **Amounts, dates and times:** you may keep them or change them, but keep the exact format ("Rp1.250.000,00", "IDR 1,250,000.00", "13/10/2026 09:41 WIB")
- **Everything else stays byte for byte:** words, punctuation, capital letters, line breaks, emoji and spacing. A template reads the structure, so a tidied-up sample is useless

The corpus test rejects a sample that still contains a number of ten or more digits, also when single spaces or hyphens group it, as account, card and virtual-account numbers often are (`0123-01-012345-50-1`, `123-00-1234567-8`, `4111 1111 1111 1111`). Amounts grouped with dots or commas (`Rp1.250.000,00`) and dates and times (`13-10-2026 09:41`) are not counted. It also rejects an Indonesian phone number and an email address outside the reserved `.example` domains. Names cannot be found automatically: a person checks them.

### Consent

- Samples from the owner's own accounts carry the owner's consent with a reference such as `owner 2026-10-20`
- A sample from anyone else needs that person's explicit written consent first (GAP-045 option A). Keep the consent record outside the repository and put only its reference in the sample
- Nothing unredacted is ever committed, pasted into an issue or sent to a model

## From sample to verified template (developer steps)

The pieces live in `packages/parsers`:

| File | What it holds |
|---|---|
| `src/corpus.ts` (`@finly/parsers/corpus`) | The sample format (`CorpusSample`), the redaction scan (`findUnredacted`), `checkSample`, which runs a sample through the real `parseCapture` pipeline and compares every expected field, and `sourceMismatches`, which checks templates and samples against the capture sources' verified identifiers. A separate entry point, so none of it ships in the app |
| `src/samples.ts` (`@finly/parsers/samples`) | `VERIFIED_SAMPLES`, the redacted samples. Only tests import it, so samples never ship in the app or the API |
| `src/verified.ts` | `VERIFIED_TEMPLATES`, the verified templates; the API serves them to phones in every environment, unlike the DEMO templates |
| `src/corpus.test.ts` | Fails when a verified template has no sample, a sample is not read by the template it names, a field differs, the confidence is too low for auto-confirm, or a sample is not redacted |
| `services/api/src/modules/captures/verified-sources.test.ts` | Fails when a verified template or sample names a source code that is not in `CAPTURE_SOURCE_SEED`, a package that is not one of that source's `androidPackages`, or (emails) a sender domain that is not one of its `emailSenderDomains`. Such a template would pass the corpus test and still never apply in production |

Steps for one message type:

1. Add each redacted sample to `SAMPLE_INPUTS` in `src/samples.ts`: the id, the capture source code and kind, the channel, the package (notifications) or the DKIM-verified sender domain (emails), the title and text, when it arrived, the consent reference, any made-up long numbers under `syntheticNumbers`, and under `expected` the template id with the amount in sen, the direction, and every other field the text contains (channel type, merchant or counterparty, account hint, reference, fee, balance, time)
2. Write the template in `VERIFIED_TEMPLATE_INPUTS` in `src/verified.ts`. Use the DEMO templates in `src/demo-payments.ts` as the model: `id` as `<source>.<kind>` (or `<source>.email_<kind>`), `version: '1'`, `demo: false`, the capture source code, the channels it applies to, a `match` that names the verified packages (notifications) or a stable first line (emails), and one pattern per variant with named groups (`amount`, `direction`, `date`, `time`, `account`, `counterparty`, `merchant`, `reference`, `balance`, `fee`). Set a fixed `direction` and `channelType` when the message type implies them
3. Run `pnpm --filter @finly/parsers test`. Every sample must pass, and the existing DEMO and parser tests must stay green. The template's `sourceCode` must be the capture source's code exactly (`bca_mobile`, not `bca`)
4. For emails only: record the sender domain as a fact in `docs/research/VERIFIED_FACTS.md` (from the sample's From and DKIM headers), then add it to that source's `emailSenderDomains` in `CAPTURE_SOURCE_SEED` (`packages/db/src/reference-data.ts`) with the fact id in `verifiedBy`. The API refreshes the capture sources' verified identifiers from `CAPTURE_SOURCE_SEED` at every start, production included, so the domain applies after the next deploy or restart (`prepareDatabase` in `services/api/src/runtime.ts`)
5. For Gmail forwarding: record Gmail's confirmation sender (From and DKIM domain of the sample) as a fact, set `FORWARDING_CONFIRMATION_SENDERS` and `FORWARDING_CONFIRMATION_LINK_HOSTS` from it, and turn on `FORWARDING_CONFIRMATION_DETECTION` (M-046)
6. Run the API tests (`pnpm --filter @finly/api test`, which include the source check above), bump the root version, and record the template, its samples and the fact ids in `docs/PROGRESS.md` and `docs/MVP-capture.md`

To switch a template off, set `enabled: false` on it (the kill switch) and redeploy the API: phones pick the change up with the next registry release (`GET /v1/registry/current`), without an app update. Signed releases, remote config and staged rollout are still deferred (`docs/MVP-capture.md`).

## DEMO formats for development

The DEMO sources `demo_bank` ("Bank DEMO") and `demo_ewallet` ("Dompet DEMO") exist only outside production. Their formats are synthetic, describe no real bank or e-wallet, and are always labelled DEMO.

| Payment | Notification template | Email template |
|---|---|---|
| QRIS payment from the bank | `demo_bank.qris` | `demo_bank.email_qris` |
| Outgoing transfer with a fee | `demo_bank.transfer_out` | `demo_bank.email_transfer` |
| Incoming transfer | `demo_bank.transfer_in` | `demo_bank.email_transfer` |
| Card or account debit and credit (older DEMO format) | `demo_bank.notif` | `demo_bank.email` |
| Top-up of an e-wallet from the bank | `demo_bank.topup` | none |
| E-wallet payment, QRIS or merchant | `demo_ewallet.payment` | `demo_ewallet.email_receipt` |
| E-wallet money sent and received | `demo_ewallet.transfer_out`, `demo_ewallet.transfer_in` | none |
| E-wallet top-up received | `demo_ewallet.topup` | none |

The DEMO email senders are `demo-bank.example` and `demo-ewallet.example` (reserved by RFC 2606, so no real mail can come from them). Ways to try them:
- `/capture/simulate` (development only) lists every DEMO fixture and runs it through the same phone pipeline as the Android listener
- `/capture/setup/email` uploads a DEMO email to your own Finly address in development
- `POST /webhooks/inbound-email` with a raw DEMO message and the header `X-Finly-Inbound-Secret`, as described in `docs/MVP-capture-channels.md`

The DEMO month seed also gives Andi two captured payments: a Bank DEMO QRIS notification that his auto-confirm rule recorded (marked "Otomatis", "Tercatat otomatis dari notifikasi oleh aturanmu" in the detail) and a Dompet DEMO receipt email that he confirmed in the Review Inbox (marked "Email", "Dikonfirmasi di Review Inbox" in the detail). A capture is called automatic only when a rule recorded it.
