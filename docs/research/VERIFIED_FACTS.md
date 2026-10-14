# Verified external facts

Checked on 2026-09-28. Each fact was researched and then independently re-checked against primary sources. Re-verify before relying on anything older than 90 days.

**How to read this record**

- Each fact has an ID (for example `MOB-01`, `S4-11`, `flip-deeplink`, `LEG-02`). Use the ID when citing a fact in `docs/DECISIONS.md`, ADRs or tasks.
- **Status** says how well the fact is supported: `verified` (primary sources confirm it), `partially_verified` (some parts rest on secondary sources, missing documentation or an untested assumption), `unverified` (no primary source found).
- **Verdict** is the result of the independent re-check: `confirmed` (the research held), `corrected` (the research was fixed; the text below is the corrected version), `downgraded` (the status was lowered).
- Sources are primary unless marked **(secondary)**.
- Legal readings in this record are interpretations of the cited texts, not legal opinions. Items marked for counsel need Indonesian counsel before they are relied on.

**Contents**

1. [Summary](#summary)
2. [Conflicts with the spec](#conflicts-with-the-spec)
3. [Recommended version pins](#recommended-version-pins)
4. [Mobile stack](#mobile-stack)
5. [Web, backend and tooling](#web-backend-and-tooling)
6. [Platform capabilities and store policies](#platform-capabilities-and-store-policies)
7. [Payments and Indonesian identifiers](#payments-and-indonesian-identifiers)
8. [Compliance and infrastructure](#compliance-and-infrastructure)
9. [Still unverified](#still-unverified)
10. [Open questions](#open-questions)

---

## Summary

- **Flip "Request Money" may no longer exist, and "Buka Flip" cannot detect Flip on iOS.** On 2026-09-28 all six Flip help articles about "Minta Uang" returned "not found", and no primary source documents its link domain or format. The spec's flow that saves and validates Flip Request Money links (F5, F6) cannot be built as written: keep `flip_request_link` behind a default-off flag and ask Flip. Flip publishes no URL scheme, so on iOS "Buka Flip" can only go to `https://apps.apple.com/app/id1439301290`. On Android, use `getLaunchIntentForPackage("id.flip")` with a `<queries>` entry.
- **QRIS can only be validated at the EMVCo level.** Bank Indonesia releases the QRIS documents only to payment providers (PJSP) and licence applicants, and Finly is neither. Validate the TLV structure and the CRC-16 in tag 63, accept personal QRIS TUNTAS codes as well as merchant codes, never modify payloads, and warn when a share exceeds the Rp10.000.000 per-transaction QRIS limit.
- **OpenAPI 3.1 needs deliberate wiring.** `@nestjs/swagger` 12 defaults to OpenAPI 3.0.0, and Nest 12's built-in zod conversion targets the OpenAPI 3.0 dialect. A 3.1 contract needs `setOpenAPIVersion('3.1.0')`, an explicit zod-openapi converter and a CI validator. `nestjs-zod` does not support Nest 12.
- **Mobile baseline is Expo SDK 57** (React Native 0.86.3, React 19.2.3), with a device floor of iOS 16.4 and Android 7.0 (API 24). The New Architecture cannot be disabled. SDK 57 targets API 36, which meets Google Play's rule in force since 2026-08-31. Release builds must pass a 16 KB page-size check before 2027-02-01, and UIScene support (expo >= 57.0.23) should be enabled before the iOS 27 SDK becomes mandatory. SDK 58 is in beta and waits on React Native 0.88.
- **Biometrics and secure storage need crypto binding.** `expo-local-authentication` is a UI gate: it has no CryptoObject and allows a device-credential fallback unless disabled. Protect secrets with `expo-secure-store` `requireAuthentication`, which is bound to a BIOMETRIC_STRONG key. On Android, secure-store values are encrypted with a Keystore key but stored in SharedPreferences, not in Keystore.
- **Use Valkey where the spec says "Redis".** Redis 8 and later are RSALv2/SSPLv1/AGPLv3, and AWS ElastiCache offers no Redis 8. BullMQ 6 needs `maxmemory-policy noeviction`, which rules out ElastiCache Serverless, so use a node-based Valkey cluster. AWS Jakarta (`ap-southeast-3`) can host the whole stack, including inbound email through SES (API only, no SMTP endpoint in Jakarta).
- **Toolchain pins with traps.** Pin Node 24 LTS and move to Node 26 after it becomes LTS on 2026-10-28. TypeScript 7.0.2 is npm `latest` but has no programmatic API, so keep TypeScript 6.0.x resolvable for Nest, typescript-eslint and openapi-typescript. Next.js 16.3.6 fixes a critical RCE, and 16.3.7 ships on 2026-09-30. Sentry JS v11 collects request bodies, cookies and database query data by default, which breaks Finly's privacy rule unless `dataCollection` is set explicitly.
- **IDR minor units are sen.** ISO 4217 and dinero.js 2.0.2 both give IDR an exponent of 2, so the spec's rule means Rp 50.000 is stored as 5,000,000. The UI should format with 0 fraction digits and reject sub-rupiah input. This needs a recorded decision.
- **Indonesian law creates pre-launch work.** Under UU 27/2022, personal financial data is specific personal data, and full compliance has applied since 17 Oct 2024: plan a DPIA, a DPO, 3x24-hour breach and data-subject workflows, and a cross-border transfer register. PSE Lingkup Privat registration is required. The implementing regulation PP 33/2026 is unverified (reported in force 16 Jan 2027), the PDP agency does not exist yet, and a Permenkomdigi 9/2026 self-assessment deadline may already have passed (about 6 Jun 2026).
- **Android distribution constraints.** Android developer verification starts in Indonesia on 2026-09-30. An SMS-reading flavor needs a Play exception that requires "no alternative method", and its permissions are hard-restricted, so it cannot be sideloaded. Publish from a PT organization account with a D-U-N-S number on both stores.

---

## Conflicts with the spec

No fact in this research round carries the status `contradicts_spec`. The items below are the places where a verified fact contradicts a spec claim (first list) or changes how the claim must be implemented (second list). Spec text is quoted from `docs/SPEC.md`.

### Direct conflicts

**C1. Flip Request Money links** (facts `flip-minta-uang-feature`, `flip-minta-uang-domain`)

- Spec, F5 Known facts: "Flip's consumer app (Android package `id.flip`) handles inter-bank transfers and e-wallet top-ups, and offers "Request Money" links that a recipient creates to share their account details safely."
- Spec, F6: "a Flip Request Money link (validated against Flip's verified domains)".
- Correction: The package `id.flip` is confirmed. The "Minta Uang" feature is described only by 2022 news coverage. On 2026-09-28 Flip's help-center API returned "Data Data Article Not Found" for all six known articles, a guest search of the live help center for "minta uang" found nothing, and docs.flip.id does not mention it. The feature may have been retired. News sources describe the payers as other Flip users. No primary source gives a link domain or path, so "Flip's verified domains" cannot be defined.
- Sources: <https://customer.flip.id/help-center/knowledge/article-guest/10512339075353>, <https://customer.flip.id/help-center/knowledge/article-search-guest?title=minta%20uang>, <https://docs.flip.id/sitemap.xml>, <https://flip.id/.well-known/apple-app-site-association>, <https://www.antaranews.com/berita/3178977/flip-perkenalkan-fitur-baru-transfer-uang> (secondary), <https://www.tek.id/tek/cara-gunakan-fitur-minta-uang-di-aplikasi-flip-b2fsb9oUT> (secondary).
- Action: keep the `flip_request_link` method kind behind a default-off flag, keep the domain allowlist empty in remote config, reject that input until Flip confirms the feature and its domain.

**C2. "Buka Flip" on iOS** (facts `flip-ios-appstore-id`, `flip-deeplink`)

- Spec, F5 Level 1: "\"Buka Flip\" (opens Flip if installed, otherwise its store page; verify the official way to open it on each platform)".
- Correction: Flip publishes no URL scheme, so an iOS app cannot use `canOpenURL` to tell whether Flip is installed. The documented iOS route is the App Store link. flip.id universal links exist in Flip's apple-app-site-association file but are not documented for third parties, and none takes bank, account or amount parameters. Android works as the spec describes (see `android-open-installed-app`).
- Sources: <https://itunes.apple.com/lookup?id=1439301290&country=id>, <https://flip.id/.well-known/apple-app-site-association>, <https://docs.flip.id/sitemap.xml>.
- Action: on iOS, "Buka Flip" opens `https://apps.apple.com/app/id1439301290` until Flip confirms that a universal link may be used.

**C3. QRIS validation on upload** (facts `qris-standard-basis`, `qris-payload-validation`)

- Spec, F6: "a QRIS image (validated as a QRIS code on upload)".
- Correction: The QRIS-specific tag layout (for example the template carrying the NMID) is not public. The Penjelasan to Pasal 5 of PADG 21/18/PADG/2019 limits copies of the QRIS documents to PJSP and parties applying for an Issuer or Acquirer licence. Finly can validate EMVCo-level structure (TLV parsing, CRC-16 in tag 63, tag order, currency and country) but not QRIS-specific rules.
- Sources: <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf>, <https://www.hkma.gov.hk/media/eng/doc/key-functions/financial-infrastructure/infrastructure/retail-payment-initiatives/Common_QR_Code_Specification.pdf>.
- Action: build an EMVCo-level validator in shared domain code and keep any QRIS-specific checks behind a flag.

**C4. OpenAPI 3.1 as the contract** (facts `S4-11`, `S4-17`, `S4-18`)

- Spec, section 4 services/api: "REST with OpenAPI 3.1 as the contract."
- Correction: `@nestjs/swagger` 12.0.2 emits `openapi: '3.0.0'` by default. Nest 12's zero-config path for Standard JSON Schema libraries (which zod 4.6.5 implements) "requests the openapi-3.0 target", so it would put 3.0-dialect schemas into a 3.1 document. `nestjs-zod` 5.5.0 declares no Nest 12 support. A 3.1 document is achievable with `setOpenAPIVersion('3.1.0')` plus an explicit `standardSchemaConverter` that calls zod-openapi with `openapiVersion: '3.1.0'`, but this combination is untested. `openapi-typescript` 7.13.0 declares peer `typescript ^5.x`.
- Sources: <https://github.com/nestjs/swagger/blob/master/lib/fixtures/document.base.ts>, <https://docs.nestjs.com/openapi/introduction>, <https://registry.npmjs.org/nestjs-zod>, <https://registry.npmjs.org/zod-openapi/6.0.2>, <https://registry.npmjs.org/openapi-typescript>.
- Action: run a spike, and add a CI test that validates the emitted document as OpenAPI 3.1.

**C5. "Tokens and keys only in Keychain/Keystore"** (fact `MOB-16`)

- Spec, section 4 apps/mobile: "Tokens and keys only in Keychain/Keystore."
- Correction: With `expo-secure-store` on Android, values are stored in SharedPreferences, encrypted with AES/GCM/NoPadding under a 256-bit Keystore key. The key is in Keystore, the values are not. On iOS, Keychain items can survive uninstall and reinstall with the same bundle ID, which Expo says is "not guaranteed and you should never rely on" it.
- Sources: <https://docs.expo.dev/versions/latest/sdk/securestore/>, <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/android/src/main/java/expo/modules/securestore/encryptors/AESEncryptor.kt>.
- Action: state this accurately in the threat model, and wipe leftover Keychain items after a reinstall.

**C6. Class 3 biometrics through "the platform's local authentication"** (facts `MOB-15`, `android-18-biometric-flag-secure`)

- Spec, section 4: "Biometrics through the platform's local authentication." Spec, F9: "Android BiometricPrompt with Class 3 biometrics for sensitive actions".
- Correction: `expo-local-authentication` defaults to `biometricsSecurityLevel: 'weak'` and allows the device credential unless `disableDeviceFallback` is set, so strict Class 3 needs `{ biometricsSecurityLevel: 'strong', disableDeviceFallback: true }`. It calls BiometricPrompt without a CryptoObject, so a success is a UI gate and is not bound to a key. Crypto-bound protection needs `expo-secure-store` `requireAuthentication` (which checks BIOMETRIC_STRONG and decrypts through a CryptoObject) or a native Keystore key with AUTH_BIOMETRIC_STRONG.
- Sources: <https://docs.expo.dev/versions/latest/sdk/local-authentication/>, <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-local-authentication/android/src/main/java/expo/modules/localauthentication/LocalAuthenticationModule.kt>, <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/android/src/main/java/expo/modules/securestore/AuthenticationPrompt.kt>.

**C7. Share extension and App Intents as "custom native modules through the Expo Modules API"** (facts `MOB-11`, `MOB-12`, `MOB-13`, `MOB-21`)

- Spec, section 4: "Custom native modules through the Expo Modules API: `notification-capture` (Android, Kotlin), `share-extension` with an App Group (iOS, Swift, via config plugin), `app-intents` (iOS, Swift), and a document scanner".
- Correction: The Expo Modules API exposes native code to JavaScript; it does not create an extension target. The share extension needs a config plugin that edits the Xcode project, such as `@bacons/apple-targets`, plus a separate module in the app that reads the App Group. For App Intents, Expo says intent types must live in the app target "since Apple's build-time metadata extraction only sees code in the app target". Apple also allows intents in a framework through AppIntentsPackage, but only from iOS 17.0, above Finly's iOS 16.4 floor. Whether intents compiled into CocoaPods static-library pods (the Expo default) are picked up is unverified. `expo-app-intents` is alpha and in practice needs SDK 58.
- Sources: <https://docs.expo.dev/modules/inline-modules-reference.md>, <https://github.com/EvanBacon/expo-apple-targets/blob/main/packages/apple-targets/README.md>, <https://docs.expo.dev/versions/v58.0.0/sdk/app-intents.md>, <https://developer.apple.com/tutorials/data/documentation/appintents/appintentspackage.json>.
- Action: split the share extension into two tasks (Swift extension target through `@bacons/apple-targets`, then an app-side module that drains the App Group inbox). Put App Intents Swift code in the app target and keep it behind a flag.

### Spec claims that hold but need changes in how they are built

**Q1. SMS build flavor** (facts `android-13-play-sms-policy`, `android-24-sms-hard-restricted`, `android-11-sensitive-notifications`)

- Spec, section 3.2: "SMS reading is a restricted Play permission: keep it out of the default build and add it only in a separate build flavor if the app qualifies for Google's permitted-use exception and the declaration is approved."
- What changes: The "SMS-based money management" exception is temporary and granted only when "there's currently no alternative method to provide the core functionality". Finly's notification listener may count as an alternative; only Play review can decide. READ_SMS and RECEIVE_SMS are hard-restricted permissions that an app cannot hold until the installer allowlists them, and the Android 16 CDD applies Restricted Settings to SMS permissions for apps installed from files, so a sideloaded flavor is not a workaround. On Android 17, standard OTP SMS are withheld for three hours from apps targeting API 37+. An undeclared bundle on a test track blocks all publishing.
- Sources: <https://support.google.com/googleplay/android-developer/answer/10208820?hl=en>, <https://support.google.com/googleplay/android-developer/answer/16558241?hl=en>, <https://developer.android.com/reference/android/Manifest.permission#READ_SMS>, <https://source.android.com/docs/compatibility/16/android-16-cdd>.

**Q2. "Redis" and "Socket.IO with the Redis adapter"** (facts `S4-12`, `S4-13`, `S4-16`, `INF-04`)

- Spec, section 4: "Redis" (Data) and "WebSocket gateway (Socket.IO with the Redis adapter) for realtime events."
- What changes: Redis 8.0 and later are RSALv2/SSPLv1/AGPLv3, while Valkey is BSD-3-Clause. ElastiCache offers Valkey 7.2 through 9.1 and Redis OSS only up to 7.1. BullMQ requires `maxmemory-policy noeviction`, and ElastiCache Serverless is fixed at `volatile-lru`, so the queue needs a node-based cluster. The classic `@socket.io/redis-adapter` (last published 2024-03-13) has no connection state recovery and drops packets to other servers during a Redis outage; `@socket.io/redis-streams-adapter` resumes the stream and works with Valkey.
- Sources: <https://redis.io/legal/licenses/>, <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html>, <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/RedisConfiguration.html>, <https://socket.io/docs/v4/redis-streams-adapter/>.

**Q3. Flip for Business "require a business account and an agreement"** (facts `flip-business-apis`, `flip-business-onboarding`)

- Spec, F5 Known facts: "Flip for Business offers APIs (disbursement including bank account inquiry, Accept Payment bills, webhooks) that require a business account and an agreement."
- What changes: Public pages describe KYB documents, sandbox and UAT, a production deposit and mandatory static-IP whitelisting. No public page mentions a PKS or signed agreement. Whether Bank Account Inquiry can be used without disbursement is not public.
- Sources: <https://docs.flip.id/docs/account-overview/>, <https://customer.flip.id/help-center/knowledge/article-guest/8069>, <https://customer.flip.id/help-center/knowledge/article-guest/7070>.

**Q4. Self-hostable analytics** (fact `S4-23`)

- Spec, section 4: "Product analytics that can be self-hosted and respects privacy (for example PostHog)."
- What changes: PostHog self-hosting is a "hobby" Docker Compose deploy with no customer support, and all paid features are Cloud-only. PostHog Cloud has US and EU regions only, so Cloud sends data out of Indonesia.
- Sources: <https://posthog.com/docs/self-host>.

**Q5. Expo push service as an option** (fact `MOB-20`)

- Spec, section 4: "Push through FCM and APNs (or the Expo push service) plus Web Push."
- What changes: Expo says notifications are not stored in databases, but Expo staff may see contents while actively debugging. Where Expo's push servers run was not verified, so fit with UU PDP cross-border rules is unknown. The recommendation is to send directly to FCM and APNs from the worker.
- Sources: <https://docs.expo.dev/push-notifications/faq.md>.

**Q6. ISO 4217 minor units for IDR** (fact `S4-19`)

- Spec, section 5: "Store amounts as integers (BIGINT) in ISO 4217 minor units with an explicit currency code."
- What changes: The ISO 4217 list gives IDR two minor-unit digits, and dinero.js 2.0.2 defines IDR with exponent 2. Under the spec's rule IDR is stored in sen (Rp 50.000 = 5,000,000). The UI must format with 0 fraction digits and reject sub-rupiah input.
- Sources: <https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml>, <https://registry.npmjs.org/dinero.js>.

**Q7. Hosting in Indonesia and raw-email retention** (facts `LEG-05`, `INF-01`, `INF-03`)

- Spec, section 4: "Primary data hosted in Indonesia (AWS Jakarta `ap-southeast-3` or GCP Jakarta `asia-southeast2`)." Spec, F1: "Keep encrypted raw email for at most 7 days by default (configurable)".
- What changes: PP 71/2019 Pasal 21 lets private PSEs store data inside or outside Indonesia, so Jakarta hosting is a PDP-risk and business choice, not a legal mandate. AWS Jakarta can host the whole stack, but SES has no SMTP endpoint there (use the API). Among the inbound-email options checked, only SES receiving runs in Jakarta. Postmark keeps message content for at least 7 days in the US.
- Sources: <https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019>, <https://docs.aws.amazon.com/general/latest/gr/ses.html>, <https://postmarkapp.com/support/article/how-long-are-inbound-and-outbound-messages-stored-in-activity>.

**Q8. Deferred deep links "or with a vendor"** (fact `android-20-firebase-dynamic-links`)

- Spec, section 4: "implement deferred deep links ... with the Play Install Referrer on Android and a web landing handoff on iOS, or with a vendor."
- What changes: Google lists vendors but says they "have not been vetted by Google". Apple says apps that reference SDKs that derive data to uniquely identify a device, including attribution services, "may be rejected".
- Sources: <https://firebase.google.com/support/dynamic-links-faq>, <https://developer.apple.com/app-store/user-privacy-and-data-use/>.

**Q9. Radix-based components** (fact `S4-07`)

- Spec, section 4 apps/web: "accessible headless components (Radix-based)".
- What changes: Radix is maintained and still supported by shadcn, but since July 2026 `shadcn init` defaults to Base UI. Radix is still available with `shadcn init -b radix`. This needs an ADR, not a spec change.
- Sources: <https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default>.

**Q10. Observability: Sentry and mobile OpenTelemetry** (facts `S4-21`, `S4-22`)

- Spec, section 4: "Observability: OpenTelemetry traces from mobile through API, worker and ML; Sentry; structured logs with PII redaction". AGENTS.md: "Never expose raw financial data in analytics, logs, push messages, or unauthorized responses."
- What changes: Sentry JS v11 defaults collect user info, cookies, all HTTP bodies, database query data and queue payloads unless `dataCollection` is set. The OpenTelemetry JS packages are "not explicitly supported" for React Native, so mobile should only propagate W3C `traceparent`. `auto-instrumentations-node` 0.80.0 has no Fastify instrumentation.
- Sources: <https://github.com/getsentry/sentry-javascript/blob/develop/MIGRATION.md>, <https://opentelemetry.io/docs/demo/services/react-native-app/>, <https://registry.npmjs.org/@opentelemetry/auto-instrumentations-node>.

**Q11. EAS Update** (fact `MOB-08`)

- Spec, section 4 apps/mobile: "EAS Build, Submit and Update."
- What changes: EAS Update code signing is available only on the Production ($199/mo) or Enterprise plans. The Free plan caps updates at 1K MAUs.
- Sources: <https://docs.expo.dev/eas-update/code-signing/>, <https://expo.dev/pricing>.

**Q12. Minimum age 18** (fact `LEG-04`)

- Spec, F9: "Minimum age 18 by default (Section 11)."
- What changes: The 18+ gate fits UU PDP and PP 17/2025 (a child is anyone under 18). Permenkomdigi 9/2026 also requires every PSE to publish the minimum age of children who may use its products and to file a self-assessment. Its reporting deadline may already have passed.
- Sources: <https://peraturan.bpk.go.id/Details/316698/pp-no-17-tahun-2025>, <https://jdih.komdigi.go.id/produk_hukum/view/id/1007/t/peraturan+menteri+komunikasi+dan+digital+nomor+9+tahun+2026>.

---

## Recommended version pins

Versions are the ones confirmed or corrected on 2026-09-28. Where a row says "see ID", the research recorded the version under that fact without a dedicated registry link. Rows marked "alternative" or "fallback" are not the primary recommendation.

### Runtimes and workspace tooling

| Component | Version | Source | Note |
|---|---|---|---|
| Node.js | 24 LTS "Krypton" (24.21.0) | <https://nodejs.org/dist/index.json> | Active LTS until 2026-10-20, EOL 2028-04-30. Move to Node 26 after it becomes LTS on 2026-10-28 (EOL 2029-04-30). Node 20 is EOL. Meets the Nest 12 CLI floor (24.15+) and mailauth (>=22.19.0). |
| pnpm | 12.x (12.6.0) | <https://registry.npmjs.org/-/package/pnpm/dist-tags> | Pin through `packageManager`/`devEngines`. Workspace settings go in `pnpm-workspace.yaml`. Keep `minimumReleaseAge` and an `allowBuilds` allowlist. |
| turbo | 2.11.x (2.11.5) | <https://registry.npmjs.org/-/package/turbo/dist-tags> | Avoid config deprecated in 2.9 to keep the 3.0 upgrade cheap. |
| typescript | 6.0.x (latest 6.x is 6.0.3) | <https://registry.npmjs.org/-/package/typescript/dist-tags> | The resolvable `typescript` for nest build and the swagger plugin, typescript-eslint and openapi-typescript. `@typescript/typescript6` is 6.0.2. |
| TypeScript 7 (Go port) | 7.0.2 | <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/> | Under an alias, for fast `--noEmit` checks only. No programmatic API until 7.1. Keep tsconfig free of `baseUrl` and node10 resolution. |
| typescript-eslint | 8.70.1 | <https://registry.npmjs.org/typescript-eslint> | Peer `typescript >=4.8.4 <6.1.0`. |
| vitest | 5.0.2 | <https://registry.npmjs.org/vitest> | Only its engines field was checked (`^22.12 \|\| ^24 \|\| >=26`); not evaluated as a choice. |
| Python | 3.14 (3.14.7) | <https://www.python.org/api/v2/downloads/release/?is_published=true> | For services/ml. EOL 2030-10. Fall back to 3.13 only if OCR/ML wheels are missing. |

### Mobile (JavaScript)

| Component | Version | Source | Note |
|---|---|---|---|
| expo (SDK 57) | ~57.0.25, and at least 57.0.23 | <https://registry.npmjs.org/expo> | 57.0.23+ is needed for `ios.enableSceneSupport`; 57.0.9+ has the Hermes V1 memory fix. SDK 58 is beta. |
| react (mobile) | 19.2.3 | <https://raw.githubusercontent.com/expo/expo/sdk-57/templates/expo-template-bare-minimum/package.json> | Exactly as SDK 57 pins it. React 19.3.0 is not used by any Expo SDK. |
| react-native | 0.86.3 | same template | RN 0.87.1 and 0.88 RC are not used by SDK 57. |
| expo-status-bar | ~57.0.1 | same template | |
| react-native-web | 0.21.0 | <https://docs.expo.dev/versions/latest/> | As listed for SDK 57. |
| expo-router | 57.0.23 | <https://registry.npmjs.org/expo-router> | Lint-ban `@react-navigation/*` imports. |
| eas-cli | 24.8.0 | <https://registry.npmjs.org/eas-cli> | |
| expo-sqlite | 57.0.3 | <https://registry.npmjs.org/expo-sqlite> | Enable `useSQLCipher`. |
| drizzle-orm | >=0.45.3 (0.45.3) | <https://registry.npmjs.org/drizzle-orm> | Shared by API and mobile. 0.45.2 fixed a SQL-injection bug. v1 is still 1.0.0-rc.4. Apache-2.0. |
| drizzle-kit | 0.31.x (0.31.11) | <https://registry.npmjs.org/drizzle-kit> | MIT on npm. |
| expo-drizzle-studio-plugin | 0.2.1 | <https://registry.npmjs.org/expo-drizzle-studio-plugin> | Published 2025-10-13. |
| expo-secure-store | 57.0.4 | <https://registry.npmjs.org/expo-secure-store> | Use `requireAuthentication` for secrets. |
| expo-local-authentication | 57.0.3 | <https://registry.npmjs.org/expo-local-authentication> | UX gating only; pass `biometricsSecurityLevel: 'strong'`. |
| expo-screen-capture | 57.0.3 | <https://docs.expo.dev/versions/latest/sdk/screen-capture/> | On Android `preventScreenCaptureAsync` uses FLAG_SECURE. |
| expo-notifications | 57.0.21 | <https://registry.npmjs.org/expo-notifications> | Client side. Send through FCM/APNs directly. |
| expo-server-sdk | 7.2.0 | <https://registry.npmjs.org/expo-server-sdk> | Only if the Expo push service is used (not recommended). |
| expo-sharing | 57.0.22 | <https://docs.expo.dev/versions/latest/sdk/sharing/> | Android share-target intent filters. Its iOS receive-share is experimental. |
| @bacons/apple-targets | 5.0.0 | <https://registry.npmjs.org/@bacons/apple-targets> | iOS share extension. MIT (LICENSE in `packages/apple-targets`). Needs CocoaPods 1.16.2+, Xcode 16+, SDK 53+. |
| react-native-document-scanner-plugin | 2.0.4 | <https://registry.npmjs.org/react-native-document-scanner-plugin> | Fallback only; primary plan is a small local module. |
| @tanstack/react-query | ^5.104 (5.104.0) | <https://registry.npmjs.org/@tanstack/react-query> | No React Query v6 exists. |
| @tanstack/react-query-persist-client | ^5.104 (5.104.0) | see MOB-17 | |
| zustand | ^5.0.15 | <https://registry.npmjs.org/zustand> | UI state only; no financial data in `persist`. |
| expo-app-intents | do not pin yet (`next` 0.4.5) | <https://registry.npmjs.org/expo-app-intents> | Alpha; depends on `@expo/ui ^58.0.7`, so it needs SDK 58. |
| @sentry/react-native | 8.28.0 | <https://registry.npmjs.org/@sentry/react-native> | Still on the v10 core (10.75.2). |
| posthog-react-native | 4.78.0 | see S4-23 | Only with a typed, amount-free event schema. |
| Hermes | Hermes V1 (default since SDK 56) | <https://expo.dev/changelog/sdk-56> | Bundled with React Native. `hermes-compiler` `latest-v1` is 260318099.0.4. Do not plan a JSC fallback. |

### Android and iOS native

| Component | Version | Source | Note |
|---|---|---|---|
| Android minSdk / compileSdk / targetSdk | 24 / 36 / 36 | <https://raw.githubusercontent.com/facebook/react-native/0.86-stable/packages/react-native/gradle/libs.versions.toml> | Meets Play's API 36 rule. |
| Android build toolchain | buildTools 36.0.0, AGP 8.12.0, Kotlin 2.1.20, NDK 27.1.12297006 | same file | NDK r27 needs explicit 16 KB linker flags for native code Finly builds itself. |
| iOS deployment target | 16.4 | <https://docs.expo.dev/versions/latest/> | Xcode 26.4+ required by SDK 57. |
| EAS iOS build image | macos-tahoe-26.5-xcode-26.6 | <https://docs.expo.dev/build-reference/infrastructure/> | Xcode 27 images "coming soon". |
| EAS Android build image | ubuntu-26.04-jdk-17-ndk-r27b-sdk-57 | same | |
| com.google.android.gms:play-services-mlkit-document-scanner | 16.0.0 | <https://dl.google.com/android/maven2/com/google/android/gms/play-services-mlkit-document-scanner/maven-metadata.xml> | Needs API 21+ and 1.7 GB RAM. |
| com.google.android.play:integrity | 1.6.0 | <https://dl.google.com/android/maven2/com/google/android/play/integrity/maven-metadata.xml> | Default quota 10,000 requests/day. |
| com.android.installreferrer:installreferrer | 2.2 | <https://dl.google.com/android/maven2/com/android/installreferrer/installreferrer/maven-metadata.xml> | Unchanged since 2020 but still latest. |
| androidx.biometric | 1.1.0 (latest stable); 1.4.0-alpha07 latest overall | <https://dl.google.com/android/maven2/androidx/biometric/biometric/maven-metadata.xml> | Only relevant if Finly writes a native Keystore-bound biometric module. |

### Web

| Component | Version | Source | Note |
|---|---|---|---|
| next | 16.3.6, then 16.3.7 when released on 2026-09-30 | <https://registry.npmjs.org/-/package/next/dist-tags> | 16.3.6 fixes critical RCE GHSA-vcvr-r3jv-pc5j. Automate security bumps. |
| react / react-dom (web) | 19.3.0 | <https://registry.npmjs.org/react> | Next 16.3.6 accepts `^18.2 \|\| ^19`. |
| tailwindcss | 4.x (4.3.3) | <https://registry.npmjs.org/-/package/tailwindcss/dist-tags> | Browser floor Chrome 111, Safari 16.4, Firefox 128. |
| radix-ui | 1.6.7 | <https://registry.npmjs.org/radix-ui> | If Radix is chosen (spec default). |
| @base-ui/react | 1.8.0 | <https://registry.npmjs.org/@base-ui/react> | Alternative; shadcn's new default. |
| shadcn CLI | 4.21.0 | <https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default> | Use `shadcn init -b radix` to keep Radix. |
| serwist, @serwist/turbopack | 9.5.12 | <https://registry.npmjs.org/-/package/@serwist/turbopack/dist-tags> | Serwist 10 is in preview. |
| web-push | 3.6.7 | <https://registry.npmjs.org/web-push> | MPL-2.0; last published 2024-01-16. |
| next-intl / use-intl | 4.14.7 | <https://next-intl.dev/docs/environments/core-library> | Same API on web and mobile. |
| react-intl | 12.1.3 | <https://registry.npmjs.org/react-intl> | Alternative. BSD-3-Clause. |

### API, worker, data and email

| Component | Version | Source | Note |
|---|---|---|---|
| @nestjs/core, @nestjs/platform-fastify | 12.1.1 | <https://registry.npmjs.org/@nestjs/platform-fastify> | Runtime floor "v20.19+ or v22.12+". |
| fastify | 5.12.5 | same | Pinned by platform-fastify 12.1.1. |
| @nestjs/cli | 12.0.8 | <https://registry.npmjs.org/@nestjs/cli> | Migration guide floor for code generation: Node 22.22.3+, 24.15+ or 26+. |
| @nestjs/swagger | 12.0.2 | <https://registry.npmjs.org/@nestjs/swagger> | Call `setOpenAPIVersion('3.1.0')` and supply an explicit converter. |
| @nestjs/bullmq | 12.0.0 | <https://registry.npmjs.org/@nestjs/bullmq> | Accepts bullmq ^3 to ^6. |
| @nestjs/platform-socket.io | 12.1.1 | see S4-10 | Pins socket.io 4.8.3, one patch behind. |
| socket.io | 4.8.4 | see S4-12 | |
| @socket.io/redis-streams-adapter | 0.3.1 | <https://registry.npmjs.org/@socket.io/redis-streams-adapter> | Preferred over `@socket.io/redis-adapter` 8.3.0. Needs sticky sessions. |
| bullmq | 6.x (6.3.9) | <https://registry.npmjs.org/bullmq> | Use Job Schedulers; legacy repeatable jobs are removed. |
| bullmq-otel | 2.0.1 | <https://docs.bullmq.io/changelog> | Requires bullmq >=6. |
| zod | 4.6.5 | <https://registry.npmjs.org/-/package/zod/dist-tags> | Implements Standard JSON Schema. |
| zod-openapi | 6.0.2 | <https://registry.npmjs.org/zod-openapi/6.0.2> | Set `openapiVersion: '3.1.0'` explicitly. Node >=22.14. |
| @asteasolutions/zod-to-openapi | 9.1.0 | <https://github.com/asteasolutions/zod-to-openapi> | Alternative (generators for 3.0, 3.1, 3.2). |
| openapi-typescript | 7.13.0 | <https://registry.npmjs.org/openapi-typescript> | Peer `typescript ^5.x`; confirm it runs with TS 6.0.x. |
| openapi-fetch | 0.17.0 | see S4-18 | Tiny runtime shared by mobile and web. |
| orval | 8.38.0 | <https://registry.npmjs.org/orval> | Alternative, if generated hooks and zod are wanted. Node >=22.18.0. |
| @hey-api/openapi-ts | 0.99.0 (exact) | <https://registry.npmjs.org/@hey-api/openapi-ts> | Alternative; "Please pin an exact version". |
| dinero.js | 2.0.2 | <https://registry.npmjs.org/dinero.js> | Use the `dinero.js/bigint` export. IDR exponent 2. |
| PostgreSQL | 18 (18.6) | <https://www.postgresql.org/support/versioning/> | Available on RDS and Cloud SQL. Supported to 2030-11-14. |
| Valkey | node-based ElastiCache Valkey (7.2 to 9.1 offered); latest stable 9.1.2 | <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html> | `maxmemory-policy noeviction` for BullMQ. Keep commands Redis-7.2-compatible. |
| unleash-server (official image) | v8.2.0 | <https://registry.npmjs.org/unleash-server> | AGPL-3.0-or-later; run the unmodified official image. Needs PostgreSQL 15+. |
| unleash-client | 6.12.1 | see S4-24 | Apache-2.0. |
| @growthbook/growthbook | 1.7.0 | <https://docs.growthbook.io/self-host> | Alternative (server needs MongoDB). |
| mailauth | 7.1.0 (exact) | <https://registry.npmjs.org/mailauth> | 6.0.0 and 7.0.0 were breaking; node >=22.19.0. |
| postal-mime | 4.0.0 | <https://registry.npmjs.org/postal-mime> | MIT-0. |
| mailparser | 3.9.30 | <https://registry.npmjs.org/mailparser> | MIT; published 2026-09-28. |

### Observability and analytics

| Component | Version | Source | Note |
|---|---|---|---|
| @opentelemetry/api | 1.9.1 | see S4-21 | |
| @opentelemetry/sdk-node | 0.222.0 | <https://registry.npmjs.org/@opentelemetry/sdk-node> | Still 0.x. |
| @opentelemetry/sdk-trace-web | 2.11.0 | see S4-21 | Browser instrumentation is experimental. |
| @opentelemetry/auto-instrumentations-node | 0.80.0 | <https://registry.npmjs.org/@opentelemetry/auto-instrumentations-node> | No Fastify instrumentation; add it separately. |
| @opentelemetry/instrumentation-nestjs-core | 0.68.0 | see S4-21 | |
| @sentry/nextjs, @sentry/nestjs | 11.0.0, or 10.75.x until reviewed | <https://github.com/getsentry/sentry-javascript/releases/tag/11.0.0> | Set `dataCollection` explicitly. Node >=20.19.0 (<22.0.0 or >=22.12.0). |
| posthog-js | 1.434.17 | <https://registry.npmjs.org/-/package/posthog-js/dist-tags> | |

### Python (services/ml)

| Component | Version | Source | Note |
|---|---|---|---|
| fastapi | 0.141.x (0.141.1) | <https://pypi.org/pypi/fastapi/json> | Still 0.x; minor bumps can break. Python >=3.10. |
| pydantic | 2.13.x (2.13.5) | <https://pypi.org/pypi/pydantic/json> | Pins pydantic-core==2.46.5. |
| starlette | 1.7.0 | see S4-20 | FastAPI needs starlette>=0.46.0. |
| uvicorn | 0.54.0 | see S4-20 | |
| opentelemetry-sdk (Python) | 1.45.0 | see S4-20 | |
| sentry-sdk (Python) | 2.70.0 | see S4-20 | |

---

## Mobile stack

#### MOB-01. Which Expo SDK is current, and which React Native and React does it ship?

Expo SDK 57 is the latest stable SDK. It was released on 2026-06-30. The npm `latest` and `sdk-57` tags of `expo` point to 57.0.25, published 2026-09-24. SDK 57 ships React Native 0.86 and React 19.2.3, needs Node 22.13.x or later, and uses React Native Web 0.21.0. The SDK 57 bare-minimum template (v57.0.27) pins `expo ~57.0.25`, `react 19.2.3`, `react-native 0.86.3` and `expo-status-bar ~57.0.1`. Since SDK 55, Expo package versions track the SDK major (dist-tag `sdk-55` points to 55.x, `sdk-56` to 56.x).

SDK 58 is in beta. It was announced on 2026-09-15, npm `next` is 58.0.0-preview.7 (2026-09-25), and it runs on the React Native 0.88 release candidate. Expo says it "will move to the stable release when React Native 0.88 ships, and release SDK 58 shortly after". React Native 0.88.0-rc.3 was published on 2026-09-28. Upstream, React 19.3.0 (2026-09-09) and React Native 0.87.1 (npm `latest`, 2026-08-26) are out, but no Expo SDK uses them. Expo says SDK releases "continue to have a lifetime of approximately one year".

- **Status:** verified. **Verdict:** confirmed. Every version and date was re-checked in the npm registry and on the Expo docs and changelog.
- **Spec:** section 4 apps/mobile, "React Native with Expo (latest SDK, New Architecture)".
- **Sources:**
  - <https://docs.expo.dev/versions/latest/> (SDK 57: RN 0.86, React 19.2.3, Node 22.13.x)
  - <https://expo.dev/changelog/sdk-57> (2026-06-30 release; lifetime about one year)
  - <https://expo.dev/changelog/sdk-58-beta> (2026-09-15 beta; stable after RN 0.88)
  - <https://registry.npmjs.org/expo> (latest 57.0.25, next 58.0.0-preview.7)
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/templates/expo-template-bare-minimum/package.json> (react 19.2.3, react-native 0.86.3)
  - <https://registry.npmjs.org/react-native> (latest 0.87.1, next 0.88.0-rc.3, 0.86-stable 0.86.3)
  - <https://registry.npmjs.org/react> (latest 19.3.0)
- **Implication for Finly:** Start `apps/mobile` on SDK 57 with React 19.2.3 and React Native 0.86.3 exactly as the SDK pins them. Write an ADR for the SDK 58 upgrade, expected in Q4 2026 once React Native 0.88 is final.

#### MOB-02. Is the New Architecture default or mandatory?

It is mandatory. Expo's guide says: "SDK 55 and later run entirely on the New Architecture. The New Architecture is always enabled and cannot be disabled." It also says "SDK 54 is the last SDK version where the New Architecture can be disabled", and that React Native 0.82 "was the first version to remove the option to disable" it. Setting `newArchEnabled: false` has no effect in SDK 55 and later.

- **Status:** verified. **Verdict:** confirmed. The researcher paraphrased the React Native 0.82 sentence; the substance is the same.
- **Spec:** section 4 apps/mobile, "New Architecture".
- **Sources:** <https://docs.expo.dev/guides/new-architecture/>
- **Implication for Finly:** Every native dependency must work on the New Architecture, natively or through the interop layer, and must be tested on SDK 57. Reject bridge-only libraries that are not proven through interop.

#### MOB-03. What are the minimum iOS and Android levels for SDK 57?

The Expo support table gives these values for SDK 57: Android 7+, compileSdkVersion 36, targetSdkVersion 36, iOS 16.4+ and Xcode 26.4+. SDK 56 has the same values; SDK 55 was iOS 15.1+ and Xcode 26.2+. The SDK 56 changelog records the bump of the minimum iOS/tvOS to 16.4 and of Xcode to 26.4. React Native's 0.86-stable `gradle/libs.versions.toml` declares minSdk 24, compileSdk 36, targetSdk 36, buildTools 36.0.0, AGP 8.12.0, Kotlin 2.1.20 and NDK 27.1.12297006. The SDK 58 beta notes say it is "built for iOS 27" but state no new minimum iOS or Android API levels.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 apps/mobile.
- **Sources:**
  - <https://docs.expo.dev/versions/latest/> (Android and iOS support table)
  - <https://expo.dev/changelog/sdk-56> (iOS 16.4 and Xcode 26.4 bump)
  - <https://raw.githubusercontent.com/facebook/react-native/0.86-stable/packages/react-native/gradle/libs.versions.toml>
  - <https://expo.dev/changelog/sdk-58-beta> (no new minimums stated)
- **Implication for Finly:** The device floor is iOS 16.4 and Android 7.0 (API 24). Record it in the ADR and the support matrix, and keep the web app (PWA) as the fallback for devices below the floor.

#### MOB-04. What target API level does Google Play require in 2026?

Since 2026-08-31, new apps and app updates must target Android 16 (API level 36) or higher. Wear OS and Android Automotive OS need API 35, and Android TV and Android XR need API 34. Existing apps must target API 35 or higher to stay available to new users on devices with a newer OS; an app targeting API 34 or lower is offered only to devices on its target level or lower. Developers can request an extension to 2026-11-01. Expo SDK 56 and 57 already target API 36.

- **Status:** verified. **Verdict:** confirmed. The support.google.com article was not re-fetched; the developer.android.com page was.
- **Spec:** section 4 apps/mobile; section 3.2.
- **Sources:**
  - <https://developer.android.com/google/play/requirements/target-sdk>
  - <https://docs.expo.dev/versions/latest/> (SDK 57 targetSdkVersion 36)
- **Implication for Finly:** SDK 57 meets the current Play rule without a build-properties override. Test notification capture against Android 16 behaviour.

#### MOB-05. What is Google Play's 16 KB page-size requirement?

Android's docs say: "all apps targeting Android 15 (API level 35) and higher must support 16 KB memory page sizes on 64-bit devices on Google Play. Starting February 1, 2027, if your app updates don't support 16 KB memory page sizes, you won't be able to release these updates." AGP 8.5.1+ with NDK r28+ produces 16 KB-aligned output by default. NDK r27 and lower need `-Wl,-z,max-page-size=16384` and `-Wl,-z,common-page-size=16384`. Alignment can be checked with `check_elf_alignment.sh`, `zipalign -v -c -P 16 4`, or `llvm-objdump` (LOAD segments must show `align 2**14`). React Native 0.86 declares NDK 27.1.12297006 and AGP 8.12.0. React Native announced Android 16 KB page support in 0.77 (2025-01-21), so the core libraries are expected to comply; third-party `.so` files are the risk.

- **Status:** verified. **Verdict:** confirmed. The verifier added the React Native 0.77 context.
- **Spec:** section 4 apps/mobile (custom native modules).
- **Sources:**
  - <https://developer.android.com/guide/practices/page-sizes>
  - <https://raw.githubusercontent.com/facebook/react-native/0.86-stable/packages/react-native/gradle/libs.versions.toml>
  - <https://reactnative.dev/blog/2025/01/21/version-0.77> ("Android's 16KB page support")
- **Implication for Finly:** Add a CI step that runs `check_elf_alignment` or `zipalign -P 16` on every release build, covering third-party `.so` files such as SQLCipher, Nitro modules and scanner SDKs, before 2027-02-01.

#### MOB-06. Which Xcode and iOS SDK does Apple require for uploads?

Since 2026-04-28, "Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26, iPadOS 26, tvOS 26, visionOS 26, or watchOS 26." Since 2026-09-09, iOS and iPadOS apps uploaded to App Store Connect must target iOS 13 or later. Apple has not yet announced an Xcode 27 or iOS 27 SDK requirement. Apple's TN3187 says: "In the next major release following iOS 26, UIScene lifecycle will be required when building with the latest SDK; otherwise, your app won't launch." Expo SDK 57 notes that apps targeting iOS 27 must use the scene-based life cycle. Opt-in support is the `ios.enableSceneSupport` property of the `expo-build-properties` config plugin (not a top-level `app.json` iOS key), and it needs expo 57.0.23 or later. The EAS `latest` and SDK 57 iOS image is `macos-tahoe-26.5-xcode-26.6`. Expo says images with Xcode 27 and the SDK 58 toolchain are "coming soon".

- **Status:** verified. **Verdict:** corrected. The verifier clarified that `enableSceneSupport` is an `expo-build-properties` option that needs expo@57.0.23+.
- **Spec:** section 4 apps/mobile (EAS Build).
- **Sources:**
  - <https://developer.apple.com/news/upcoming-requirements/>
  - <https://developer.apple.com/tutorials/data/documentation/technotes/tn3187-migrating-to-the-uikit-scene-based-life-cycle.json> (UIScene sentence)
  - <https://expo.dev/changelog/sdk-57> (`ios.enableSceneSupport`, SDK 57.0.23+)
  - <https://docs.expo.dev/build-reference/infrastructure/> (`macos-tahoe-26.5-xcode-26.6`)
  - <https://expo.dev/changelog/sdk-58-beta> (Xcode 27 EAS images coming soon)
- **Implication for Finly:** Build on EAS with Xcode 26.6 now. Require expo >= 57.0.23 and set `ios.enableSceneSupport` early, so the share extension, intents and deep links are tested under UIScene before the iOS 27 SDK becomes mandatory.

#### MOB-07. What is the current Expo Router version, and what constraints matter?

`expo-router` `latest` and `sdk-57` are 57.0.23 (2026-09-24); `next` is 58.0.8. Router versions now match the SDK major. From SDK 56, "Expo Router no longer supports importing from external @react-navigation/* packages in application code". Imports move to expo-router entry points; for example `@react-navigation/native` becomes `expo-router/react-navigation`. The codemod is `npx expo-codemod sdk-56-expo-router-react-navigation-replace <dir>`. Expo CLI rewrites such imports automatically when they come from `node_modules`; the docs call this "a temporary compatibility shim" and give no end date. `EXPO_ROUTER_DISABLE_RN_NAVIGATION_CHECK=1` turns the check off. SDK 56 also added `createStaticLoader`, `createServerLoader`, and streaming SSR behind `unstable_useServerRendering`.

Router breaking changes in SDK 58:

- The `initialRouteName` prop is removed; use `unstable_settings.anchor`.
- Screen `redirect` and `initialParams` are removed; use a `Redirect` component and default params.
- Nested navigation instructions (`screen`, `params`, `initial`) are gone; navigate to a full href.
- `beforeRemove` and `__unsafe_action__` are removed; use `usePreventRemove`.
- Navigators show only the screens declared in the layout.
- `NavigationContainer` is removed.
- `freezeOnBlur` is removed; use `activityEnabled`.

- **Status:** verified. **Verdict:** corrected. The docs do not promise the `node_modules` rewrite for "at least one release cycle"; they call it a temporary shim. The verifier added the `freezeOnBlur` removal.
- **Spec:** section 4 apps/mobile, "Expo Router"; deep links.
- **Sources:**
  - <https://registry.npmjs.org/expo-router>
  - <https://docs.expo.dev/router/migrate/sdk-55-to-56/>
  - <https://docs.expo.dev/router/migrate/sdk-57-to-58/>
  - <https://expo.dev/changelog/sdk-56>
- **Implication for Finly:** Lint-ban `@react-navigation/*` imports in app code. Write invite and deep-link flows as full hrefs with `Redirect` and `unstable_settings.anchor`. Do not rely on the temporary rewrite shim.

#### MOB-08. What is the current state of EAS Build, Submit and Update?

`eas-cli` `latest` is 24.8.0 (2026-09-24). The default EAS Build images for SDK 57 and `latest` are `macos-tahoe-26.5-xcode-26.6` (iOS) and `ubuntu-26.04-jdk-17-ndk-r27b-sdk-57` (Android); no SDK 58 or Xcode 27 image is listed yet. EAS Submit uploads the `.aab` to a Play track you choose, and a first submission creates the first release on the internal testing track by default; doing the first Play upload manually is optional. For iOS it uploads the `.ipa` to App Store Connect and TestFlight. "A TestFlight build is not automatically released to the App Store", so App Review submission stays manual. EAS Update code signing is available only on the Production or Enterprise plans.

Pricing on Expo's page:

- Free: $0; 15 Android and 15 iOS builds; updates to 1K MAUs; 1 concurrency.
- Starter: $19/mo; $45 build credit; 3K MAUs.
- Production: $199/mo; $225 build credit; 50K MAUs; 2 concurrencies; end-to-end code signing and SSO.
- Enterprise: custom; $1,000 build credit; 1M+ MAUs; 5 concurrencies.

- **Status:** verified. **Verdict:** confirmed. The verifier added the Starter build credit and the note that a manual first Play upload is optional.
- **Spec:** section 4 apps/mobile, "EAS Build, Submit and Update".
- **Sources:**
  - <https://registry.npmjs.org/eas-cli>
  - <https://docs.expo.dev/build-reference/infrastructure/>
  - <https://docs.expo.dev/submit/introduction/>
  - <https://docs.expo.dev/submit/android/>
  - <https://docs.expo.dev/eas-update/code-signing/>
  - <https://expo.dev/pricing> (vendor pricing page)
- **Implication for Finly:** Signed over-the-air updates need EAS Production at $199/mo. Record the cost in `docs/OPEN_QUESTIONS.md`, or keep EAS Update off in production until the plan is approved.

#### MOB-09. What does expo-sqlite offer?

`expo-sqlite` `latest` and `sdk-57` are 57.0.3 (2026-09-11); `next` is 58.0.6. It supports Android, iOS, macOS, tvOS, Web (alpha) and Expo Go. Config plugin options:

- `useSQLCipher`: default false; needs `PRAGMA key`; not supported in Expo Go.
- `enableFTS`: default true.
- `withSQLiteVecExtension`: default false.
- `customBuildFlags`.

Other features: `enableChangeListener` with `addDatabaseChangeListener`, `SQLiteProvider`, `expo-sqlite/kv-store` (an AsyncStorage drop-in), the session extension (changesets) and a Drizzle Studio integration. SDK 56 moved blob columns to native `ArrayBuffer`. The SDK 58 beta says that libSQL support is removed and that `syncLibSQL()` and `libSQLOptions` are gone.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 apps/mobile, "SQLite (expo-sqlite with Drizzle) for cached ledger data, drafts and an outbox".
- **Sources:**
  - <https://registry.npmjs.org/expo-sqlite>
  - <https://docs.expo.dev/versions/latest/sdk/sqlite/>
  - <https://expo.dev/changelog/sdk-58-beta>
  - <https://expo.dev/changelog/sdk-56>
- **Implication for Finly:** Enable `useSQLCipher` with the key held in `expo-secure-store`. Sync the outbox through Finly's REST API, not libSQL.

#### MOB-10. How does Drizzle ORM work with expo-sqlite?

The driver is `drizzle-orm/expo-sqlite`: `drizzle(openDatabaseSync('db.db'))`. `useLiveQuery` requires `openDatabaseSync(name, { enableChangeListener: true })`.

Migration setup:

- `drizzle.config.ts` uses dialect `sqlite` and driver `expo`.
- Babel: `["inline-import", { extensions: [".sql"] }]`.
- Metro: `config.resolver.sourceExts.push('sql')`.
- Run migrations on the device with `useMigrations(db, migrations)` from `drizzle-orm/expo-sqlite/migrator`.

Versions: `drizzle-orm` `latest` is 0.45.3 and `drizzle-kit` `latest` is 0.31.11 (both 2026-09-21). The `rc` tag is 1.0.0-rc.4 (2026-06-27); rc.5 exists only as a snapshot tag. `expo-drizzle-studio-plugin` is 0.2.1 (2025-10-13).

Docs and peer ranges: `orm.drizzle.team/docs/connect-expo-sqlite` now redirects (301) to the v1 docs at `/docs/sqlite/connect-expo-sqlite`, so the default docs describe the v1 release candidate and install `drizzle-orm@rc expo-sqlite@next`. Both drizzle-orm 0.45.3 and 1.0.0-rc.4 declare peer `expo-sqlite >=14.0.0`, so npm does not force SDK 58.

The v1 upgrade removes `journal.json`, groups SQL and snapshots per migration folder (convert with `npx drizzle-kit up`), removes `drizzle-kit drop`, and adds Relations v2. Licences: drizzle-orm is Apache-2.0; drizzle-kit is MIT on npm.

- **Status:** verified. **Verdict:** corrected. The URL the researcher cited as the 0.x docs now redirects to the v1 docs. The v1 peer range does not tie v1 to SDK 58. The verifier added the Apache-2.0 licence.
- **Spec:** section 4 apps/mobile and Data ("Drizzle ORM with SQL migrations").
- **Sources:**
  - <https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite> (target of the redirect)
  - <https://orm.drizzle.team/docs/sqlite/upgrade-v1>
  - <https://registry.npmjs.org/drizzle-orm> (latest 0.45.3, rc 1.0.0-rc.4, Apache-2.0, peer expo-sqlite >=14.0.0)
  - <https://registry.npmjs.org/drizzle-kit>
  - <https://registry.npmjs.org/expo-drizzle-studio-plugin>
- **Implication for Finly:** Write one ADR that chooses Drizzle 0.45.x or the v1 RC for both the API and mobile, since the migration folder formats differ. The recommendation is 0.45.x now and v1 after GA. The team will need the 0.x docs or source for reference, because Drizzle's current docs describe v1.

#### MOB-11. What does the Expo Modules API require for custom Kotlin and Swift modules?

The Expo Modules API uses Swift and Kotlin. Its DSL covers `Name`, `Constant(s)`, `Function`, `AsyncFunction` (with Kotlin coroutines), `Property`, `View`/`Prop` and `Events`, plus lifecycle hooks `OnCreate`, `OnDestroy`, `OnAppEntersForeground`/`Background`, `OnActivityResult`, `OnNewIntent` and `RegisterActivityContracts`. The overview says its performance is similar to Turbo Modules; both use JSI. A local module is created with `npx create-expo-module@latest --local` into `modules/<name>`. It needs prebuild and a rebuild after native changes, which means a development build, not Expo Go.

Inline modules are available from SDK 56 and are "experimental ... The API is subject to breaking changes". They are configured with `expo.experiments.inlineModules.watchedDirectories`, support native views, and have `expo.experiments.inlineModules.xcodeProjectTargets`, which adds the files to other Xcode targets (for example `MyAppWidgets`). Inline modules have no `expo-module.config.json` or `build.gradle` of their own. No Expo doc says to use local modules for dependencies, Podfile or Gradle config, app extensions or custom views. The conclusion that a local module plus a config plugin is needed for Gradle dependencies or manifest services is an engineering inference, not a documented statement.

The SDK 58 beta adds Expo Modules 2.0 (beta), which uses annotated Swift and Kotlin classes. The changelog does not deprecate the DSL.

- **Status:** verified. **Verdict:** corrected. The claim that Expo points to local modules for dependencies, extensions and custom views is not in the docs; inline modules do support views and extra Xcode targets. The recommendation still holds on engineering grounds.
- **Spec:** section 4, custom native modules through the Expo Modules API.
- **Sources:**
  - <https://docs.expo.dev/modules/overview/>
  - <https://docs.expo.dev/modules/module-api/>
  - <https://docs.expo.dev/modules/get-started/>
  - <https://docs.expo.dev/modules/inline-modules-reference.md> (`watchedDirectories`, `xcodeProjectTargets`)
  - <https://docs.expo.dev/modules/inline-modules-tutorial.md> (creates a native view inline)
  - <https://expo.dev/changelog/sdk-58-beta>
- **Implication for Finly:** Build `notification-capture` as a local module in `apps/mobile/modules`, with its own `build.gradle` and a config plugin for the manifest service. Do not use experimental inline modules for it. Use the stable DSL, not Modules 2.0.

#### MOB-12. Can Expo expose iOS App Intents?

The SDK 58 beta introduces `expo-app-intents`. It is alpha ("will frequently experience breaking changes") and "exposes Apple App Intents (Siri, Shortcuts, Spotlight, and Apple Intelligence)" on iOS, tvOS and macOS. Intent types are declared in Swift inline modules in an `app-intents` directory "since Apple's build-time metadata extraction only sees code in the app target"; setup is `npx expo-app-intents init`. On npm, `latest` is 0.0.1 (2026-06-08, a placeholder) and `next` is 0.4.5 (2026-09-25). Version 0.4.5 depends on `@expo/ui ^58.0.7`, so in practice it needs SDK 58. On-screen Apple Intelligence entity features need Xcode 27.

Apple's docs are more permissive than Expo's wording: "By default, your app intents are part of your application bundle", but intents can also ship in a framework that defines an `AppIntentsPackage`. `AppIntentsPackage` is available from iOS 17.0, above Finly's iOS 16.4 floor. Whether CocoaPods static-library pods (the Expo default) are picked up is unverified.

- **Status:** partially_verified. **Verdict:** corrected. The verifier added the SDK 58 dependency and Apple's `AppIntentsPackage` text; Expo's "only sees app target" is a simplification.
- **Spec:** sections 3.1 and 4, "app-intents (iOS, Swift)" as a custom Expo module.
- **Sources:**
  - <https://expo.dev/changelog/sdk-58-beta>
  - <https://docs.expo.dev/versions/v58.0.0/sdk/app-intents.md> (alpha, platforms, Xcode 27 note)
  - <https://registry.npmjs.org/expo-app-intents> (0.4.5 depends on `@expo/ui ^58.0.7`)
  - <https://developer.apple.com/tutorials/data/documentation/appintents/appintentspackage.json> (framework intents, iOS 17.0+)
- **Implication for Finly:** Put the App Intents Swift code in the app target: use `expo-app-intents` after the move to SDK 58, or an inline module on SDK 57, and keep it behind a flag while it is alpha. Do not plan a pod-based intents module, because the `AppIntentsPackage` route needs iOS 17 and a framework.

#### MOB-13. Which maintained options exist for an iOS Share Extension with an App Group?

(a) `@bacons/apple-targets` (EvanBacon/expo-apple-targets)

- `latest` 5.0.0 (2026-07-17); repo pushed 2026-09-27; 1392 stars; 73 open issues.
- Licence: `package.json` says MIT, and an MIT `LICENSE` file exists at `packages/apple-targets/LICENSE` ("Copyright (c) 2025 Evan Bacon"). There is none at the repo root, which is why GitHub reports no licence.
- Supports a `share` target type. App Groups mirror `ios.entitlements['com.apple.security.application-groups']` or come from `expo-target.config.js`.
- `exportJs` is intended for App Clips and Share Extensions that use React Native.
- Requires CocoaPods 1.16.2+, Xcode 16+ and Expo SDK 53+.

(b) `expo-share-extension` (MaxAst)

- `latest` 5.0.6 and 6.0.0-beta, both 2026-02-23; MIT; pushed 2026-04-12; 554 stars.
- Its compatibility table stops at SDK 54 (5.0.0+). The App Group default is `'group.' + bundleId`.

(c) `expo-share-intent` (achorein)

- `latest` 8.0.1 (2026-07-10); MIT; 606 stars; 51 open issues.
- Peers `expo ^57`, `expo-linking >=57.0.1` and `expo-constants >=57.0.3`; its README maps SDK 57 to 8.0+.

(d) `expo-sharing` 57.0.22 (first-party)

- Experimental receive-share: `ios.enabled`, `ios.appGroupId` (default `group.{bundleId}`), `ios.activationRule`, Android `singleShareMimeTypes`/`multipleShareMimeTypes`, and `useIncomingShare()`.
- Expo warns: "On iOS the share extension opens the main target ... which is not officially supported by Apple and may stop working in a future iOS release."

- **Status:** verified. **Verdict:** corrected. An MIT `LICENSE` exists in `packages/apple-targets`, which resolves the licence concern. The verifier added the expo-share-intent counts.
- **Spec:** sections 3.1 and 4, "share-extension with an App Group (iOS, Swift, via config plugin)".
- **Sources:**
  - <https://registry.npmjs.org/@bacons/apple-targets>
  - <https://github.com/EvanBacon/expo-apple-targets/blob/main/packages/apple-targets/LICENSE>
  - <https://github.com/EvanBacon/expo-apple-targets/blob/main/packages/apple-targets/README.md>
  - <https://registry.npmjs.org/expo-share-extension>
  - <https://github.com/MaxAst/expo-share-extension>
  - <https://registry.npmjs.org/expo-share-intent>
  - <https://github.com/achorein/expo-share-intent>
  - <https://docs.expo.dev/versions/latest/sdk/sharing/>
- **Implication for Finly:** Use `@bacons/apple-targets` for a native Swift share extension that writes to the App Group. It is MIT-licensed, so no legal hold is needed. Use `expo-sharing`'s intent filters for the Android share target.

#### MOB-14. Which maintained document scanner wrappers exist?

(a) `react-native-document-scanner-plugin` (WebsiteBeaver): 2.0.4 (2026-01-02); MIT; 98,850 downloads in the week of 2026-09-21 to 27; 462 stars; 51 open issues; last pushed 2026-01-02. Android uses `play-services-mlkit-document-scanner:16.0.0`. The repo has `app.plugin.js` and an `expo-plugin` directory.

(b) `@dariyd/react-native-document-scanner`: 2.1.1 (2026-09-14); 38 stars; 4 issues. npm says MIT but the GitHub `LICENSE` is Apache-2.0. Needs RN >= 0.77.3. Its README contradicts itself: the intro claims full New Architecture support on both platforms, while its "New Architecture" section says Android uses the bridge.

(c) `expo-document-scanner` (DineshKachhot): 0.2.8 (2026-07-01); MIT; a Nitro module (peer `react-native-nitro-modules ^0.35.4`) using VisionKit and ML Kit.

(d) `@infinitered/react-native-mlkit-document-scanner`: 5.0.0 (2025-11-17); MIT. It is Android-only: its `expo-module.config.json` declares `platforms ['android']` and it has no `ios` directory.

Platform facts: ML Kit Document Scanner 16.0.0 needs API 21+ and 1.7 GB RAM; below that it returns `MlKitException` `UNSUPPORTED`. Google Play services downloads its models, logic and UI. Google says "No camera permission is needed from your app". It outputs JPEG and PDF. `VNDocumentCameraViewController` is available on iOS 13.0+ and is not deprecated.

- **Status:** verified. **Verdict:** corrected. (d) is Android-only; the verifier also noted the dariyd README contradiction.
- **Spec:** section 4, "a document scanner (VisionKit on iOS, ML Kit Document Scanner on Android, through a maintained wrapper or a small module)".
- **Sources:**
  - <https://registry.npmjs.org/react-native-document-scanner-plugin>
  - <https://github.com/websitebeaver/react-native-document-scanner-plugin>
  - <https://registry.npmjs.org/@dariyd/react-native-document-scanner>
  - <https://github.com/dariyd/react-native-document-scanner>
  - <https://registry.npmjs.org/expo-document-scanner>
  - <https://registry.npmjs.org/@infinitered/react-native-mlkit-document-scanner>
  - <https://github.com/infinitered/react-native-mlkit/blob/main/modules/react-native-mlkit-document-scanner/expo-module.config.json> (`platforms: [android]`)
  - <https://developers.google.com/ml-kit/vision/doc-scanner/android>
  - <https://developers.google.com/ml-kit/vision/doc-scanner> (no camera permission needed)
  - <https://developer.apple.com/tutorials/data/documentation/visionkit/vndocumentcameraviewcontroller.json>
- **Implication for Finly:** Build a small local Expo module that wraps `VNDocumentCameraViewController` and `GmsDocumentScanning`, and keep `react-native-document-scanner-plugin` as the fallback. Fall back to a plain camera or gallery picker on devices under 1.7 GB RAM or without Play services.

#### MOB-15. Can expo-local-authentication require Class 3 (BIOMETRIC_STRONG) on Android?

Partly. `expo-local-authentication` 57.0.3 has `biometricsSecurityLevel` (Android only, default `'weak'`); the docs say `'strong'` "allows only Android Class 3 biometrics". In the SDK 57 source, the allowed authenticators are that level OR `DEVICE_CREDENTIAL` unless `disableDeviceFallback` is set, so strict Class 3 needs both `{ biometricsSecurityLevel: 'strong', disableDeviceFallback: true }`. The source calls `localBiometricPrompt.authenticate(promptInfo)` without a CryptoObject, so the result is a UI gate and is not bound to a key. `getEnrolledLevelAsync` exists. The `faceIDPermission` config plugin option sets `NSFaceIDUsageDescription`. Face ID is not supported in Expo Go.

- **Status:** verified. **Verdict:** confirmed. The verifier read the SDK 57 Kotlin source (lines 209-233).
- **Spec:** section 4, "Biometrics through the platform's local authentication"; F9 app security.
- **Sources:**
  - <https://docs.expo.dev/versions/latest/sdk/local-authentication/>
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-local-authentication/android/src/main/java/expo/modules/localauthentication/LocalAuthenticationModule.kt>
  - <https://registry.npmjs.org/expo-local-authentication>
- **Implication for Finly:** Protect secrets with `expo-secure-store` `requireAuthentication`, which is crypto-bound. Use `expo-local-authentication` only for UX gating and enrolment detection.

#### MOB-16. How does expo-secure-store store data?

`expo-secure-store` `latest` is 57.0.4.

- **iOS:** values are Keychain `kSecClassGenericPassword` entries with `keychainAccessible` options (`WHEN_UNLOCKED` by default, `THIS_DEVICE_ONLY` variants, `AFTER_FIRST_UNLOCK`, `WHEN_PASSCODE_SET_THIS_DEVICE_ONLY`) and `accessGroup`. Data persists across uninstall and reinstall with the same bundle ID, but the docs say this is "not guaranteed and you should never rely on" it. `requireAuthentication` uses `SecAccessControlCreateWithFlags` with `.biometryCurrentSet`.
- **Android:** values are stored in SharedPreferences, encrypted with AES/GCM/NoPadding and a 256-bit Keystore key, and removed on uninstall. `configureAndroidBackup` (default true) excludes the data from Auto Backup. `requireAuthentication` sets `setUserAuthenticationRequired`, checks `canAuthenticate(BIOMETRIC_STRONG)` and decrypts through BiometricPrompt with a `CryptoObject(cipher)`.
- **Both:** `requireAuthentication` data "will become inaccessible if there are changes to the user's biometric settings". `requireAuthentication` is not supported in Expo Go when biometrics are available. Some iOS releases have historically rejected values over roughly 2048 bytes. The SDK 58 beta adds `requireConfirmation` on Android for authenticated reads and writes.

- **Status:** verified. **Verdict:** confirmed from the docs and the SDK 57 iOS and Android source.
- **Spec:** section 4, "Tokens and keys only in Keychain/Keystore".
- **Sources:**
  - <https://docs.expo.dev/versions/latest/sdk/securestore/>
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/android/src/main/java/expo/modules/securestore/encryptors/AESEncryptor.kt>
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/android/src/main/java/expo/modules/securestore/AuthenticationPrompt.kt>
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/expo-secure-store/ios/SecureStoreModule.swift>
  - <https://registry.npmjs.org/expo-secure-store>
  - <https://expo.dev/changelog/sdk-58-beta>
- **Implication for Finly:** The threat model should say that Android values are Keystore-encrypted rather than stored inside Keystore. Use `WHEN_UNLOCKED_THIS_DEVICE_ONLY` for tokens, wipe leftover Keychain items after a reinstall, and plan re-enrolment when biometrics change.

#### MOB-17. What is the latest TanStack Query?

`@tanstack/react-query` `latest` is 5.104.0 (2026-09-26), MIT, with peer `react ^18 || ^19`; `previous` is 4.44.0. There is no React Query v6. Among the adapters, only `@tanstack/svelte-query` has a 6.x `latest` (6.3.0). `@tanstack/vue-query`, `query-core` and `react-query-persist-client` are all at 5.104.0.

- **Status:** verified. **Verdict:** corrected. Vue Query is not on v6; only Svelte Query is.
- **Spec:** section 4, "Server state with TanStack Query".
- **Sources:**
  - <https://registry.npmjs.org/@tanstack/react-query>
  - <https://registry.npmjs.org/@tanstack/vue-query> (latest 5.104.0)
  - <https://registry.npmjs.org/@tanstack/svelte-query> (latest 6.3.0)
- **Implication for Finly:** Pin `@tanstack/react-query` and `@tanstack/react-query-persist-client` at `^5.104`.

#### MOB-18. What is the latest Zustand?

`zustand` `latest` is 5.0.15, published 2026-08-13, MIT.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4, "a small store (Zustand) for UI state".
- **Sources:** <https://registry.npmjs.org/zustand>
- **Implication for Finly:** Pin `zustand ^5.0.15` for UI-only state. Keep financial data out of Zustand's `persist` middleware.

#### MOB-19. What is the status of Hermes?

Expo says "The Hermes engine is the default JavaScript engine used by Expo". SDK 56 made Hermes V1 the default, with an opt-out through `useHermesV1` in `expo-build-properties`. The SDK 56 changelog lists a known Hermes V1 memory regression with `react-native-worklets` and Reanimated; SDK 57 resolves it: expo@57.0.9 fixed the memory regression, and expo@57.0.17 fixed a startup-time regression "during development". The Expo Hermes guide still describes choosing JSC per platform with `jsEngine`, but the `jsEngine` field is absent from `@expo/config-types` `ExpoConfig.ts` on the sdk-56 and sdk-57 branches (it is present on sdk-55) and from the current app config reference. The guide is probably stale, and JSC selection through app config is not confirmed for SDK 57. On npm, `hermes-compiler` `latest-v1` is 260318099.0.4 (2026-09-27) and `latest` is 250829098.0.19.

- **Status:** partially_verified. **Verdict:** corrected. The 57.0.17 fix is for development startup, not production. JSC selection could not be confirmed for SDK 57.
- **Spec:** section 4 apps/mobile; packages/i18n.
- **Sources:**
  - <https://docs.expo.dev/guides/using-hermes/>
  - <https://expo.dev/changelog/sdk-56> (Hermes V1 default; `useHermesV1` opt-out; known regression)
  - <https://expo.dev/changelog/sdk-57> (fixes in 57.0.9 and 57.0.17)
  - <https://raw.githubusercontent.com/expo/expo/sdk-57/packages/@expo/config-types/src/ExpoConfig.ts> (no `jsEngine` field)
  - <https://registry.npmjs.org/hermes-compiler>
- **Implication for Finly:** Use Hermes V1 with expo >= 57.0.9 (>= 57.0.23 for scene support). Do not plan a JSC fallback. Test `id-ID` Intl formatting on Hermes V1.

#### MOB-20. Expo push service or direct FCM/APNs?

`expo-notifications` `latest` is 57.0.21 (2026-09-24); `expo-server-sdk` is 7.2.0 (2026-08-24).

Expo push service limits:

- 600 notifications per second per project, 100 messages per request, and a 4096-byte payload (`MessageTooBig`).
- 1000 receipt IDs per request. Check receipts about 15 minutes after sending; they are cleared after 24 hours.
- Delivery to Google and Apple is at least one attempt, best effort, with no SLA.
- An enhanced-security access token can be required from the EAS dashboard.

Privacy (Expo FAQ): notifications are "stored only in memory and in message queues, not in databases", but Expo staff may see contents while actively debugging.

Other constraints: direct FCM/APNs sending with native device tokens is supported. Push needs a development build because it is "not built into Expo Go". Headless background notifications are not guaranteed under Doze or after too many sends; Apple recommends no more than two or three per hour. An Android force-stop blocks delivery until the app is reopened. The SDK 58 beta shows foreground notifications by default unless `setNotificationHandler` says otherwise.

- **Status:** verified. **Verdict:** confirmed. The Expo Go wording applies generally, not only to Android.
- **Spec:** section 4, "Push through FCM and APNs (or the Expo push service) plus Web Push".
- **Sources:**
  - <https://docs.expo.dev/push-notifications/sending-notifications/>
  - <https://docs.expo.dev/push-notifications/faq.md>
  - <https://docs.expo.dev/push-notifications/what-you-need-to-know.md>
  - <https://docs.expo.dev/push-notifications/sending-notifications-custom/>
  - <https://registry.npmjs.org/expo-notifications>
  - <https://registry.npmjs.org/expo-server-sdk>
  - <https://expo.dev/changelog/sdk-58-beta>
- **Implication for Finly:** Use `expo-notifications` on the client and send directly to FCM and APNs from the worker; record this in an ADR. Keep payloads generic, with no amounts or names.

#### MOB-21. Does the Expo Modules API cover the spec's share extension "via config plugin"?

Not by itself. The Expo Modules API exposes native code to JavaScript; creating an extension target needs a config plugin that edits the Xcode project, such as `@bacons/apple-targets` (share target type), `expo-sharing`'s experimental plugin or `expo-share-intent`. The Expo docs do not say to use local modules instead of inline modules for app extensions. The inline modules reference offers `expo.experiments.inlineModules.xcodeProjectTargets` to add inline module files to other Xcode targets (for example widgets), but the extension target must already exist. The app-side reader for the App Group container can be an Expo module, and `expo-secure-store` `accessGroup` covers shared Keychain items.

- **Status:** partially_verified. **Verdict:** corrected. The claim that Expo directs app extensions to local modules was removed.
- **Spec:** section 4, "share-extension with an App Group (iOS, Swift, via config plugin)".
- **Sources:**
  - <https://docs.expo.dev/modules/inline-modules-reference.md> (`xcodeProjectTargets`)
  - <https://github.com/EvanBacon/expo-apple-targets/blob/main/packages/apple-targets/README.md>
  - <https://docs.expo.dev/versions/latest/sdk/sharing/>
  - <https://docs.expo.dev/versions/latest/sdk/securestore/>
- **Implication for Finly:** Split the work into two tasks: (1) the Swift extension target through `@bacons/apple-targets`, and (2) an Expo module in the app that drains the App Group inbox into the outbox.

---

## Web, backend and tooling

#### S4-01. Which Node.js lines are supported?

- **Active LTS:** Node 24 "Krypton" (LTS since 2025-10-28; moves to Maintenance 2026-10-20; EOL 2028-04-30; latest 24.21.0, 2026-09-07).
- **Maintenance LTS:** Node 22 "Jod" (EOL 2027-04-30; latest 22.23.3, 2026-09-23).
- **Current:** Node 26 (26.10.0, 2026-09-21). It becomes LTS on 2026-10-28, enters Maintenance on 2027-10-20 and reaches EOL on 2029-04-30.
- Node 20 reached EOL on 2026-04-30 and Node 25 on 2026-06-01.

A new release model (blog dated 2026-03-10) starts with 27.x: one major a year (April), and every release becomes LTS. Node 26 is the last line under the old model. `schedule.json` lists the v27 alpha from 2026-10-28, 27.0.0 on 2027-04-22 and EOL on 2030-04-30.

Tool floors: react-native 0.87.1 needs `^22.13 || ^24.3 || >=26`; vitest 5.0.2 needs `^22.12 || ^24 || >=26`; the Nest 12 CLI (per its migration guide) needs 22.22.3+, 24.15+ or 26+; Sentry JS v11 needs `>=20.19` (excluding 22.0–22.11 and 23.0–23.1).

- **Status:** verified. **Verdict:** confirmed. The verifier added exact v27 dates from `schedule.json`.
- **Spec:** section 4 Monorepo and services.
- **Sources:**
  - <https://raw.githubusercontent.com/nodejs/Release/main/schedule.json>
  - <https://nodejs.org/dist/index.json> (latest per line: 26.10.0, 24.21.0, 22.23.3)
  - <https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule> (2026-03-10; annual model from v27)
  - <https://registry.npmjs.org/react-native> (engines of 0.87.1)
  - <https://registry.npmjs.org/vitest> (engines of 5.0.2)
- **Implication for Finly:** Pin Node 24 LTS now (`.nvmrc`, `engines`, Docker base images) and plan a move to Node 26 after it becomes LTS on 2026-10-28, since 26 is supported until 2029-04-30. Record this in an ADR. Node 20 is not allowed.

#### S4-02. What is the latest pnpm, and what changed?

The npm `latest` tag is 12.6.0 (2026-09-22); 12.0.0 was published 2026-08-26; `latest-11` is 11.27.1 (`next-11` is 11.28.1, `next-12` is 12.8.0). pnpm 12 is a Rust rewrite declared stable. It keeps pnpm 11's commands, flags, settings and lockfile format, with eight documented differences: project-aware global bins, HTTPS-canonical git dependency resolution, naming package managers, deterministic cycle breaking, hardlink-first `packageImportMethod: auto` on Linux, stricter `engineStrict` for optional subtrees, removal of `--resolution-only` (use `pnpm peers check`), and rejection of `--frozen-lockfile false`.

pnpm 11 (2026-04-28) changes that carry forward: `.npmrc` holds auth and registry settings only, and other settings live in `pnpm-workspace.yaml`; `minimumReleaseAge` defaults to 1 day (1440 minutes); `allowBuilds` replaces `onlyBuiltDependencies` and related settings; `strictDepBuilds` and `blockExoticSubdeps` default to true; pnpm 11 needs Node 22+. pnpm 12 from npm declares engines `node >=18`, and the compatibility table lists Node 18–26. The standalone build needs no Node.

- **Status:** verified. **Verdict:** confirmed. The pnpm 12 blog (2026-08-10) predates the `latest` tag switch.
- **Spec:** section 4 Monorepo.
- **Sources:**
  - <https://registry.npmjs.org/-/package/pnpm/dist-tags>
  - <https://raw.githubusercontent.com/pnpm/pnpm.io/main/blog/2026-08-10-whats-different-in-pnpm-12.md>
  - <https://github.com/pnpm/pnpm/releases/tag/v11.0.0>
  - <https://raw.githubusercontent.com/pnpm/pnpm.io/main/docs/installation.md> (compatibility table)
- **Implication for Finly:** Pin pnpm 12.x through `packageManager`/`devEngines` and put all workspace settings in `pnpm-workspace.yaml`. Keep the supply-chain defaults (`minimumReleaseAge`, an `allowBuilds` allowlist) and record them in the dependency-policy ADR.

#### S4-03. What is the latest Turborepo?

`turbo` 2.11.5 was published on 2026-09-28. The 2.11 blog post (2026-09-18) is titled "Native support for Rust, Python, and Go, more package managers, and production pruning". The v2.11.0 release notes include Cargo crate discovery, native uv tasks, faster pnpm/yarn/berry lockfile parsing, prune improvements, and "chore: Upgrade repository to pnpm 12". The 2.9 blog post (2026-03-25; npm publish 2026-03-30) lists "deprecations to prepare for 3.0". 2.10 (2026-06-24) added graceful task shutdown and local cache eviction.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 Monorepo.
- **Sources:**
  - <https://registry.npmjs.org/-/package/turbo/dist-tags>
  - <https://turborepo.dev/blog>
  - <https://github.com/vercel/turborepo/releases/tag/v2.11.0>
- **Implication for Finly:** Pin turbo 2.11.x and avoid config deprecated in 2.9, so the 3.0 upgrade stays cheap. Evaluate the 2.11 uv/Python support for putting `services/ml` in the task graph.

#### S4-04. What is the latest TypeScript, and what is the status of the Go compiler?

`typescript@latest` is 7.0.2 (2026-07-08), the Go-native port, which the announcement says is 8–12x faster on full builds. TypeScript 6.0.2 (2026-03-23; the latest 6.x is 6.0.3 from 2026-04-16) was the last JavaScript-based release. TypeScript 7.0 ships without a programmatic API ("We expect TypeScript 7.1 to ship with a new (and different) API"). It removes `target es5`, `downlevelIteration`, `moduleResolution node/node10/classic`, `baseUrl`, and `module amd/umd/systemjs/none`. TypeScript 6 runs side by side through the npm alias `typescript@npm:@typescript/typescript6`, which provides `tsc6` (the `@typescript/typescript6` package is at 6.0.2). typescript-go PR #2343 ("--experimentalDecorators and --emitDecoratorMetadata") merged on 2025-12-12.

Ecosystem ranges: typescript-eslint 8.70.1 declares peer `typescript >=4.8.4 <6.1.0`. `@nestjs/swagger` 12.0.2 declares `typescript ^5.5.0 || ^6.0.0` as an optional peer. openapi-typescript 7.13.0 declares `^5.x`. Next.js 16.3 can use TypeScript 7 for `next build` type checking.

- **Status:** verified. **Verdict:** confirmed. The Microsoft blog does not mention decorators; the PR confirms decorator emit support.
- **Spec:** section 4 Monorepo (strict TypeScript).
- **Sources:**
  - <https://registry.npmjs.org/-/package/typescript/dist-tags>
  - <https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/>
  - <https://github.com/microsoft/typescript-go/pull/2343>
  - <https://registry.npmjs.org/typescript-eslint> (peer range of 8.70.1)
  - <https://registry.npmjs.org/@nestjs/swagger> (typescript optional peer)
  - <https://nextjs.org/blog/next-16-3>
- **Implication for Finly:** Write an ADR: install `typescript` 6.0.x as the resolvable package for tools that need the API (nest build and the swagger plugin, typescript-eslint, openapi-typescript), and add TypeScript 7 under an alias for fast `--noEmit` checks in CI. Keep tsconfig free of `baseUrl` and node10 resolution so a later full move to 7.x is trivial.

#### S4-05. What is the latest Next.js, and which React does it use?

`next@latest` is 16.3.6 (2026-09-22). It is an out-of-band fix for GHSA-vcvr-r3jv-pc5j, a critical remote-code-execution flaw in the Node.js `ImageResponse` (next/og, through Satori upstream GHSA-wx4j-mvgx-mqwp) that affects >=16.2.0 <16.3.6; 15.5.26 got hardening only. A scheduled security release on 2026-09-30 will publish 16.3.7 and 15.5.27, fixing nine vulnerabilities (1 critical, 2 high, 5 medium, 1 low). Support policy: 16.x (released 2025-10-21) is Active LTS. 15.x is Maintenance LTS for two years after its 2024-10-21 release, which puts its end at about 2026-10-21. Next 16.3.6 requires Node >=20.9.0 and accepts react/react-dom `^18.2 || ^19`. `react@latest` is 19.3.0 (2026-09-09). Next 16.3 (2026-08-03) adds Instant Navigations (`cacheComponents` + `partialPrefetching`), root params, `catchError` boundaries and an experimental `useOffline`. Next.js published scheduled security releases in July, August and September 2026.

- **Status:** verified. **Verdict:** confirmed. The 15.x end date is derived from the two-year rule, not stated on the page. The monthly cadence is inferred from the July, August and September posts.
- **Spec:** section 4 apps/web and apps/admin.
- **Sources:**
  - <https://registry.npmjs.org/-/package/next/dist-tags>
  - <https://nextjs.org/blog/nextjs-security-update-september-22-2026>
  - <https://nextjs.org/blog/upcoming-nextjs-security-release-september-2026>
  - <https://nextjs.org/support-policy>
  - <https://nextjs.org/blog/next-16-3>
  - <https://registry.npmjs.org/react> (19.3.0, 2026-09-09)
  - <https://nextjs.org/blog/july-2026-security-release> (seen in search results only)
- **Implication for Finly:** Start web and admin on next 16.3.x with React 19.3.0, and bump to 16.3.7 once it ships on 2026-09-30. Set up automated security bumps (Renovate with a fast lane), because Next.js now runs scheduled monthly security releases.

#### S4-06. What is the latest Tailwind CSS, and how is v4 configured?

`tailwindcss@latest` is 4.3.3 (2026-07-16). 4.0.0 was published to npm on 2025-01-21 (UTC) and announced on 2025-01-22. 4.3.0 came out on 2026-05-08, and v3 is kept under the `v3-lts` tag at 3.4.19. Configuration is CSS-first: tokens are declared in `@theme { --color-*: ... }`. A JS config is loaded only through `@config`, and its `corePlugins`, `safelist` and `separator` options are not supported ("To safelist utilities in v4 use @source inline()"). Minimum browsers are Chrome 111, Safari 16.4 and Firefox 128. Tailwind Labs announced joining Shopify on 2026-09-09: "Everything will always be MIT-licensed".

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 apps/web; packages/design-tokens.
- **Sources:**
  - <https://registry.npmjs.org/-/package/tailwindcss/dist-tags>
  - <https://tailwindcss.com/docs/functions-and-directives>
  - <https://tailwindcss.com/docs/compatibility>
  - <https://tailwindcss.com/blog/tailwind-is-joining-shopify>
- **Implication for Finly:** `packages/design-tokens` should generate a CSS `@theme` block for web and a JS object for React Native. Record the Chrome 111 / Safari 16.4 browser floor in an ADR, because older Android browsers used in Indonesia will not be supported.

#### S4-07. What is the status of Radix UI and shadcn/ui?

Radix is maintained, but momentum has shifted. The unified `radix-ui` package is at 1.6.7 (2026-07-24), with 1.7.0-rc on `next`. The `radix-ui/primitives` repo is not archived; its last commits are from 2026-07-31 (last push 2026-08-08). GitHub's `open_issues_count` is 356, but that includes pull requests; open issues alone number about 204. The shadcn CLI is at 4.21.0 (2026-09-04). Since July 2026, `shadcn init` defaults to Base UI (`@base-ui/react` 1.8.0, 2026-09-04), with the statement "Radix is not being deprecated. We still support it, and every update and new component will ship for both libraries". Radix can still be chosen with `shadcn init -b radix`.

- **Status:** verified. **Verdict:** corrected (open issue count only).
- **Spec:** section 4 apps/web, "accessible headless components (Radix-based)".
- **Sources:**
  - <https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default>
  - <https://api.github.com/repos/radix-ui/primitives> (archived=false, pushed_at 2026-08-08, open_issues_count 356 including PRs)
  - <https://api.github.com/search/issues?q=repo:radix-ui/primitives+type:issue+state:open> (204 open issues)
  - <https://registry.npmjs.org/radix-ui>
  - <https://registry.npmjs.org/@base-ui/react>
- **Implication for Finly:** The spec's Radix default is still valid. Write an ADR choosing between Radix (spec default, `-b radix`) and Base UI (shadcn's new default, more activity), and keep the choice behind the shadcn component layer so it can be swapped later.

#### S4-08. How should the Next.js App Router build a PWA with Web Push?

The official Next.js guide (docs version 16.3.6, last updated 2026-07-30) builds a PWA from `app/manifest.ts`, a hand-written service worker for `push` and `notificationclick`, and the `web-push` library with VAPID keys through Server Actions. It lists Web Push support as iOS 16.4+ for apps installed to the Home Screen, Safari 16 on macOS 13+, Chromium browsers and Firefox. For full service-worker offline caching it says "one option is Serwist", with Turbopack and webpack examples, and it points to the experimental `useOffline` hook. Serwist `latest` is 9.5.12 (2026-07-22), with 10.0.0-preview.14 in progress; "Serwist 10 and newer will only support Next.js 15.0.0 and above". Turbopack integration uses `@serwist/turbopack` (9.5.12) plus esbuild, serving the worker from the route handler `app/serwist/[path]/route.ts` via `createSerwistRoute`. `web-push` 3.6.7 (MPL-2.0) was last published on 2024-01-16.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 apps/web, "Installable PWA with web push"; Push.
- **Sources:**
  - <https://nextjs.org/docs/app/guides/progressive-web-apps>
  - <https://serwist.pages.dev/docs/next/turbo>
  - <https://registry.npmjs.org/-/package/serwist/dist-tags>
  - <https://registry.npmjs.org/-/package/@serwist/turbopack/dist-tags>
  - <https://registry.npmjs.org/web-push>
- **Implication for Finly:** Use the manifest plus a small push service worker, with `@serwist/turbopack` for precaching and offline shells, and send pushes from the worker service. Push payloads carry only an opaque notification id and neutral text; details are fetched after auth. On iOS, web push works only after the app is added to the Home Screen, so onboarding copy must explain this.

#### S4-09. Which ICU MessageFormat library works on both React Native (Hermes) and Next.js?

`next-intl` 4.14.7 (2026-09-24) declares peer `next ^12–^16` and uses ICU message syntax. Its core, `use-intl` 4.14.7, is documented for React Native. Runtime requirements are `Intl.Locale` for basic use, plus `Intl.DateTimeFormat`, `NumberFormat`, `PluralRules`, `RelativeTimeFormat`, `ListFormat` and `DisplayNames` depending on the features used. `react-intl` 12.1.3 (2026-09-24, BSD-3-Clause) depends on `intl-messageformat` 12.1.2; its majors in 2026 were 10.0.0 on 2026-03-16, and 11.0.0 and 12.0.0 both on 2026-09-15.

Hermes support is unclear. Hermes's `IntlAPIs.md` (last changed 2025-01-30) lists only `Collator`, `NumberFormat`, `DateTimeFormat` and `getCanonicalLocales` as supported on both platforms. FormatJS contradicts itself: its `intl-pluralrules` polyfill page says "Since React Native uses Hermes which does not support Intl.PluralRules, import /polyfill-force", while its newer "React Native + Hermes" guide lists `Intl.PluralRules`, `Intl.Locale` and `getCanonicalLocales` as supported natively ("polyfill for older Hermes"), `NumberFormat` and `DateTimeFormat` as partial, and `RelativeTimeFormat`, `ListFormat`, `DisplayNames`, `DurationFormat` and `Segmenter` as unsupported. That guide recommends runtime `shouldPolyfill` detection because "Hermes Intl support evolves between versions". Both libraries work in both environments once the needed polyfills are loaded.

- **Status:** partially_verified. **Verdict:** corrected. The newer FormatJS guide contradicts the polyfill page the researcher relied on; Hermes's own doc is stale and the runtime state is unconfirmed.
- **Spec:** section 4 packages/i18n (ICU messages for id and en).
- **Sources:**
  - <https://next-intl.dev/docs/environments/core-library>
  - <https://next-intl.dev/docs/environments/runtime-requirements>
  - <https://formatjs.github.io/docs/polyfills/intl-pluralrules/>
  - <https://formatjs.github.io/docs/guides/react-native-hermes>
  - <https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md> (last commit 2025-01-30)
  - <https://registry.npmjs.org/react-intl>
- **Implication for Finly:** Keep shared ICU catalogs in `packages/i18n`, use `next-intl` on web and `use-intl` on mobile (same API), and load FormatJS polyfills gated by `shouldPolyfill` (always `RelativeTimeFormat` and `ListFormat` if used; `PluralRules` and `Locale` only when detection says so), with `id` and `en` data only. Confirm on real devices before choosing `polyfill-force`.

#### S4-10. What is the latest NestJS and its Fastify version?

`@nestjs/core` and `@nestjs/platform-fastify` are at 12.1.1 (2026-09-28); 12.0.0 was released on 2026-08-27. `platform-fastify` 12.1.1 pins `fastify` 5.12.5, which is also Fastify's latest (6.0.0-alpha.4 is on `next`). All core Nest packages ship as ESM, and CommonJS apps keep working through `require(esm)`; `nest upgrade` leaves the module format alone. The release notes say "v12 requires Node.js v20.19+ or v22.12+" (package engines say `>= 20`). The migration guide says CLI code generation (`nest new`, `nest generate`) needs v22.22.3+, v24.15+ or v26+, although `@nestjs/cli` 12.0.8's engines field declares only `>= 20.11`. The upgrade bumps TypeScript to v6. Nest 12 adds `StandardSchemaValidationPipe`, a `schema` option on `@Body`/`@Query`/`@Param`/`@RawBody`/`@MessageBody` (Zod, Valibot, ArkType), and `StandardSchemaSerializerInterceptor`. `@nestjs/bullmq` 12.0.0 accepts `bullmq ^3–^6`, and `@nestjs/platform-socket.io` 12.1.1 pins `socket.io` 4.8.3 (socket.io latest is 4.8.4).

- **Status:** verified. **Verdict:** corrected. The runtime floor is "v20.19+ or v22.12+" (any later line, including 24). The verifier added the CLI engines mismatch and the socket.io patch gap.
- **Spec:** section 4 services/api (NestJS, Fastify adapter).
- **Sources:**
  - <https://registry.npmjs.org/@nestjs/platform-fastify>
  - <https://github.com/nestjs/nest/releases/tag/v12.0.0>
  - <https://docs.nestjs.com/migration-guide>
  - <https://docs.nestjs.com/techniques/validation>
  - <https://registry.npmjs.org/@nestjs/bullmq>
  - <https://registry.npmjs.org/@nestjs/cli>
- **Implication for Finly:** Start on Nest 12 with Fastify 5 on Node 24, which meets both the runtime and CLI floors. Use the Standard Schema pipe with the shared zod schemas from `packages/validation` instead of class-validator DTOs. Record the ESM-vs-CJS choice in an ADR, and note that `platform-socket.io` pins socket.io one patch behind.

#### S4-11. Does @nestjs/swagger emit OpenAPI 3.1?

`@nestjs/swagger` 12.0.2 (2026-09-23) defaults to `openapi: '3.0.0'` in `buildDocumentBase`, and `DocumentBuilder.setOpenAPIVersion()` accepts any semver string such as `'3.1.0'`. Since 12.0.0, nullability is normalized on the finished document to match its declared version: for 3.1.0+ it emits type unions (`type: ['string','null']`) instead of `nullable`. The interfaces include the 3.1 `webhooks` object. The new `standardSchemaConverter` document option reflects schemas passed to Nest 12 route decorators. The Nest docs add that for libraries implementing Standard JSON Schema, which zod 4.6.5 does, "Nest converts the schemas itself" and it "requests the openapi-3.0 target". The docs' zod-openapi converter example (in docs.nestjs.com/openapi/introduction) passes `openapiVersion: '3.0.0'`.

Alternatives: `nestjs-zod` 5.5.0 (2026-07-25) declares peers `@nestjs/common ^10||^11` and `@nestjs/swagger ^7.4.2||^8||^11`, so it does not support Nest 12. The `zod-openapi` 6.0.2 README lists only 3.1.0 (minimum) and 3.1.1, but its published types accept `openapiVersion` 3.0.0–3.0.3, 3.1.0, 3.1.1 and 3.2.0 (default 3.1.0) and switch to zod's `openapi-3.0` target below 3.1.0, so the README is stale. `@asteasolutions/zod-to-openapi` 9.1.0 provides `OpenApiGeneratorV3`, `V31` and `V32`.

- **Status:** verified. **Verdict:** corrected. zod-openapi supports 3.0.x through 3.2.0 in its shipped types; the `'3.0.0'` example is in the Nest docs, not the release notes; Nest's zero-config path always uses the openapi-3.0 target.
- **Spec:** section 4 services/api, "REST with OpenAPI 3.1 as the contract".
- **Sources:**
  - <https://github.com/nestjs/swagger/releases/tag/12.0.0>
  - <https://github.com/nestjs/swagger/blob/master/lib/fixtures/document.base.ts>
  - <https://github.com/nestjs/swagger/blob/master/lib/document-builder.ts>
  - <https://docs.nestjs.com/openapi/introduction> (Standard Schema section)
  - <https://registry.npmjs.org/nestjs-zod> (peers of 5.5.0)
  - <https://registry.npmjs.org/zod-openapi/6.0.2> (types: openApiVersions 3.0.0..3.2.0)
  - <https://github.com/samchungy/zod-openapi> (README section is stale)
  - <https://github.com/asteasolutions/zod-to-openapi>
- **Implication for Finly:** OpenAPI 3.1 is achievable with `@nestjs/swagger` 12 by calling `setOpenAPIVersion('3.1.0')` and supplying an explicit `standardSchemaConverter` that calls zod-openapi `createSchema` with `openapiVersion: '3.1.0'`. Relying on Nest's built-in zod conversion would put 3.0-dialect schemas into a 3.1 document. Do not adopt `nestjs-zod` until it declares Nest 12, and add a CI contract test that validates the emitted document as 3.1.

#### S4-12. Which Socket.IO Redis adapter should be used?

`socket.io` is at 4.8.4 (2026-09-25). `@socket.io/redis-adapter` 8.3.0 was last published on 2024-03-13. It works with the `redis` and `ioredis` clients and offers `createShardedAdapter()` for Redis 7.0+ sharded pub/sub (needs redis@4.6.0+ or ioredis@5.9.0+). It does not support connection state recovery, and during a Redis outage "the packets will only be sent to the clients that are connected to the current server". `@socket.io/redis-streams-adapter` 0.3.1 (2026-03-12) "will properly handle any temporary disconnection to the Redis server and resume the stream without losing any packets", supports connection state recovery and is "also compatible with Valkey". Both adapters require sticky sessions.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 services/api, "Socket.IO with the Redis adapter".
- **Sources:**
  - <https://socket.io/docs/v4/redis-adapter/>
  - <https://socket.io/docs/v4/redis-streams-adapter/>
  - <https://registry.npmjs.org/@socket.io/redis-streams-adapter>
  - <https://registry.npmjs.org/@socket.io/redis-adapter>
- **Implication for Finly:** Write an ADR that prefers `@socket.io/redis-streams-adapter` with connection state recovery over the classic pub/sub adapter, and configure sticky sessions at the load balancer. Treat realtime events as hints and let clients refetch through REST.

#### S4-13. What does BullMQ 6 need from Redis or Valkey?

`bullmq` is at 6.3.9 (2026-09-25); 6.0.0 was released on 2026-07-30. v6 breaking changes: pluggable backends (`IQueueBackend`, with Redis and PostgreSQL implementations); the optional `Connection` constructor parameter replaced by an optional `BackendFactory`; `Queue#client` and similar Redis internals removed; legacy repeatable jobs removed (migrate to Job Schedulers); `Worker#resume()` is now async; minimum Node 14.17. `ioredis`, `redis`, `pg` and `bullmq-otel` are peers. The docs say BullMQ is "full Redis compliant with version 6.2.0 or newer" and that `maxmemory-policy` must be `noeviction`. The AWS guide says to use node-based ElastiCache, "not the serverless version, as serverless for the moment uses an incompatible maxmemory-policy". CI tests Redis 7, Valkey 8 and Dragonfly. The PostgreSQL backend needs PG 13+ (14+ recommended), and "The Redis backend remains the default and the most battle-tested option". `bullmq-otel` 2.0.1 requires bullmq >=6.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 services/worker.
- **Sources:**
  - <https://docs.bullmq.io/changelog>
  - <https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/redis-tm-compatibility/README.md>
  - <https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/going-to-production.md>
  - <https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/redis-tm-hosting/aws-elasticache.md>
  - <https://github.com/taskforcesh/bullmq/blob/master/docs/gitbook/guide/postgresql.md>
  - <https://github.com/taskforcesh/bullmq/blob/master/.github/workflows/test.yml>
  - <https://registry.npmjs.org/bullmq>
- **Implication for Finly:** Use BullMQ 6 on node-based Valkey (ElastiCache or Memorystore, not ElastiCache Serverless) with a `noeviction` parameter group, and keep any evicting cache on a separate instance. Build reminders and recaps on Job Schedulers.

#### S4-14. What do Drizzle ORM and drizzle-kit offer for PostgreSQL RLS and SQL migrations?

`drizzle-orm` 0.45.3 and `drizzle-kit` 0.31.11 are the stable `latest` tags (both 2026-09-21; 0.45.3 adds a Netlify DB driver). v1 is still a prerelease: the `rc` tag is 1.0.0-rc.4 (2026-06-27), with breaking changes such as removal of RQB v1 from sqlite; an rc.5 snapshot build exists but no official rc.5. 0.45.2 (2026-03-27) fixed escaping in `sql.identifier()` and `sql.as()` that could cause SQL injection (CWE-89). RLS arrived in 0.36.0 (2024-10-30): `pgPolicy` (as/to/for/using/withCheck), `pgRole` (with `.existing()`), `pgTable.withRLS()`, `.link()` for existing tables, and `securityInvoker` for views. drizzle-kit manages roles through `entities.roles`. `drizzle-kit generate` produces SQL files, applied with `drizzle-kit migrate` or runtime `migrate()`. drizzle-orm lists `expo-sqlite >=14` as a peer.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 Data, "Drizzle ORM with SQL migrations, row-level security as defense in depth".
- **Sources:**
  - <https://registry.npmjs.org/-/package/drizzle-orm/dist-tags>
  - <https://github.com/drizzle-team/drizzle-orm/releases> (0.45.2 SQL-injection fix, v1.0.0-rc.4, 0.45.3)
  - <https://orm.drizzle.team/docs/rls>
  - <https://orm.drizzle.team/docs/migrations>
- **Implication for Finly:** Pin `drizzle-orm >=0.45.3` and `drizzle-kit` 0.31.x, and record in an ADR whether to adopt the long-running v1 RC now or migrate after GA. Declare RLS policies in schema code, review the generated SQL in PRs, and set per-request session variables inside transactions.

#### S4-15. What is the latest PostgreSQL major?

PostgreSQL 18 was first released on 2025-09-25; the current minor is 18.6 (2026-08-13) and support runs to 2030-11-14. PostgreSQL 19 is in beta (Beta 4, 2026-09-24). PostgreSQL 14 stops receiving fixes on 2026-11-12. Amazon RDS has offered PostgreSQL 18 since 2025-11-14 (18.1; 18.6 since 2026-08-25), with standard support to 2031-02-28. RDS says it adds new majors "within 30 days of the community release" of the `<major>.1` minor. Cloud SQL lists "PostgreSQL 18 (default)" at minor 18.6.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 Data, "PostgreSQL 16 or newer".
- **Sources:**
  - <https://www.postgresql.org/support/versioning/>
  - <https://www.postgresql.org/>
  - <https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-release-calendar.html>
  - <https://docs.cloud.google.com/sql/docs/postgres/db-versions>
- **Implication for Finly:** Target PostgreSQL 18 on RDS in Jakarta or Cloud SQL (this satisfies "16 or newer"), and run the same major in docker-compose for dev and CI. Revisit PostgreSQL 19 after its .1 minor.

#### S4-16. How are Redis and Valkey licensed, and which managed services offer them?

Redis 8.0 and later are tri-licensed RSALv2 / SSPLv1 / AGPLv3. Redis 7.4 was RSALv2 or SSPLv1 (after the March 2024 change), and 7.2 and earlier are BSD-3-Clause. The latest Redis is 8.10.2 (2026-09-17). Valkey is BSD-3-Clause, with latest stable 9.1.2 and 9.0.6 (2026-09-01) and 9.2.0-rc1 (2026-09-16). AWS ElastiCache offers Valkey 7.2 through 9.1 and Redis OSS up to 7.1 only (no Redis 8), and lists Asia Pacific (Jakarta) `ap-southeast-3`. Google Memorystore for Valkey is available in `asia-southeast2` (Jakarta, zones a, b and c).

- **Status:** verified. **Verdict:** confirmed. The verifier added the Redis 7.4 licence tier.
- **Spec:** section 4 Data, "Redis".
- **Sources:**
  - <https://redis.io/legal/licenses/>
  - <https://github.com/valkey-io/valkey> (BSD-3-Clause; releases)
  - <https://github.com/redis/redis/releases>
  - <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html>
  - <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/RegionsAndAZs.html>
  - <https://docs.cloud.google.com/memorystore/docs/valkey/locations>
- **Implication for Finly:** Standardize on Valkey for managed caches and queues in Jakarta and for local dev, and write an ADR noting that "Redis" in the spec means a Redis-protocol store. Stick to Redis-7.2-compatible commands so the code stays portable.

#### S4-17. What is the latest zod, and how does it produce OpenAPI?

`zod@latest` is 4.6.5 (2026-09-13); 4.0.0 was published on 2025-07-09. `z.toJSONSchema()` supports the targets `draft-2020-12` (default), `draft-07`, `draft-04` and `openapi-3.0`, plus an `io` option (output by default, `'input'` available) and metadata registries. zod 4.6.5 also implements the Standard JSON Schema interface (`~standard.jsonSchema`). `zod-openapi` 6.0.2 (2026-08-31; zod ^4; Node >=22.14) reads zod `.meta()`. Its README lists only 3.1.0 and 3.1.1, but the shipped types accept 3.0.0–3.0.3, 3.1.0, 3.1.1 and 3.2.0, with a default of 3.1.0. `@asteasolutions/zod-to-openapi` 9.1.0 (2026-07-19; zod ^4) has generators for 3.0.x, 3.1.x and 3.2.x.

- **Status:** verified. **Verdict:** corrected (zod-openapi version support; Standard JSON Schema added).
- **Spec:** section 4 packages/validation (zod).
- **Sources:**
  - <https://registry.npmjs.org/-/package/zod/dist-tags>
  - <https://zod.dev/json-schema>
  - <https://registry.npmjs.org/zod/4.6.5> (tarball contains the Standard JSON Schema converter)
  - <https://registry.npmjs.org/zod-openapi/6.0.2>
  - <https://github.com/samchungy/zod-openapi>
  - <https://github.com/asteasolutions/zod-to-openapi>
- **Implication for Finly:** Base `packages/validation` on zod 4 and generate OpenAPI 3.1 components from the same schemas with zod-openapi (explicit `openapiVersion: '3.1.0'`), wired into Nest's `standardSchemaConverter`. Stay on 3.1 as the spec requires; 3.2 is not needed.

#### S4-18. Which OpenAPI TypeScript client generators support 3.1?

`openapi-typescript` 7.13.0 and `openapi-fetch` 0.17.0 were both published on 2026-02-11. openapi-typescript "Supports OpenAPI 3.0 and 3.1" but declares peer `typescript ^5.x`. `orval` 8.38.0 (2026-09-26; Node >=22.18.0) accepts "any valid OpenAPI v3 or Swagger v2 specification" and generates fetch or axios clients, TanStack Query hooks, zod and MSW. Its 3.1 support shows in fixes such as v8.35.0 "close the OAS 3.1 nullable/binary gaps" and fixtures rewritten to OAS 3.1, rather than in a formal statement. `@hey-api/openapi-ts` 0.99.0 (2026-06-22; Node >=22.18.0; peer `typescript >=5.5.3`) "supports all valid OpenAPI versions" and is "in initial development. Please pin an exact version".

- **Status:** verified. **Verdict:** corrected (hey-api Node and TypeScript ranges).
- **Spec:** section 4 packages/api-client (generated from OpenAPI).
- **Sources:**
  - <https://github.com/openapi-ts/openapi-typescript/blob/main/packages/openapi-typescript/README.md>
  - <https://registry.npmjs.org/openapi-typescript> (peer typescript ^5.x)
  - <https://github.com/orval-labs/orval>
  - <https://github.com/orval-labs/orval/releases/tag/v8.35.0>
  - <https://github.com/hey-api/openapi-ts/blob/main/packages/openapi-ts/README.md>
  - <https://registry.npmjs.org/@hey-api/openapi-ts> (engines node >=22.18.0)
  - <https://registry.npmjs.org/orval>
- **Implication for Finly:** Prefer `openapi-typescript` plus `openapi-fetch` (types only, a tiny runtime shared by mobile and web) with thin TanStack Query wrappers; choose orval only if generated hooks and zod are wanted. Run codegen in CI with TypeScript 6 resolvable, and pin hey-api exactly if it is chosen.

#### S4-19. Which money library should Finly use, and how does it treat IDR?

`dinero.js` 2.0.0 is stable (released 2026-03-02 after a long alpha); the latest is 2.0.2 (2026-03-13, MIT, Node >=20). The API is functional and tree-shakeable, currencies are objects (`{code, base, exponent}`), and `scale` replaces `precision`. Floats are no longer accepted by `multiply`, `allocate` or `convert` (use scaled amounts). The 2.0.2 export list has no `divide` or `percentage`, so `allocate` is the distribution primitive. Formatting uses `toDecimal`/`toUnits` plus `Intl.NumberFormat`. bigint is supported through the `dinero.js/bigint` export (with `dinero.js/bigint/currencies`). The 2.0.2 tarball defines IDR as `{code:'IDR', base:10, exponent:2}` (bigint: `10n`/`2n`), which matches ISO 4217 list one (SIX, published 2026-09-17): IDR has `CcyMnrUnts` 2.

- **Status:** verified. **Verdict:** confirmed. The verifier inspected the 2.0.2 tarball and the SIX XML.
- **Spec:** section 5 Money, "integers (BIGINT) in ISO 4217 minor units ... vetted money library for arithmetic and allocation".
- **Sources:**
  - <https://github.com/dinerojs/dinero.js/releases/tag/v2.0.0>
  - <https://registry.npmjs.org/dinero.js> (2.0.2 exports; IDR exponent 2)
  - <https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml> (IDR `CcyMnrUnts` 2)
- **Implication for Finly:** Use dinero.js 2.x (bigint variant) behind `packages/domain` money helpers, with property tests showing that `allocate()` splits always sum exactly. Record an ADR that under the spec's ISO rule IDR is stored in sen (Rp 50.000 = 5,000,000), while the UI formats with 0 fraction digits and rejects sub-rupiah input.

#### S4-20. What are the latest Python, FastAPI and Pydantic?

Python 3.14.7 (2026-08-05) is the latest stable. 3.14 is in bugfix status with end of life in 2030-10; per the devguide it moves to security-only before EOL. Python 3.15 (rc2 on 2026-09-01) is planned for 2026-10-01, and 3.10 reaches end of life in 2026-10. Latest on PyPI: FastAPI 0.141.1 (2026-07-29; Python >=3.10; starlette>=0.46.0), Pydantic 2.13.5 (2026-08-28; pins pydantic-core==2.46.5), Starlette 1.7.0 (2026-09-23), uvicorn 0.54.0 (2026-09-25), opentelemetry-sdk 1.45.0 (2026-09-25) and sentry-sdk 2.70.0 (2026-09-22).

- **Status:** verified. **Verdict:** corrected (2030-10 is end of life, not the end of bugfix).
- **Spec:** section 4 services/ml (Python and FastAPI).
- **Sources:**
  - <https://www.python.org/api/v2/downloads/release/?is_published=true>
  - <https://devguide.python.org/versions/>
  - <https://pypi.org/pypi/fastapi/json>
  - <https://pypi.org/pypi/pydantic/json>
- **Implication for Finly:** Use a Python 3.14 base image for `services/ml` and pin FastAPI 0.141.x and Pydantic 2.13.x, since FastAPI is still 0.x and minor bumps can break. Fall back to 3.13 only if OCR/ML dependency wheels are missing for 3.14.

#### S4-21. How stable is the OpenTelemetry JS SDK for Node and React Native?

OpenTelemetry JavaScript status: traces stable, metrics stable, logs "Development". It "supports all active or maintenance LTS versions of Node.js". "Client instrumentation for the browser is experimental and mostly unspecified." The OpenTelemetry demo docs say: "The JS OTel packages are supported for node and web environments. While they work for React Native as well, they are not explicitly supported for that environment, where they might break compatibility with minor version updates or require workarounds." Versions: `@opentelemetry/api` 1.9.1, `sdk-trace-web` 2.11.0, `sdk-node` 0.222.0 (still 0.x), and `auto-instrumentations-node` 0.80.0, which includes pg, redis, ioredis, socket.io and nestjs-core instrumentations but no Fastify instrumentation. `instrumentation-nestjs-core` is 0.68.0; Python `opentelemetry-sdk` is 1.45.0.

- **Status:** verified. **Verdict:** confirmed. The verifier added the missing Fastify instrumentation.
- **Spec:** section 4 Observability, "OpenTelemetry traces from mobile through API, worker and ML".
- **Sources:**
  - <https://opentelemetry.io/docs/languages/js/>
  - <https://opentelemetry.io/docs/demo/services/react-native-app/>
  - <https://registry.npmjs.org/@opentelemetry/sdk-node>
  - <https://registry.npmjs.org/@opentelemetry/auto-instrumentations-node> (0.80.0 dependencies)
- **Implication for Finly:** Run the OpenTelemetry SDK in the API, worker and ML services, and add Fastify instrumentation separately. On mobile, only propagate W3C `traceparent` on outgoing requests (manually or through Sentry) rather than running a full React Native OTel SDK, and keep any React Native OTel exporter behind a flag.

#### S4-22. What do the Sentry SDKs for React Native, Next.js and NestJS require?

`@sentry/react-native` 8.28.0 (2026-09-24) still depends on `@sentry/core` and `@sentry/react` 10.75.2. It supports Expo SDK 50+ through the `@sentry/react-native/expo` config plugin. Source maps for release builds are uploaded automatically during native (EAS) builds; Expo Updates source maps have their own documented upload flow (the package ships `@sentry/expo-upload-sourcemaps`). `@sentry/nextjs` 11.0.0 and `@sentry/nestjs` 11.0.0 were published on 2026-09-23 and need Node >=20.19.0 (<22.0.0 or >=22.12.0). The nestjs peer covers Nest 8–12, and the nextjs peer covers next ^14–^16.

v11 replaces `sendDefaultPii` with `dataCollection`, whose defaults are more permissive: `userInfo` true, `cookies` true, `httpBodies` for all requests and responses, `databaseQueryData` true, `queues` true, and genAI inputs and outputs. The migration guide says "Don't leave dataCollection unset". `enableOpenTelemetrySetup` defaults to true for `@sentry/nextjs` and `@sentry/sveltekit` and false for most server SDKs.

- **Status:** verified. **Verdict:** corrected. Automatic source-map upload happens during native builds; Expo Updates source maps use a separate flow.
- **Spec:** section 4 Observability (Sentry; structured logs with PII redaction).
- **Sources:**
  - <https://github.com/getsentry/sentry-javascript/releases/tag/11.0.0>
  - <https://github.com/getsentry/sentry-javascript/blob/develop/MIGRATION.md>
  - <https://docs.sentry.io/platforms/react-native/manual-setup/expo/>
  - <https://registry.npmjs.org/@sentry/react-native>
  - <https://registry.npmjs.org/@sentry/nestjs>
- **Implication for Finly:** The v11 defaults conflict with Finly's no-raw-financial-data rule. Set `dataCollection` explicitly to be restrictive (no bodies, cookies, DB query data, queue payloads or user info) and add a `beforeSend` scrubber in every SDK, or pin 10.75.x until that review is done. Add a CI step that uploads source maps for EAS Update bundles, and put a test for the scrubbing in the observability ADR.

#### S4-23. Can PostHog be self-hosted, and under what licence?

PostHog self-hosting is a "hobby" one-command Docker Compose deploy on a VM of about 4 vCPU and 16 GB, plus a beta TUI installer. PostHog says "we don't offer customer support for product, infrastructure, or other questions for self-hosted instances". Its guidance treats about 300k events a month as manageable, and above about 1M events a month Cloud is cheaper. All paid-plan features are Cloud-only. PostHog Cloud offers US and EU regions. The licence is MIT Expat except the `ee/` directory, which has its own licence. Clients: `posthog-js` 1.434.17 (latest as of 2026-09-28) and `posthog-react-native` 4.78.0.

- **Status:** verified. **Verdict:** corrected (posthog-js version drift only).
- **Spec:** section 4, "Product analytics that can be self-hosted and respects privacy (for example PostHog)".
- **Sources:**
  - <https://posthog.com/docs/self-host>
  - <https://github.com/PostHog/posthog/blob/master/LICENSE>
  - <https://registry.npmjs.org/-/package/posthog-js/dist-tags>
- **Implication for Finly:** Self-hosted PostHog in Jakarta is possible only as an unsupported hobby deploy, while PostHog Cloud (US/EU) sends data out of Indonesia. Record the trade-off as an open product and legal decision with options, and enforce a typed event schema with no amounts, names or raw text either way.

#### S4-24. How do Unleash and GrowthBook compare on licence and self-hosting?

**Unleash:** starting with v8.0.0 (2026-06-09; PR #12086 merged 2026-05-26), the server repository and the `unleash-server` npm package moved from Apache-2.0 to AGPLv3 (`unleash-server` 8.2.0 declares AGPL-3.0-or-later, Node >=22). The v8.0.0 release notes say "Official open-source Docker images remain under Apache 2.0" and that SDKs keep permissive licences (`unleash-client` 6.12.1 is Apache-2.0). A reviewer comment in PR #12086 said the Docker image "will now also be AGPL-v3", which conflicts with the release notes; the release notes take precedence. AGPL obligations apply if you modify the source and make it available over a network. v8 requires PostgreSQL 15+. The latest release is v8.2.0 (2026-09-08).

**GrowthBook:** MIT Expat except three enterprise directories under the GrowthBook Enterprise License. It self-hosts as a single Docker image (`growthbook/growthbook`) that requires "a MongoDB instance (or MongoDB compatible database)". The latest release is v5.1.0 (2026-09-22), and the SDK `@growthbook/growthbook` 1.7.0 is MIT.

- **Status:** verified. **Verdict:** confirmed. The verifier added the image-licence discrepancy.
- **Spec:** section 4, "Feature flags and remote config (for example Unleash or GrowthBook)".
- **Sources:**
  - <https://github.com/Unleash/unleash/releases/tag/v8.0.0>
  - <https://github.com/Unleash/unleash/pull/12086>
  - <https://registry.npmjs.org/unleash-server> (8.2.0, AGPL-3.0-or-later)
  - <https://github.com/growthbook/growthbook/blob/main/LICENSE>
  - <https://docs.growthbook.io/self-host>
- **Implication for Finly:** Self-host Unleash from the unmodified official image on the existing PostgreSQL (15+). This avoids AGPL obligations and adds no MongoDB, and it covers parser-template rollout and kill switches. Record the licence change, the image-licence ambiguity and a "do not fork the server" rule in the ADR.

---

### Receipt extraction models (checked 2026-10-08/09)

Added for the receipt-scanning engine (ADR-076). The 2026-09-28 round had no model facts (GAP-004). Facts marked `verified` were re-read from the primary page on 2026-10-09; the others come from one research pass and were not independently re-checked.

#### ML-01. Which Gemini models are current, and how are they called?

`gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` are stable; `gemini-3.1-pro-preview` and `gemini-3-flash-preview` are previews; the 2.0 and 2.5 series have limited access. `models.generateContent` (`POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`) is documented without a deprecation notice, with `generationConfig.responseMimeType`, `responseJsonSchema`, `thinkingConfig.thinkingLevel` and `mediaResolution`; the newer guides show the Interactions API (`/v1beta/interactions`). Gemini 3.7 and 3.8 Flash take the thinking levels `low`, `medium` and `high`. Structured output supports the JSON Schema types string, number, integer, boolean, object, array and null (nullable through type arrays), with `enum`, `minimum`/`maximum`, `required` and `additionalProperties`; very large or deeply nested schemas may be rejected. Images: inline data up to 20 MB per request; object detection returns `box_2d` as `[ymin, xmin, ymax, xmax]` normalized to 0–1000. Price of 3.7 and 3.8 Flash: $0.75 input and $3.75 output per 1M tokens through 2026-12-31, then $1.50 and $7.50 from 2027-01-01.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F3 scanning.
- **Sources:**
  - <https://ai.google.dev/gemini-api/docs/models>
  - <https://ai.google.dev/api/generate-content>
  - <https://ai.google.dev/gemini-api/docs/structured-output>
  - <https://ai.google.dev/gemini-api/docs/thinking>
  - <https://ai.google.dev/gemini-api/docs/image-understanding>
  - <https://ai.google.dev/gemini-api/docs/pricing>
- **Implication for Finly:** `gemini-3.7-flash` through `generateContent` with a JSON schema is the default receipt engine (ADR-076). Map `box_2d` to image pixels. Re-check the price before 2027-01-01, when it doubles.

#### ML-02. Which Claude models are current, and how is JSON output requested?

API IDs `claude-fable-5-1` ($10/$50 per 1M tokens), `claude-opus-5-5` ($4/$20), `claude-sonnet-5-5` ($2/$10) and `claude-haiku-5-5` (from $0.10/$0.50); every current model takes image input; Claude Haiku 4.5 is now a legacy model. JSON output uses `output_config.format` with `type: "json_schema"`; every object needs `additionalProperties: false`; numeric and string constraints (`minimum`, `maximum`, `minLength`) are not supported. Opus 5.5 thinking cannot be disabled (effort `low` to `max`, default `medium`); check `stop_reason` for `refusal` and `max_tokens`.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F3 scanning.
- **Sources:**
  - <https://platform.claude.com/docs/en/about-claude/models/overview>
  - <https://platform.claude.com/docs/en/build-with-claude/structured-outputs>
- **Implication for Finly:** `claude-opus-5-5` is the highest-accuracy option behind `RECEIPT_AI_PROVIDER=anthropic`. Validate replies with zod, because the schema sent to the API cannot carry numeric limits.

#### ML-03. How do current models compare on OCR and structured extraction?

Roboflow Vision Evals, OCR (page updated 2026-10-08, "Preliminary: single run" per model, 44 models): Claude Opus 5.5 high 79.9% overall (structured JSON 94.1%, text localisation 61.1%, $0.023 and 8.96 s per sample); Opus 5.5 low 78.3% (91.5%, $0.016, 5.94 s); Gemini 3.7 Flash high 78.8% (90.6%, localisation 59.2%, $0.010, 10.18 s); Gemini 3.8 Flash high 78.7% (90.9%, $0.036, 79.76 s); GPT-6 Astra low 77.8% (91.8%, localisation 75.5%); GPT-6.1 Sol high 75.8%; Qwen 3.8 Max low 74.0%; Claude Sonnet 5.5 low 66.3%; Gemini 3.5 Flash-Lite low 65.8%; Claude Haiku 5.5 high 65.3%. The eval has no receipt-specific or Indonesian set.

- **Status:** verified (the leaderboard page; the numbers are the publisher's preliminary results). **Verdict:** confirmed.
- **Spec:** F3 scanning.
- **Sources:**
  - <https://playground.roboflow.com/evals/ocr>
- **Implication for Finly:** Gemini 3.7 Flash gives near-top accuracy at the lowest cost among the leaders; Opus 5.5 is the most accurate. Neither is measured on Indonesian receipts: run a bake-off on consented Finly receipts (and CORD, ML-06) before relying on one.

#### ML-04. Which open-weight vision model is a candidate, and where can it be called?

`Qwen/Qwen3.6-27B` is licensed Apache-2.0 and is a vision-language model ("Causal Language Model with Vision Encoder"); its model card self-reports OCRBench 89.4 and CC-OCR 81.2; thinking is disabled with `chat_template_kwargs: {"enable_thinking": false}` on OpenAI-compatible servers. DeepInfra lists it as multimodal with JSON output at $0.32 input and $3.20 output per 1M tokens.

- **Status:** verified (licence, model type, card benchmarks, DeepInfra listing and price); partially_verified for the third-party OCRBench v2 board that places it first among open models (one research pass, <https://99franklin.github.io/ocrbench_v2/>). **Verdict:** confirmed.
- **Spec:** F3 "open-source AI".
- **Sources:**
  - <https://huggingface.co/Qwen/Qwen3.6-27B>
  - <https://deepinfra.com/Qwen/Qwen3.6-27B>
- **Implication for Finly:** the open-weight option runs through `RECEIPT_AI_PROVIDER=openai-compatible` (DeepInfra, OpenRouter or a self-hosted vLLM server) with `RECEIPT_AI_EXTRA_BODY` turning thinking off. Self-hosting needs a GPU host, not Vercel.

#### ML-05. What do the providers do with API inputs?

Gemini API paid tier: prompts and responses are not used to improve products and are logged for a limited period for abuse detection; the unpaid tier is used to improve products and may be human-reviewed. Anthropic API: inputs and outputs are deleted within 30 days by default, are not used for training without express permission, and zero data retention is available by agreement. Vercel AI Gateway: does not retain prompts or outputs; per-request zero data retention on Pro and Enterprise. DeepInfra: does not store inputs or outputs or train on API data (except for the Google and Anthropic models it resells).

- **Status:** partially_verified (one research pass; re-check before launch). **Verdict:** not re-checked.
- **Spec:** F3; THREAT_MODEL data minimisation; cross-border transfers under UU 27/2022 (Compliance section).
- **Sources:**
  - <https://ai.google.dev/gemini-api/terms>
  - <https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data>
  - <https://vercel.com/docs/ai-gateway/capabilities/zdr>
  - <https://docs.deepinfra.com/account/data-privacy>
- **Implication for Finly:** receipt photos sent to an AI provider leave Indonesia. Use a paid tier only (never the free Gemini tier), list the provider in the cross-border transfer register, and tell users in the app that photos are read by an AI provider.

#### ML-06. Is there a public set of Indonesian receipts for evaluation?

CORD (Clova AI) holds Indonesian receipts split 800/100/100 under CC BY 4.0, labelled with fields such as `menu.cnt`, `menu.unitprice`, `subtotal.service_price`, `subtotal.tax_price` and `total.total_price`.

- **Status:** partially_verified (one research pass). **Verdict:** not re-checked.
- **Spec:** F3; GAP-004 accuracy target.
- **Sources:**
  - <https://github.com/clovaai/cord>
- **Implication for Finly:** use the CORD test split plus consented Finly receipts for the engine bake-off; models may have seen CORD in training, so do not rely on it alone.

## Platform capabilities and store policies

### iOS

#### ios-01-no-notification-sms-api. Can an iOS app read other apps' notifications or SMS?

No. Every relevant API covers only the app itself. `UNUserNotificationCenter` is "The central object for managing notification-related activities for your app or app extension", and `getDeliveredNotifications` "Fetches all of your app's delivered notifications that are still present in Notification Center". The only API that sees SMS content is the IdentityLookup Message Filter extension. It "works only with SMS and MMS messages from unknown senders; it doesn't work with messages from senders in a user's Contacts list or with iMessage messages from any source". The extension "can't access the network directly" and "can't write data to containers shared with the containing app". It can ask Messages to send the message information to "a server associated with your app", and the system makes that call itself, but only for the junk-classification purpose the API is built for. The one user-controlled route is the iOS 27 Shortcuts Notification trigger (see ios-02), which is an automation the user builds, not an app API.

- **Status:** verified. **Verdict:** corrected. The researcher said the filter extension "cannot store or export data"; it can defer to an associated server. The conclusion is unchanged.
- **Spec:** section 3.1; F1 channels table.
- **Sources:**
  - <https://developer.apple.com/documentation/usernotifications/unusernotificationcenter>
  - <https://developer.apple.com/documentation/usernotifications/unusernotificationcenter/getdeliverednotifications(completionhandler:)>
  - <https://developer.apple.com/documentation/identitylookup/sms-and-mms-message-filtering> (unknown senders only; no network; no shared-container writes; can defer to a server)
- **Implication for Finly:** Keep section 3.1 as written. Do not build a Message Filter extension to collect bank SMS. The server-deferral path exists only to classify junk from unknown senders (bank sender IDs are often saved or known), and using it for capture would misuse the API and risk App Review rejection.

#### ios-02-shortcuts-triggers. Which Shortcuts automation triggers can pass content to an App Intent, and which run without asking?

From Apple's Shortcuts User Guide:

- **Communication triggers.** Email filters on Sender, Subject Contains, Account and Recipient. Message filters on Sender and Message Contains.
- **Running without asking.** The iOS 15 guide lists "Arrive, Leave, Before I Commute, Email, Message, Wi-Fi, Bluetooth" as unable to run automatically. The iOS 17 guide lists Email, Message, Arrive, Leave, Wi-Fi, Bluetooth, Transaction and Sound Recognition as able to run automatically, and only "Before I Commute" as unable. The current (iOS 27) guide lists these 20 as able to run automatically: "Time of Day, Alarm, Sleep, Arrive, Leave, CarPlay, Email, Message, Transaction, Wi-Fi, Bluetooth, Apple Watch Workout, NFC, App, Airplane Mode, Do Not Disturb, Low Power Mode, Battery Level, Charger, Sound Recognition". Notification, Screenshot and Keyboard are not on that list.
- **New in iOS 27.** The event-triggers page adds Keyboard, Screenshot (Photos/Files/Clipboard) and Notification, with the options "App: Specify the app a notification will be received from" and "Add Filter: Specify the Message, Subtitle, or Title to filter for a notification event". The iOS 26 version of the page lists only Time of Day, Alarm, Sleep, Apple Watch Workout and Sound Recognition.
- **iOS 27 flow.** "Tap an existing shortcut or create a new shortcut", then "Tap Edit, then Automation". Running without confirmation is set under Privacy, then "Allow Running When Locked", and "You also may need to set individual actions to run automatically".
- **Transaction trigger.** "When I tap: Select a card to trigger an automation whenever it's tapped" (Wallet). Indonesia is not on Apple's Apple Pay country list.
- **Input passed.** Apple's guide does not document what Shortcut Input the Message, Email or Notification triggers pass. Only a secondary source (MacStories) describes a Notification variable.

- **Status:** partially_verified. **Verdict:** confirmed. The iOS 18 and iOS 26 run-automatically pages were not separately fetched. The input a trigger passes remains undocumented by Apple.
- **Spec:** section 3.1 ("verify the available triggers per iOS version"); F1 App Intent channel.
- **Sources:**
  - <https://support.apple.com/guide/shortcuts/communication-triggers-apdd711f9dff/ios>
  - <https://support.apple.com/guide/shortcuts/apd602971e63/5.0/ios/15.0> (iOS 15: Email and Message cannot run automatically)
  - <https://support.apple.com/guide/shortcuts/apd602971e63/7.0/ios/17.0> (iOS 17: Email and Message can run automatically)
  - <https://support.apple.com/guide/shortcuts/event-triggers-apd932ff833f/10.0/ios/27> (iOS 27 Notification, Screenshot and Keyboard triggers)
  - <https://support.apple.com/guide/shortcuts/event-triggers-apd932ff833f/9.0/ios/26> (iOS 26 has none of them)
  - <https://support.apple.com/guide/shortcuts/create-a-new-personal-automation-apdfbdbd7123/ios> (current run-automatically list)
  - <https://support.apple.com/guide/shortcuts/transaction-trigger-apd65c67538a/ios>
  - <https://support.apple.com/en-us/102775> (Apple Pay regions; Indonesia absent)
  - <https://www.macstories.net/stories/ios-and-ipados-27-review/13/> (secondary)
- **Implication for Finly:** Keep App Intent text capture optional and behind a flag. Plan setup guides for iOS 17+ Message and Email automations and a device-tested iOS 27+ Notification automation. Do not promise fully automatic capture from the Notification trigger until a device test on iOS 27 confirms both whether it runs without confirmation and what input it passes.

#### ios-03-app-intents-text. How is an App Intent with a text parameter declared?

`AppIntent` is available on iOS 16.0+. Parameters are declared with `@Parameter`; Apple's example is `@Parameter(title: "Album", description: "The name of the album to order.") var albumName: String`. `IntentFile` is a struct available on iOS 16.0+. `supportedModes` is available on iOS 26.0+; its modes are background plus the foreground `immediate`, `dynamic` and `deferred` options. `openAppWhenRun` is deprecated as of iOS 26.0 ("This property is deprecated. Use supportedModes instead. Setting this property to true generates an error if the app intent runs in an app extension"). `IntentAuthenticationPolicy` has three values: `alwaysAllowed`, `requiresAuthentication` and `requiresLocalDeviceAuthentication`.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 3.1; F1 "iOS Share Extension and App Intent".
- **Sources:**
  - <https://developer.apple.com/documentation/appintents/appintent>
  - <https://developer.apple.com/documentation/appintents/appintent/supportedmodes>
  - <https://developer.apple.com/documentation/appintents/appintent/openappwhenrun>
  - <https://developer.apple.com/documentation/appintents/intentauthenticationpolicy>
  - <https://developer.apple.com/documentation/appintents/intentfile>
- **Implication for Finly:** Build a native Swift "Catat transaksi" intent with a `String` parameter and an optional `IntentFile`. Use `supportedModes` on iOS 26+ and `openAppWhenRun` only as a fallback in the main app below iOS 26. Use `alwaysAllowed` only for enqueue-only capture intents. On Expo this needs a config plugin or a native target; record it in `docs/DECISIONS.md`.

#### ios-04-share-extension-memory. What is the Share Extension memory limit?

Apple publishes no number. The App Extension Programming Guide says: "Memory limits for running app extensions are significantly lower than the memory limits imposed on a foreground app. On both platforms, the system may aggressively terminate extensions". Background modes "are not available to extensions. If you include the UIBackgroundModes key in your app extension's Info.plist file, the extension will be rejected by the App Store". For App Attest: "Action, extensible SSO, and watchOS extensions are supported. All other extension types are not supported".

- **Status:** partially_verified (no numeric limit exists). **Verdict:** confirmed.
- **Spec:** F1 "extensions have tight memory limits".
- **Sources:**
  - <https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/ExtensionCreation.html>
  - <https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity> (extension support for App Attest)
- **Implication for Finly:** Build the Share Extension in native Swift with no JavaScript runtime. It should only downscale the image and hand off through the App Group. Set any memory budget by measuring on the oldest supported device.

#### ios-05-guideline-4-8. When does App Review Guideline 4.8 require Sign in with Apple or an equivalent?

The guidelines page shows "Last Updated: June 8, 2026". Guideline 4.8 says apps that use a third-party or social login service (Google Sign-In is named) "must also offer as an equivalent option another login service" that limits data collection to name and email, lets users keep their email private, and does not collect interactions for advertising without consent. Exemptions include an app that "exclusively uses your company's own account setup and sign-in systems", alternative marketplaces, education, enterprise or business accounts, a government or industry-backed e-ID, and clients for a specific third-party service. Guideline 5.1.1(v): "If your app supports account creation, you must also offer account deletion within the app". Guideline 5.1.1(ix): apps in highly regulated fields "such as banking and financial services" "should be submitted by a legal entity that provides the services, and not by an individual developer". Apple's account-deletion page: "Apps that support Sign in with Apple should use the Sign in with Apple REST API to revoke user tokens".

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F9 sign-in methods.
- **Sources:**
  - <https://developer.apple.com/app-store/review/guidelines/>
  - <https://developer.apple.com/support/offering-account-deletion-in-your-app/>
- **Implication for Finly:** Offering Google sign-in requires an equivalent option such as Sign in with Apple. Plan in-app account deletion that revokes Sign in with Apple tokens, and publish under a company developer account.

#### ios-06-siwa-private-relay. How must Finly register outbound email for Apple's private relay?

"All registered domains must create Sender Policy Framework (SPF) DNS TXT records". The envelope-sender (Return-Path) domain must be registered and must match exactly to pass SPF. If the email provider puts its own domain in the envelope sender, you must sign with DKIM, and `d=` must match the registered From: domain. Mail from unregistered sources "will result in a bounce message". Limits: 32 email sources for individual accounts and 100 for organization accounts. Server-to-server notifications are signed JWS payloads, the receiving server must support TLS 1.2 or later, and the event types are `email-disabled`, `email-enabled`, `consent-revoked` and `account-deleted`.

- **Status:** verified. **Verdict:** confirmed. The verifier added the 32/100 source limits.
- **Spec:** F9 "handle Apple's private relay addresses".
- **Sources:**
  - <https://developer.apple.com/help/account/capabilities/configure-private-email-relay-service/>
  - <https://developer.apple.com/documentation/signinwithapple/processing-changes-for-sign-in-with-apple-accounts>
- **Implication for Finly:** Register every sending domain with aligned SPF and DKIM, and stay under the 100-source organization limit. Add a JWS-verified notification endpoint, and key the Apple identity on `sub`, never on the relay email.

#### ios-07-visionkit-doc-camera. What is the status of the VisionKit document camera?

`VNDocumentCameraViewController` is available on iOS 13.0+ and is not deprecated. `RecognizeDocumentsRequest` is available on iOS 26.0+, and Apple mentions "structured texts like receipts" as a use. `DataScannerViewController` is available on iOS 16.0+ and is not deprecated.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F3 bill scanning.
- **Sources:**
  - <https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller>
  - <https://developer.apple.com/documentation/vision/recognizedocumentsrequest>
  - <https://developer.apple.com/documentation/visionkit/datascannerviewcontroller>
- **Implication for Finly:** Use `VNDocumentCameraViewController` through a small native module. `RecognizeDocumentsRequest` can be an optional pre-pass on iOS 26+. The ML service stays the authoritative parser until Indonesian OCR support in Vision is confirmed.

#### ios-08-app-attest. What does App Attest (DeviceCheck) provide?

`DCAppAttestService` is available on iOS 14.0+. When the device does not support the service, the server "can no longer require assertions". Generate one key per user account per device. Keys "remain valid through regular app updates, but don't survive app reinstallation, device migration, or restoration of a device from a backup". Sandbox and production track keys separately, and the app "always operates in production mode after distribution, whether through TestFlight, the App Store, or the Apple Developer Enterprise Program". Rollout guidance: "no more than 10 million users per day per app", and `attestKey` calls "fewer than 100 request per second across all installations". Only Action, extensible SSO and watchOS extensions are supported.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F9 OTP abuse protection ("App Attest signals on sign-up").
- **Sources:**
  - <https://developer.apple.com/documentation/devicecheck/dcappattestservice>
  - <https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity>
  - <https://developer.apple.com/documentation/devicecheck/preparing-to-use-the-app-attest-service>
- **Implication for Finly:** Use App Attest only in the main app, as a soft risk signal and never a hard gate. Put `attestKey` calls behind server-side backoff.

#### ios-09-web-push. Does iOS Safari support Web Push for Home Screen web apps?

Yes, on iOS and iPadOS 16.4 and later, for Home Screen web apps. A Home Screen web app has a manifest with `display` set to `standalone` or `fullscreen`. The permission request must come from a user gesture. "Safari doesn't support invisible push notifications... If you don't, Safari revokes the push notification permission for your site." Servers must allow `https://*.push.apple.com`, and no Apple Developer Program membership is needed. The Badging API is available on 16.4. Declarative Web Push can be tested on iOS/iPadOS 18.4.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 3.4 (installable PWA).
- **Sources:**
  - <https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/>
  - <https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers>
  - <https://webkit.org/blog/16535/meet-declarative-web-push/>
- **Implication for Finly:** Use a standalone manifest and a gesture-driven push opt-in after the user adds the app to the Home Screen. Make every push visible and free of amounts, and allow `*.push.apple.com` in egress rules.

### Android

#### android-10-nls-lowram-rebind. How does NotificationListenerService behave on low-RAM devices, and how do rebind and unbind work?

"Notification listeners cannot get notification access or be bound by the system on low-RAM devices running Android Q (and below). The system also ignores notification listeners running in a work profile." `isLowRamDevice` (API 19): "currently it generally means something with 1GB or less of RAM". `requestRebind(ComponentName)` (API 24): "This method will fail for listeners that have not been granted the permission by the user", and it "is the only one that is safe to call before onListenerConnected() or after onListenerDisconnected()". `requestUnbind()` (API 24): "The service will likely be killed by the system after this call." A static `requestUnbind(ComponentName)` was added in API 34. `META_DATA_DEFAULT_AUTOBIND` was added in API 34 ("can be bound on demand using requestRebind"). `META_DATA_DEFAULT_FILTER_TYPES` was added in API 31 (ongoing, conversations, alerting, silent). `isNotificationListenerAccessGranted` was added in API 27, and `ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS` in API 30.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 3.2 bullets 3-4; F1 acceptance "Revoked Notification Access or a dead listener".
- **Sources:**
  - <https://developer.android.com/reference/android/service/notification/NotificationListenerService>
  - <https://developer.android.com/reference/android/app/ActivityManager#isLowRamDevice()>
  - <https://developer.android.com/reference/android/app/NotificationManager#isNotificationListenerAccessGranted(android.content.ComponentName)>
  - <https://developer.android.com/reference/android/provider/Settings#ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS>
- **Implication for Finly:** The spec is confirmed. Gate the listener on low-RAM devices at API 29 and below, add a health check that calls `requestRebind`, and document that listeners in a work profile will not capture.

#### android-11-sensitive-notifications. How does Android 15+ protect sensitive notifications, and what changed in Android 17?

Android 15, all apps: "Android will stop untrusted apps that implement a NotificationListenerService from reading unredacted content from notifications where an OTP has been detected. Trusted apps such as companion device manager associations are exempt from these restrictions." `android.permission.RECEIVE_SENSITIVE_NOTIFICATIONS` is shown as "Added in version 36.1" with "Protection level: signature|preinstalled|knownSigner|role". It also allows SMS-permission apps to receive OTP SMS.

Android 17 was released on June 16, 2026. WebOTP messages are withheld for three hours from SMS-reading apps that are not the intended recipient, for all apps. Apps targeting API 37+ also have standard OTP SMS withheld for three hours; during the delay, `SMS_RECEIVED_ACTION` is withheld and SMS provider queries are filtered. Android 17 also "introduces app memory limits based on the device's total RAM" (exit description "MemoryLimiter:AnonSwap"). This is separate from new per-app Keystore key limits.

- **Status:** verified. **Verdict:** confirmed. Android 16 lock-screen redaction still rests only on press reports.
- **Spec:** section 3.2, "Newer Android versions can hide sensitive content such as OTPs".
- **Sources:**
  - <https://developer.android.com/about/versions/15/behavior-changes-all>
  - <https://developer.android.com/reference/android/Manifest.permission#RECEIVE_SENSITIVE_NOTIFICATIONS>
  - <https://developer.android.com/about/versions/17/behavior-changes-all>
  - <https://developer.android.com/about/versions/17/behavior-changes-17>
  - <https://android-developers.googleblog.com/2026/06/Android-17.html>
  - <https://www.androidauthority.com/android-16-sensitive-notifications-lock-screen-3501564/> (secondary)
- **Implication for Finly:** Treat redacted notification text as a partial candidate for the Review Inbox, never auto-confirm it, and include redacted samples in the conformance corpus. Keep the listener process lean because of the Android 17 memory limits.

#### android-12-play-prominent-disclosure. What does Google Play's "Prominent Disclosure and Consent" require?

The disclosure "Must be within the app itself, not only in the app description or on a website". It "Must be displayed in the normal usage of the app and not require the user to navigate into a menu or settings", and it "Cannot only be placed in a privacy policy or terms of service". Consent and runtime permission requests "must be immediately preceded by an in-app disclosure". Consent "Must require affirmative user action". The app "Must not interpret navigation away from the disclosure (including tapping away or pressing the back or home button) as consent" and must not use auto-dismissing or expiring messages. Recommended format: "[This app] collects/transmits/syncs/stores [type of data] to enable ["feature"], [in what scenario]." Financial and payment information is personal and sensitive user data. Account deletion must be possible "from within your app and outside of your app (for example, by visiting your website)", and deactivation does not count as deletion.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 3.2 bullet 1; F9 step 6.
- **Sources:** <https://support.google.com/googleplay/android-developer/answer/10144311?hl=en>
- **Implication for Finly:** The notification-capture disclosure screen needs an explicit "Setuju" button, must come immediately before Notification Access, and must store a consent version and timestamp. Also plan a web account-deletion page.

#### android-13-play-sms-policy. Is reading transaction SMS for money management a permitted Play exception?

The exceptions table includes "SMS-based money management - For example, apps that track and manage budget" with READ_SMS, RECEIVE_MMS, RECEIVE_SMS and RECEIVE_WAP_PUSH. It is a temporary exception, granted only when the permission enables core functionality "and there's currently no alternative method to provide the core functionality", and it is "Subject to Google Play review and approval". The policy also says "personal loans or budgeting apps may not exfiltrate or share non-financial or personal SMS history". The policy center page (16558241) says "Apps lacking default SMS, Phone, or Assistant handler capability may not declare use of the above permissions in the manifest. This includes placeholder text in the manifest."

The declaration form has core-functionality checkboxes, review instructions, a video (YouTube preferred), account access and a confirmation. "Your request may require up to several weeks to process." An undeclared bundle on Open, Closed or Internal test tracks means "You cannot publish any changes to your app, including changes to your Store Presence". Related platform facts: READ_SMS and RECEIVE_SMS are hard-restricted permissions that "cannot be held by an app until the installer on record allowlists the permission", and the Android 16 CDD also applies Restricted Settings to SMS runtime permissions for sideloaded apps.

- **Status:** verified. **Verdict:** confirmed. The "placeholder text" sentence is on 16558241, not 10208820. The verifier added the hard-restricted permission fact.
- **Spec:** section 3.2 bullet 6; F1 channels table (SMS row).
- **Sources:**
  - <https://support.google.com/googleplay/android-developer/answer/10208820?hl=en>
  - <https://support.google.com/googleplay/android-developer/answer/9214102?hl=en>
  - <https://support.google.com/googleplay/android-developer/answer/16558241?hl=en> (placeholder-text sentence)
  - <https://developer.android.com/reference/android/Manifest.permission#READ_SMS> (hard restricted)
- **Implication for Finly:** Keep SMS permissions out of every manifest and every Play track of the main package. An SMS flavor needs its own applicationId and Play approval, and it cannot simply be sideloaded to avoid Play, because hard-restricted SMS permissions need installer allowlisting and Restricted Settings confirmation.

#### android-14-play-accessibility. Why is AccessibilityService disallowed for reading bank apps?

`isAccessibilityTool` is only for apps that support people with disabilities. Play says: "Other examples of apps that are not accessibility tools are: antivirus software, automation tools, assistants, monitoring apps, cleaners, password managers, and launchers." Apps that do not qualify need a Play Console accessibility declaration plus prominent disclosure and consent. The API "cannot be used to... Work around Android built-in platform security controls, privacy controls and notifications". "Apps must use more narrowly scoped APIs and permissions in lieu of the Accessibility API when possible." Apps that autonomously "initiate, plan, and execute actions or decisions" are prohibited. The Android 17 features page describes Advanced Protection Mode, but the detail that it revokes accessibility access is only in press reports.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 3.2 bullet 6; AGENTS.md "Never use ... AccessibilityService".
- **Sources:**
  - <https://support.google.com/googleplay/android-developer/answer/16558241?hl=en>
  - <https://support.google.com/googleplay/android-developer/answer/10964491?hl=en>
  - <https://developer.android.com/about/versions/17/features> (Advanced Protection Mode; accessibility restriction not stated)
  - <https://thehackernews.com/2026/03/android-17-blocks-non-accessibility.html> (secondary)
- **Implication for Finly:** The ban stands. Add a CI check that fails on `BIND_ACCESSIBILITY_SERVICE` in the merged manifest.

#### android-15-play-integrity. What does the Play Integrity API offer?

Standard requests take "a few hundred milliseconds" and need a warm-up. Classic requests take "a few seconds". The default quota is "up to 10,000 total requests per day across all installs", and more can be requested. Verdict tiers are `MEETS_STRONG_INTEGRITY` (Android 13+, hardware-backed, recent security patch), `MEETS_DEVICE_INTEGRITY` and `MEETS_BASIC_INTEGRITY`. Optional signals are `recentDeviceActivity` and `appAccessRiskVerdict`. Google says the API should not be your "sole anti-abuse mechanism". The setup page gives `com.google.android.play:integrity:1.6.0`, and Google Maven lists 1.6.0 as the latest and release version (last updated November 20, 2025).

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F9 OTP rules ("use Play Integrity ... signals on sign-up").
- **Sources:**
  - <https://developer.android.com/google/play/integrity/overview>
  - <https://developer.android.com/google/play/integrity/setup>
  - <https://dl.google.com/android/maven2/com/google/android/play/integrity/maven-metadata.xml>
- **Implication for Finly:** Pin integrity 1.6.0. Use standard requests bound to OTP send and sign-up, in log-only mode first, and request a quota increase before launch.

#### android-16-install-referrer. What does the Play Install Referrer API provide?

`com.android.installreferrer:installreferrer:2.2` is the latest and release version on Google Maven (last published December 16, 2020). It returns `installReferrer`, `referrerClickTimestampSeconds`, `installBeginTimestampSeconds` and `googlePlayInstantParam`. "The install referrer information will be available for 90 days and won't change unless the application is reinstalled."

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F7 and F2 invites (deferred deep link).
- **Sources:**
  - <https://developer.android.com/google/play/installreferrer/library>
  - <https://dl.google.com/android/maven2/com/android/installreferrer/installreferrer/maven-metadata.xml>
- **Implication for Finly:** Use Install Referrer 2.2 with an opaque, short-lived invite token. Never put personal data in the referrer.

#### android-17-mlkit-doc-scanner. What does the ML Kit Document Scanner need?

The dependency is `com.google.android.gms:play-services-mlkit-document-scanner:16.0.0`. Maven lists 16.0.0-beta1 and 16.0.0, with 16.0.0 as the release (updated September 29, 2025). "The models, scanning logic and UI flow are dynamically downloaded by Google Play services." It adds about 300 KB and needs API 21+. The minimum device RAM is "1.7GB. If lower, it returns an MlKitException with error code UNSUPPORTED". "No camera permission is required", and the whole flow runs on the device. The overview links only to Android. The docs were last updated on 2026-09-24.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F3 bill scanning; F1 share and OCR.
- **Sources:**
  - <https://developers.google.com/ml-kit/vision/doc-scanner>
  - <https://developers.google.com/ml-kit/vision/doc-scanner/android>
  - <https://dl.google.com/android/maven2/com/google/android/gms/play-services-mlkit-document-scanner/maven-metadata.xml>
- **Implication for Finly:** Use scanner 16.0.0 on Android behind a shared scan interface, with a plain camera or gallery fallback for `UNSUPPORTED` devices and devices without Play services.

#### android-18-biometric-flag-secure. How do BIOMETRIC_STRONG and FLAG_SECURE behave?

`BIOMETRIC_STRONG` (API 30) "meets or exceeds the requirements for Class 3" and "corresponds to KeyProperties.AUTH_BIOMETRIC_STRONG". `BIOMETRIC_WEAK` is a superset. `DEVICE_CREDENTIAL` and `BIOMETRIC_STRONG | DEVICE_CREDENTIAL` are not supported on Android 10 and lower, where `KeyguardManager.isDeviceSecure()` is used instead. `setNegativeButtonText` cannot be combined with `DEVICE_CREDENTIAL`. `IDENTITY_CHECK` (API 36) requires Class 3 authentication outside trusted places. `androidx.biometric`: the latest stable is 1.1.0 and the latest overall is 1.4.0-alpha07. `expo-local-authentication` npm `latest` is 57.0.3; `biometricsSecurityLevel` is Android-only, defaults to `'weak'`, and `'strong'` allows only Class 3.

`FLAG_SECURE`: "treat the content of the window as secure, preventing it from appearing in screenshots or from being viewed on non-secure displays". `setRecentsScreenshotEnabled` (API 33) affects only the Recents thumbnail. `registerScreenCaptureCallback` is API 34. In `expo-screen-capture` (57.0.3), `enableAppSwitcherProtectionAsync` is iOS-only, and on Android `preventScreenCaptureAsync` uses `FLAG_SECURE`.

- **Status:** verified. **Verdict:** confirmed. Maven shows no stable androidx.biometric release after 1.1.0 (the 1.2.0 line stopped at alpha05).
- **Spec:** F9 "App lock and sensitive actions".
- **Sources:**
  - <https://developer.android.com/reference/android/hardware/biometrics/BiometricManager.Authenticators>
  - <https://developer.android.com/identity/sign-in/biometric-auth>
  - <https://developer.android.com/reference/android/view/WindowManager.LayoutParams#FLAG_SECURE>
  - <https://developer.android.com/reference/android/app/Activity#setRecentsScreenshotEnabled(boolean)>
  - <https://dl.google.com/android/maven2/androidx/biometric/biometric/maven-metadata.xml>
  - <https://registry.npmjs.org/expo-local-authentication> (latest 57.0.3, 2026-09-11)
  - <https://docs.expo.dev/versions/latest/sdk/local-authentication/>
  - <https://docs.expo.dev/versions/latest/sdk/screen-capture/>
- **Implication for Finly:** Pass `biometricsSecurityLevel: 'strong'` and fall back to the Finly PIN. Use a native Keystore key with `AUTH_BIOMETRIC_STRONG` for crypto-bound unlock. Apply `FLAG_SECURE` only to the account-number and PIN screens.

#### android-19-oem-background-killing. What guidance exists on OEM background killing?

dontkillmyapp.com is a community site, not a primary source. Its Xiaomi page covers MIUI up to 14, including the MIUI 14 "Background autostart" path, and has no HyperOS section. The OPPO and Samsung pages both say "No known solution on the dev end". Samsung's page has an "UPDATE 07/2024" quoting Samsung that "Since One UI 6.0, foreground services of apps targeting Android 14 will be guaranteed to work as intended"; that promise covers foreground services, not NotificationListenerService binding. Official Android guidance: "Most apps can invoke an intent that contains the ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS", and "Google Play policies prohibit apps from requesting direct exemption from Power Management features... unless the core function of the app is adversely affected."

- **Status:** partially_verified. **Verdict:** confirmed. The verifier spot-checked the Xiaomi, OPPO and Samsung pages and added the Samsung caveat.
- **Spec:** section 3.2 bullet 3; F1 "per-OEM troubleshooting guides".
- **Sources:**
  - <https://dontkillmyapp.com/xiaomi> (secondary)
  - <https://dontkillmyapp.com/oppo> (secondary)
  - <https://dontkillmyapp.com/realme> (secondary)
  - <https://dontkillmyapp.com/vivo> (secondary)
  - <https://dontkillmyapp.com/samsung> (secondary)
  - <https://developer.android.com/training/monitoring-device-state/doze-standby>
- **Implication for Finly:** Serve per-brand guides as remotely updatable data and verify them on devices. Rely on a "last captured" health indicator, and link to the battery optimization settings list rather than requesting a direct exemption.

#### android-20-firebase-dynamic-links. What replaces Firebase Dynamic Links for deferred deep links?

"On August 25th, 2025, Firebase Dynamic Links will shut down." Clicked links return HTTP 404, and the Short Links and Link Stats APIs return 400/403. `.page.link` domains "will no longer be available". Google's alternatives are App Links and Universal Links for deep links after install and, for full parity, "Adjust, Airbridge, AppsFlyer, Bitly, Branch, Kochava, Singular", which "have not been vetted by Google". Apple says: "You may not derive data from a device for the purpose of uniquely identifying it", and apps that "reference SDKs (including... Attribution services...) that are, may be rejected".

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F2 and F7 invites; F4 guest links.
- **Sources:**
  - <https://firebase.google.com/support/dynamic-links-faq>
  - <https://developer.apple.com/app-store/user-privacy-and-data-use/>
  - <https://developer.android.com/google/play/installreferrer/library>
- **Implication for Finly:** Use Universal Links and App Links from Finly's own domain with a web fallback. Use Install Referrer on Android and a copy-paste invite code on iOS, and avoid fingerprinting attribution SDKs.

#### android-21-developer-verification-indonesia. When does Android developer verification apply in Indonesia?

Android developer verification begins on September 30, 2026 in Brazil, Indonesia, Singapore and Thailand. It applies to installs from participating stores (Google Play, HONOR App Market, OPPO App Market, Galaxy Store, Palm Store, V-Appstore, GetApps) on certified devices running Android 7+, and expands globally in 2027. Google Play automatically registers 99% of apps. Apps distributed only outside Play register through the Android Developer Console. The Android 16 CDD (9.8/H-0-1) requires devices to implement Restricted Settings for apps installed from a downloaded or local file, covering the notification listener (`OPSTR_ACCESS_NOTIFICATIONS`), Accessibility, the SMS role and SMS runtime permissions.

- **Status:** verified. **Verdict:** corrected. The researcher's help-page source did not mention notification access; the verifier replaced it with the Android 16 CDD, which lists the notification listener and SMS permissions explicitly.
- **Spec:** section 3.2 bullet 6 (separate SMS flavor); section 4 distribution.
- **Sources:**
  - <https://developer.android.com/developer-verification>
  - <https://source.android.com/docs/compatibility/16/android-16-cdd> (Restricted Settings 9.8/H-0-1)
  - <https://support.google.com/android/answer/12623953?hl=en> (consumer help page; does not name notification access)
- **Implication for Finly:** Register every Finly package and signing key before distribution in Indonesia, including OEM stores and any SMS flavor. Sideloaded builds hit Restricted Settings when the user grants Notification Access, so sideloading is not a workable path for capture. Add both points to the release checklist.

#### android-22-play-contacts-policy. How does the new Play Contacts policy affect contact discovery?

This is a Play policy preview ("Permissions and APIs that Access Sensitive Information") from the April 2026 update, effective January 27, 2027. "Apps that target Android 17 or later (API level 37+) may only request the READ_CONTACTS permission" when the Contact Picker is not sufficient, and such apps "must submit a Play Console declaration". The Android 17 Contact Picker grants "read access to only the selected data". Apple 5.1.1: "Where possible, use the out-of-process picker". Apple 5.1.2(v): "do not include a Select All option or default the selection of all contacts".

- **Status:** verified. **Verdict:** confirmed. The Play page is labelled a "Preview" of a policy not yet in effect.
- **Spec:** F9 step 8, "Optional contact discovery".
- **Sources:**
  - <https://support.google.com/googleplay/android-developer/answer/16909972?hl=en>
  - <https://developer.android.com/about/versions/17/features>
  - <https://developer.apple.com/app-store/review/guidelines/>
- **Implication for Finly:** Make contact discovery picker-first with per-contact invites. Treat full address-book matching as an open decision that carries a Play declaration cost.

#### android-23-play-target-api-and-financial-declaration. What are the Play target API rule and the Financial features declaration?

Since August 31, 2026, new apps and app updates "must target Android 16 (API level 36) or higher", and an extension to November 1, 2026 can be requested. Financial features declaration: "All developers that have an app published on Google Play must complete the Financial features declaration, including apps on closed testing, open testing, or production tracks". It includes the option "My app doesn't provide any financial features". Personal-loan apps must "upload proof of a valid license". Expo SDK 57 lists compileSdkVersion 36, targetSdkVersion 36, Android 7+ and iOS 16.4+.

- **Status:** verified. **Verdict:** corrected. The page names closed testing, open testing and production (internal testing is not listed) and exempts system and private apps.
- **Spec:** section 4 stack (Expo/React Native mobile).
- **Sources:**
  - <https://support.google.com/googleplay/android-developer/answer/11926878?hl=en>
  - <https://support.google.com/googleplay/android-developer/answer/13849271?hl=en>
  - <https://docs.expo.dev/versions/latest/> (SDK 57 targetSdk 36)
- **Implication for Finly:** Expo SDK 57 meets the API 36 requirement, so pin it in the stack ADR. Add the Financial features declaration and the Data safety form to the release checklist. Offer no lending features.

#### android-24-sms-hard-restricted. Can a sideloaded or OEM-store SMS flavor simply request READ_SMS and RECEIVE_SMS?

No. The Android reference says READ_SMS and RECEIVE_SMS are "hard restricted permission[s] which cannot be held by an app until the installer on record allowlists the permission" (`PackageInstaller.SessionParams.setWhitelistedRestrictedPermissions`). The Android 16 CDD also applies Restricted Settings to SMS runtime permissions for apps installed from downloaded or local files. On Android 17, standard OTP SMS are withheld for three hours from apps targeting API 37+.

- **Status:** verified. **Verdict:** confirmed. How each OEM store's installer handles the allowlist is not documented.
- **Spec:** section 3.2 bullet 6 (SMS build flavor).
- **Sources:**
  - <https://developer.android.com/reference/android/Manifest.permission#READ_SMS>
  - <https://source.android.com/docs/compatibility/16/android-16-cdd>
- **Implication for Finly:** An SMS flavor only works through an installer that allowlists hard-restricted permissions, such as Play after declaration approval. Record in the SMS open decision that sideloading or OEM-store distribution may leave the flavor unable to read SMS at all.

### Store account and review rules

#### STORE-01. What does Google Play require of finance apps in Indonesia?

Financial features declaration: every app on Play, including testing tracks, must complete it. Apps without financial features declare "My app doesn't provide any financial features". The groups are Banking and loans, Payments and transfers, Purchase agreements, Trading and funds, and Support services (Credit monitoring and reporting, Financial advice, Insurance, Other).

Financial Services policy: for Indonesia, IT-based money-lending apps must submit a valid OJK licence (the policy still cites 77/POJK.01/2016). Personal-loan apps may not use READ_EXTERNAL_STORAGE, READ_MEDIA_IMAGES, READ_CONTACTS, ACCESS_FINE_LOCATION, READ_PHONE_NUMBERS, READ_MEDIA_VIDEO, QUERY_ALL_PACKAGES or WRITE_EXTERNAL_STORAGE. Apps offering financial products must follow local regulations.

Account type: an organization account is required for financial products and services (banking, loans, stock trading, investment funds, crypto wallets and exchanges). Organization accounts must have a D-U-N-S number.

- **Status:** verified. **Verdict:** corrected. The researcher's list of prohibited personal-loan permissions was incomplete; the policy also bars READ_PHONE_NUMBERS, QUERY_ALL_PACKAGES, READ_MEDIA_VIDEO and WRITE_EXTERNAL_STORAGE.
- **Spec:** section 3.2 (Play policies); F1 Android; F9.
- **Sources:**
  - <https://support.google.com/googleplay/android-developer/answer/13849271>
  - <https://support.google.com/googleplay/android-developer/answer/9876821>
  - <https://support.google.com/googleplay/android-developer/answer/13634885>
- **Implication for Finly:** Publish from a PT organization account with a D-U-N-S number, and record the declaration choice in an ADR. Even as a non-loan app, avoid QUERY_ALL_PACKAGES (use `<queries>` for the bank-app allowlist), READ_CONTACTS and READ_PHONE_NUMBERS.

#### STORE-02. Which App Store rules matter for a finance app?

- 4.8: apps using third-party or social login for the primary account must also offer an equivalent login service that limits data to name and email, allows a private email, and does not collect interactions for ads without consent. It is not required if the app uses only the company's own account system, among other exemptions.
- 5.1.1(ix): apps in highly regulated fields, including banking and financial services, or that require sensitive data, should be submitted by a legal entity.
- 3.2.1(viii): financial trading, investing or money-management apps should be submitted by the financial institution and licensed.
- 3.2.2(ix): loan apps must disclose APR, stay at or below 36% APR, and not require repayment in 60 days or less.
- 5.1.1(v): apps that support account creation must offer in-app account deletion.

- **Status:** verified. **Verdict:** confirmed. Guideline 4.8 does not name Sign in with Apple; it describes the required features.
- **Spec:** F9 ("App Store guideline 4.8"); account deletion.
- **Sources:** <https://developer.apple.com/app-store/review/guidelines/>
- **Implication for Finly:** If Google Sign-In is offered, keep Sign in with Apple or an equivalent that meets 4.8. If sign-in is only phone OTP through Finly's own account system, 4.8 does not require it. Submit from a PT organization account, include in-app deletion, and state in review notes that Finly holds and moves no money.

---

## Payments and Indonesian identifiers

### Flip

#### flip-android-package. What is Flip's Android package name?

The package is `id.flip`. The Google Play listing is titled "Flip: Transfer & Cashback" and is offered by PT Fliptech Lentera Inspirasi Pertiwi. It was last updated on Sep 22, 2026 and has 10M+ downloads. Flip's own `https://flip.id/.well-known/assetlinks.json` names `package_name "id.flip"` with relation `delegate_permission/common.handle_all_urls`.

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F5 Known facts; F1.1 source registry.
- **Sources:**
  - <https://play.google.com/store/apps/details?id=id.flip&hl=en_US&gl=ID> (re-fetched 2026-09-28)
  - <https://flip.id/.well-known/assetlinks.json>
- **Implication for Finly:** Keep `id.flip` in the source registry allowlist and in the Android `<queries>` block that "Buka Flip" needs.

#### flip-ios-appstore-id. What is Flip's iOS App Store id?

The App Store id is 1439301290. The canonical URL is now `https://apps.apple.com/id/app/flip-transfer-cashback/id1439301290`, and the old `/flip-transfer-payment/` slug redirects to it. The title is "Flip: Transfer & Cashback", the seller is FLIPTECH LENTERA INSPIRASI PERTIWI, PT, and the bundleId is `id.flip.release`. The current version is 4.28.0, released 2026-09-22. Flip's apple-app-site-association lists the appIDs `GQBP75RBFK.id.flip.release`, `GQBP75RBFK.id.flip.beta` and `GQBP75RBFK.id.flip.alpha`.

- **Status:** verified. **Verdict:** confirmed. Only the listing slug changed.
- **Spec:** F5 Level 1.
- **Sources:**
  - <https://itunes.apple.com/lookup?id=1439301290&country=id> (Apple lookup API)
  - <https://apps.apple.com/id/app/flip-transfer-cashback/id1439301290>
  - <https://flip.id/.well-known/apple-app-site-association>
- **Implication for Finly:** Use the slug-free `https://apps.apple.com/app/id1439301290` as the iOS fallback for "Buka Flip". The URL scheme is unknown, so `canOpenURL` cannot detect whether Flip is installed.

#### flip-minta-uang-feature. What is Flip's "Request Money" feature, and is it documented?

The feature is called "Minta Uang". Antara reported it on Friday 14 October 2022, and Kontan says it was available from October 2022. According to news coverage, a KYC-verified Flip user adds and verifies a bank account and gets a shareable link. The news sources describe the payers as other Flip users. The linked account's name is fixed and tied to the account number, and there is a "Riwayat Transaksi Minta Uang" history.

Search engines still index six Flip help articles (IDs 7718, 10512339075353, 10956370874137, 10746526365849, 10511744898457, 10997891968409). On 2026-09-28 Flip's help-center API returned "Data Data Article Not Found" for all six, and `help.flip.id` serves only a generic client-rendered shell. Guest searches of the live help center for "minta uang", "minta" and "link minta" return no Minta Uang article. docs.flip.id (139 non-tag sitemap pages scanned) does not mention it.

- **Status:** partially_verified (the description rests on secondary sources). **Verdict:** confirmed. Antara states the KYC requirement for the requester; the Flip-user payer detail comes from tek.id and other coverage.
- **Spec:** F5 Known facts and Level 1; F6; section 5 PaymentMethod kind `flip_request_link`.
- **Sources:**
  - <https://customer.flip.id/help-center/knowledge/article-guest/10512339075353> (not found, likewise the other five IDs)
  - <https://customer.flip.id/help-center/knowledge/article-search-guest?title=minta%20uang> (no Minta Uang article)
  - <https://help.flip.id/article/7718-cara-penggunaan-fitur-minta-uang-di-aplikasi-flip> (generic shell, no content)
  - <https://www.antaranews.com/berita/3178977/flip-perkenalkan-fitur-baru-transfer-uang> (secondary)
  - <https://keuangan.kontan.co.id/news/flip-luncurkan-fitur-minta-uang-mulai-oktober-ini-fungsinya> (secondary)
  - <https://www.tek.id/tek/cara-gunakan-fitur-minta-uang-di-aplikasi-flip-b2fsb9oUT> (secondary)
- **Implication for Finly:** Spec F5 says Flip "offers 'Request Money' links", but Flip no longer serves any official help content for the feature, so it may have been retired. Keep the `flip_request_link` method kind and its "Buka Flip opens that link" path behind a default-off flag, and ask Flip whether the feature still exists. The link only helps payers who are Flip users.

#### flip-minta-uang-domain. Which domain and format do Minta Uang links use?

Not confirmed. No primary source gives an example Minta Uang URL or domain. The help articles are gone, `help.flip.id` has no content, and the Wayback availability API was rate-limited (HTTP 429). Flip's apple-app-site-association for `GQBP75RBFK.id.flip.release` lists universal-link paths including `/receive-money`, `/me/*`, `/split-payment`, `/balance-to-balance-transfer`, `/magic-link` and `/$*/*`, but nothing ties any of them to Minta Uang. The `/$*/*` pattern matches the documented Accept Payment `link_url` format, for example `flip.id/pwf-sandbox/$testflip/#test-1542` and `flip.id/$<company_code>/#<product_code>`.

- **Status:** unverified. **Verdict:** confirmed (no primary source documents the format).
- **Spec:** F6 Flip Request Money link validation.
- **Sources:**
  - <https://flip.id/.well-known/apple-app-site-association> (path list only; not documentation)
  - <https://docs.flip.id/docs/accept-payment/v2-integration/> (Accept Payment `link_url` examples)
- **Implication for Finly:** Do not ship the "validated against Flip's verified domains" check with a guessed domain or path. Leave the domain allowlist empty in remote config until Flip confirms it, and reject `flip_request_link` input until then.

#### flip-deeplink. Is there a documented deep link that opens Flip or pre-fills a transfer?

No. All 139 non-tag pages in the current docs.flip.id sitemap were downloaded. None mentions a deep link, deeplink, URL scheme, `flip://`, `intent://` or universal link, and none mentions Minta Uang or "request money". The Mobile Checkout page says: "Currently, we do not provide a dedicated Mobile SDK; the integration is done via WebView." flip.id does publish association files: `assetlinks.json` for `id.flip` with `handle_all_urls`, and an AASA listing paths such as `/kirim`, `/home`, `/qris-payment`, `/receive-money`, `/split-payment` and `/me/*`. So flip.id universal links and App Links exist, but they are undocumented and none takes bank, account or amount parameters.

- **Status:** verified. **Verdict:** confirmed (the sitemap now has 139 non-tag pages, not 133).
- **Spec:** section 3.5; F5 Level 2.
- **Sources:**
  - <https://docs.flip.id/sitemap.xml> (139 non-tag URLs scanned on 2026-09-28)
  - <https://docs.flip.id/mobile-checkout> (no mobile SDK; WebView only)
  - <https://flip.id/.well-known/apple-app-site-association> (undocumented universal-link paths)
- **Implication for Finly:** This matches section 3.5 and F5: Level 2 stays disabled. Do not build on the undocumented flip.id paths (for example `/kirim`). Ask Flip whether third parties may use them, and record the answer in an ADR.

#### android-open-installed-app. What is the official way to open Flip, or its store page, from an Android app?

Android's package-visibility docs say that when an app targets Android 11 (API 30) or higher, the system filters other apps out by default. The app must declare `<queries><package android:name="..."/></queries>` for any package it needs to interact with beyond the automatically visible ones, and a declared package then appears in PackageManager query results. `getLaunchIntentForPackage()` is a PackageManager method that returns a launch intent for a package's front-door activity. The Google Play linking docs recommend `https://play.google.com/store/apps/details?id=<package_name>`, opened from an app as an `ACTION_VIEW` Intent with `setPackage("com.android.vending")`. The current page does not document `market://details?id=`; the only `market://` form it shows is `market://launch?id=`, which is for a different feature.

- **Status:** verified. **Verdict:** corrected. The Play linking page no longer documents `market://details?id=`, and the package-visibility docs do not name `getLaunchIntentForPackage` explicitly.
- **Spec:** F5 Level 1 ("verify the official way to open it on each platform").
- **Sources:**
  - <https://developer.android.com/training/package-visibility/declaring>
  - <https://developer.android.com/distribute/marketing-tools/linking-to-google-play>
  - <https://developer.android.com/reference/android/content/pm/PackageManager>
- **Implication for Finly:** Implement "Buka Flip" on Android as `getLaunchIntentForPackage("id.flip")` through an Expo config plugin with a `<queries>` entry for `id.flip` and every allowlisted wallet or bank app. Fall back to the https Play URL with `setPackage("com.android.vending")`, and do not rely on `market://details`.

#### flip-business-apis. What do the Flip for Business APIs offer?

The docs are at `https://docs.flip.id`.

- **Bank Account Inquiry:** `POST https://bigflip.id/api/v2/disbursement/bank-account-inquiry` (sandbox: `https://bigflip.id/big_sandbox_api/v2/disbursement/bank-account-inquiry`). It is synchronous "in the vast majority of cases". Statuses: `SUCCESS`, `INVALID_ACCOUNT_NUMBER`, `FAILED`, `CLOSED`, `BLACK_LISTED`, `SUSPECTED_ACCOUNT`, and `PENDING` (a legacy cache edge case only; do not disburse on it). Returns `account_holder`.
- **Disbursement:** `POST https://bigflip.id/api/v3/disbursement`. The docs say implementing the idempotency-key header "is mandatory for Money Transfer operations". An `X-Signature` header is also documented.
- **Accept Payment v2 bill:** `POST https://bigflip.id/api/v2/pwf/bill`, returning a `link_url` on flip.id in the form `flip.id/$<company_code>/#<product_code>`.
- **Auth:** HTTP Basic with the API secret key as username and an empty password. Production requires IP whitelisting of static public IPs.
- **Callbacks:** validate them with the environment-specific Validation Token from the dashboard and process them idempotently.
- **Changelogs:** Money Transfer IDs moved to 19 digits on Dec 8, 2025. Accept Payment `link_id` and `bill_link_id` move to exactly 19 digits by Apr 10, 2026 (published Feb 11, 2026). International Transfer IDs move to 18 digits on Jun 20, 2026. From Dec 7, 2025, `Content-Type` must match the body, and `inquiry_key` accepts only alphanumerics and hyphens; `idempotency_key` has the same restriction.
- **Bank codes:** Flip uses its own slugs (for example `bca`, `royal` = Blu/BCA Digital, `artos` = Jago/Artos, `kesejahteraan_ekonomi` = Seabank/Bank BKE), plus e-wallet codes `dana`, `gopay`, `linkaja`, `ovo` and `shopeepay`.
- Flip help article 7070 still describes the inquiry as callback-based, which is outdated relative to the docs.

- **Status:** verified. **Verdict:** confirmed. The verifier added the International Transfer ID change, mandatory IP whitelisting, and the note on article 7070.
- **Spec:** F5 Level 3; section 5 bank registry.
- **Sources:**
  - <https://docs.flip.id/docs/money-transfer/bank-account-inquiry/>
  - <https://docs.flip.id/docs/money-transfer/integration/> (idempotency mandatory; Basic auth)
  - <https://docs.flip.id/docs/accept-payment/v2-integration/>
  - <https://docs.flip.id/docs/handling-notification/> (Validation Token; idempotent handling)
  - <https://docs.flip.id/changelog/accept-payment-link-id-format-change/>
  - <https://docs.flip.id/changelog/mt-transaction-id-format-change/> (19-digit IDs, Dec 8, 2025)
  - <https://docs.flip.id/changelog/it-transaction-id-format-change/> (18-digit IDs, Jun 20, 2026)
  - <https://docs.flip.id/changelog/security-validation-enhancement/> (effective Dec 7, 2025)
  - <https://docs.flip.id/docs/money-transfer/destination-bank> (Flip bank and e-wallet codes)
- **Implication for Finly:** If Level 3 is pursued, parse all Flip IDs as strings (JavaScript numbers lose 18- and 19-digit precision) and verify callbacks by token. Treat the inquiry as synchronous and never disburse on `PENDING`. The bank registry needs a separate `flip_code` column next to the BI codes.

#### flip-business-onboarding. What agreements or KYB does Flip for Business require?

docs.flip.id's Account Overview says Live Mode requires verifying the business account first. Flip help article 8069 lists the required documents:

- PT, PT PJP, Koperasi, CV, Firma, Bank, BMT, BPR/BPRS and Yayasan: Akta Pendirian, amendment deeds, SK Kemenkumham, NIB, Izin Usaha, company NPWP and an ID photo.
- PT Perorangan: a reduced set.
- Government bodies and universities: their own lists.
- Usaha Perseorangan/UMKM, by service: ID and selfie for domestic transfer; SK Kemenkumham, NIB, owner NPWP, ID and selfie for international transfer; ID, a conditional selfie and proof of business activity for Accept Payment.

Help article 7070 lists the production steps: finish sandbox and UAT, set callback URLs under Kelola API, top up a production deposit, and test Bank Account Inquiry (called "wajib") and Disbursement. The docs say production API access is restricted to pre-approved static public IP addresses. No public page mentions a PKS or signed agreement. flip.id/business/en says Flip is "a fund transfer company licensed by Bank Indonesia with license number 18/196/DKSP/68".

- **Status:** partially_verified (agreement terms and inquiry-only use are not public). **Verdict:** confirmed.
- **Spec:** F5 Level 3; section 11.
- **Sources:**
  - <https://docs.flip.id/docs/account-overview/>
  - <https://customer.flip.id/help-center/knowledge/article-guest/8069> (documents per entity type)
  - <https://customer.flip.id/help-center/knowledge/article-guest/7070> (integration and production steps)
  - <https://flip.id/business/en> (BI licence 18/196/DKSP/68)
- **Implication for Finly:** Level 3 needs Finly's legal entity to finish KYB, pass UAT, fund a deposit and use static egress IPs from the Jakarta hosting, so plan a NAT gateway. Ask Flip whether inquiry is allowed without disbursement before designing "Nama terverifikasi" around it.

### QRIS and BI-FAST

#### qris-standard-basis. What is the legal and standard basis of QRIS?

BI's QRIS page says QRIS was built on the international EMVCo standard and covers Merchant Presented Mode (static and dynamic) and Customer Presented Mode. QRIS launched on 17 Aug 2019 and became mandatory from 31 Dec 2019. The legal basis is PADG 21/18/PADG/2019, amended by 23/8/PADG/2021 and 24/1/PADG/2022 (25 Feb 2022), and by PADG No. 3 Tahun 2025 (19 Feb 2025). The 2025 amendment brings NFC-based "messaging" technology, for example in customer-presented mode (QRIS TAP), into scope.

PADG 21/18 Pasal 4 says QRIS is managed by the Lembaga Standar designated by BI in GPN for QR technology. Pasal 5 says PJSP "dan pihak lain" wanting copies of the QRIS documents must apply in writing to the Lembaga Standar. The Penjelasan to Pasal 5 limits "pihak lain" to parties applying for a licence as Penerbit and/or Acquirer, and says copies are given for licence or approval applications to process QRIS transactions. Pasal 17 requires PJSP and switches to process every QRIS transaction according to the specification. ASPI co-developed QRIS with BI and publishes the QRIS MPM guidelines; the PADG itself does not name ASPI. The underlying EMVCo QRCPS-MPM specification is at v1.1 (published 27 Nov 2020).

- **Status:** verified. **Verdict:** corrected. The Penjelasan limits copies to PJSP and licence applicants, so "request the spec from ASPI" is unlikely to succeed for Finly.
- **Spec:** F5 other methods; F6 QRIS image.
- **Sources:**
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx>
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf> (Pasal 4, 5 and Penjelasan, 17)
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/FAQ_PADG_032025.pdf> (NFC messaging in scope)
  - <https://www.bi.go.id/id/publikasi/peraturan/Pages/PADG_230821.aspx> (first amendment)
  - <https://aspi-indonesia.or.id/standar-dan-layanan/qris/> (developed by BI and ASPI)
  - <https://www.emvco.com/specifications/emv-qr-code-specification-for-payment-systems-emv-qrcps-merchant-presented-mode/> (v1.1, 27 Nov 2020)
- **Implication for Finly:** The full QRIS tag layout is not public, and Finly (not a PJSP or licence applicant) is probably not eligible to receive it. Plan to validate only EMVCo-level structure permanently, unless a licensed partner such as a PJP shares the conformance rules. Record this in an ADR.

#### qris-payload-validation. How can a QRIS payload be validated?

The EMVCo MPM rule, restated verbatim in HKMA's Common QR Code Specification: "The CRC (ID "63") shall be calculated according to [ISO/IEC 13239] using the polynomial '1021' (hex) and initial value 'FFFF' (hex). The data over which the checksum is calculated shall cover all data objects, including their ID, Length and Value, to be included in the QR Code, in their respective order, as well as the ID and Length of the CRC itself (but excluding its Value)." The 2-byte result is encoded as 4 alphanumeric characters, one per nibble. The spec's example is `007B` giving `6304007B`, which shows uppercase, but the text does not state case explicitly. ASPI Buletin 3/III/BASPI/2021 confirms that the QRIS Terminal ID is carried in tag 62 and that the NMID is issued by PTEN. The QRIS-specific tags (the national template carrying the NMID), the merchant criteria and the format of a QRIS TUNTAS transfer code could not be confirmed from a primary source; the QRIS document is released only to PJSP and licence applicants.

- **Status:** partially_verified. **Verdict:** confirmed. Uppercase is shown only by the example.
- **Spec:** F6, "QRIS image validated on upload".
- **Sources:**
  - <https://www.hkma.gov.hk/media/eng/doc/key-functions/financial-infrastructure/infrastructure/retail-payment-initiatives/Common_QR_Code_Specification.pdf> (CRC rule and `6304007B` example)
  - <https://www.emvco.com/specifications/emv-qr-code-specification-for-payment-systems-emv-qrcps-merchant-presented-mode/> (PDF behind terms; metadata only)
  - <https://aspi-indonesia.or.id/aset/buletin_QRIS_MPM_00321_rev.pdf> (Terminal ID in tag 62; NMID issued by PTEN)
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf> (Pasal 5 and Penjelasan)
- **Implication for Finly:** Write the F6 upload validator as a pure shared-domain function:
  - TLV parse.
  - CRC-16/CCITT-FALSE over everything up to and including `6304`; compare case-insensitively but expect uppercase.
  - Tag 63 must come last.
  - EMVCo structural checks, such as currency 360 and the country code.

  Keep QRIS-specific template checks behind a flag. Validation must accept personal QRIS TUNTAS transfer codes as well as merchant codes.

#### qris-no-modification. What rules forbid modifying QRIS payloads or displays?

ASPI Buletin No. 3/III/BASPI/2021 (1 Mar 2021) is an integral part of the Pedoman Umum QRIS MPM and is addressed to Acquirers, Merchants, PTEN and ASPI members. It fixes the QRIS MPM display: QRIS logo, GPN logo, merchant name, NMID, terminal ID, the QR (minimum 115x115 px / 50x50 mm), the slogan "SATU QRIS UNTUK SEMUA", www.aspi-qris.id, the NNS printer code and a print version. It says "Logo penerbit, logo acquirer, dan merchant tidak boleh dicantumkan pada area Tampilan QRIS MPM", and operator logos in promotional material must sit outside the QRIS area. PADG 21/18 Pasal 17 obliges PJSP and switches to process QRIS per the specification. No public primary text explicitly bars a third-party app from rewriting a payload (for example inserting an amount into a static QR). Any change invalidates tag 63 unless the CRC is recomputed.

- **Status:** partially_verified (the bulletin binds acquirers, merchants and ASPI members, not third-party apps). **Verdict:** confirmed.
- **Spec:** F5 other methods ("never modify QRIS payloads").
- **Sources:**
  - <https://aspi-indonesia.or.id/aset/buletin_QRIS_MPM_00321_rev.pdf>
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf> (Pasal 17)
- **Implication for Finly:** Keep the spec's "never modify QRIS payloads" rule. Store and show the original uploaded image, or a re-render of the byte-identical payload, and never inject an amount. Draw no overlays or Finly branding inside the QR display area.

#### qris-limits-fees. What are the current QRIS limits and fees?

BI's QRIS page says: "Nominal Transaksi QRIS dibatasi paling banyak sebesar Rp10.000.000,00 (Sepuluh Juta Rupiah) per transaksi". Issuers may set daily or monthly cumulative limits based on their own risk management. The original PADG 21/18 (2019) Pasal 10(1) limit was Rp2.000.000. BI's page says "Tidak ada biaya tambahan bagi konsumen saat menggunakan QRIS", and ASPI's QRIS page says the same. Merchant discount rates for QRIS MPM and CPM:

- Regular: 0% for micro businesses (UMI) on transactions up to Rp500.000, 0.3% for UMI above that, and 0.7% for small, medium and large businesses (UKE/UME/UBE).
- Special categories, for example education 0.6% and SPBU 0.4%.

No primary source was found for reports of a Rp20 juta limit; the current BI figure is Rp10 juta.

- **Status:** verified. **Verdict:** corrected. The verifier added the special-category rates, replaced a secondary source with the main BI page, and dropped the Rp20 juta claim.
- **Spec:** F5 other methods; F8.
- **Sources:**
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/default.aspx> (Rp10 juta limit, MDR table, no consumer fee)
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/padg_211819.pdf> (original Rp2.000.000 limit)
  - <https://aspi-indonesia.or.id/standar-dan-layanan/qris/> (no additional consumer fee)
- **Implication for Finly:** When a share exceeds Rp10.000.000, the pay sheet should warn that a QRIS payment may be refused. Keep the limit in remote config rather than code, and add no fee line for QRIS payments.

#### qris-tuntas. What is QRIS TUNTAS?

BI launched the QRIS TUNTAS national standard (transfer, cash withdrawal, cash deposit) on 17 Aug 2023 (press release sp_2522523). Payment providers were to implement it no earlier than 1 Sep and no later than 30 Nov 2023. For transfers, BI's page says "Pengirim dapat melakukan transfer dana dengan cara memindai QRIS milik penerima", between bank and non-bank providers, funded from bank savings or server-based e-money. Fees:

- Transfer: Rp2.500 off-us, or Rp2.000 for amounts up to Rp100 ribu. On-us is free.
- Cash withdrawal: Rp6.500 on-us through an agent and off-us. On-us through an ATM is free.
- Cash deposit: Rp5.000 on-us through an agent and off-us. On-us through an ATM is free.

The TUNTAS limit follows the general QRIS limit, currently Rp10 juta per transaction.

- **Status:** verified. **Verdict:** confirmed. The verifier added the launch press release and the free on-us ATM transactions.
- **Spec:** F5 other methods; F6.
- **Sources:**
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/kanal-layanan/qris/qris-tuntas/default.aspx>
  - <https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2522523.aspx> (launch, 17 Aug 2023)
- **Implication for Finly:** A payer's personal QRIS TUNTAS code is a legitimate peer-to-peer way to receive money, so the F6 `qris_image` kind should accept it as well as merchant codes. Show the possible Rp2.000–2.500 off-us fee as the payer's own cost, never as part of the obligation.

#### bi-fast-fee-limit. What are the BI-FAST fee caps and per-transaction limit?

BI's retail infrastructure page (live on 2026-09-28) and its current BI-FAST FAQ give the maximum fee a participant may charge per service:

- ICT (individual credit transfer): Rp2.500 per transaction, charged to the sender.
- BCT (bulk credit transfer): Rp2.100 per individual transaction, charged to the sender.
- DDT (direct debit): Rp2.500, charged to the biller.
- RFP (request for payment): Rp2.500, charged to the payer.

The current FAQ, Q30, says "Batas nominal transaksi BI-FAST untuk semua layanan maksimal Rp250.000.000,- per transaksi", and participants may set lower limits for their customers based on risk appetite. The Rp19-per-transaction price that BI charges participants appears only in the 2021 FAQ, not on the current page. The current FAQ also says RFP "dapat dimanfaatkan untuk ... split bill".

- **Status:** verified. **Verdict:** corrected. The current FAQ states Rp250 juta for all services without an "initial stage" qualifier; the Rp19 price comes from the 2021 FAQ.
- **Spec:** F1.7 fees.
- **Sources:**
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/default.aspx> (current fee caps)
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/Documents/FAQ_BI-FAST.pdf> (Rp250 juta for all services; RFP for split bill)
  - <https://www.bi.go.id/id/publikasi/ruang-media/news-release/Documents/FAQ_BI-FAST-SP_2327021.pdf> (2021 FAQ: Rp19 price; Rp250 juta "tahap awal")
- **Implication for Finly:** F1 enrichment can treat Rp2.500 as the usual BI-FAST ICT fee but must read the actual amount from the notification. Keep the Rp250 juta cap and the fee caps in remote config. BI-FAST RFP is BI's own split-bill rail, but only participants can initiate it; record it as a possible future partner route in an ADR.

### Bank codes and brand use

#### bank-codes-source. What is the official source for Indonesian bank codes?

No current public, downloadable consolidated list of bank codes or BI-FAST participants was found on bi.go.id; BI's infrastructure page links only FAQs and participation guides. BI press releases announce participants in batches; for example, sp_2423022 announced that from 29 Aug 2022 there were 25 more banks, for 77 participants in total. BCA publishes a 4-page "TABEL SANDI BANK" PDF, "Updated 1 November 2024", listing each bank's BIC (for example `JAGBIDJA` for PT Bank Jago Tbk, `SSPIIDJA` for PT Bank SeaBank Indonesia), short name, 3-digit bank code and office code. In the extracted text the BIC column and the short-name/code columns are not row-aligned, so seeding needs manual checking. It is a bank's publication, not BI's. Flip publishes its own slug codes.

- **Status:** partially_verified. **Verdict:** confirmed. The verifier added the column-alignment caveat.
- **Spec:** F5 bank registry.
- **Sources:**
  - <https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/ritel/infrastruktur/default.aspx>
  - <https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2423022.aspx> (77 participants from 29 Aug 2022)
  - <https://www.bca.co.id/-/media/Files/2023/sandi-bank-bi> (issued by BCA, not BI; updated 1 Nov 2024)
  - <https://docs.flip.id/docs/money-transfer/destination-bank>
- **Implication for Finly:** Model the bank registry with separate fields for the internal id, BI 3-digit code, BIC and Flip code, each with a source and a verified date. Seed it from the BCA table (checking row alignment by hand) and Flip's list, mark rows unverified until each is cross-checked, and ask BI for an authoritative list.

#### brand-guidelines. Do these providers publish logo usage rules for third parties?

- Flip has a media kit at `flip.id/en/media-kit`, titled "Media Kit (Logos, Photos & Brand Guidelines)". Its meta description offers the files "for partnerships, media, or publications". The brand guideline PDF is image-only, and the page states no explicit terms for third-party apps.
- QRIS: ASPI Buletin 3/III/BASPI/2021 sets display rules for QRIS MPM: QRIS logo, GPN logo per BI's Pedoman Logo Nasional v1.0, colours, GPN Sans fonts, and no issuer, acquirer or merchant logos inside the QRIS area.
- GoPay, OVO, DANA, ShopeePay, LinkAja and the banks: no official public logo-usage guidelines for third parties were found.

- **Status:** partially_verified. **Verdict:** confirmed. The other providers' brand portals were not searched exhaustively.
- **Spec:** F5 bank registry logos.
- **Sources:**
  - <https://flip.id/en/media-kit>
  - <https://aspi-indonesia.or.id/aset/buletin_QRIS_MPM_00321_rev.pdf>
- **Implication for Finly:** Keep the spec default of neutral monograms for all banks and e-wallets. Use the Flip logo only after reviewing its brand PDF or getting Flip's approval. If the QRIS logo is shown next to a user's QR, follow the ASPI display rules.

### Android package names for the source allowlist

Every package below was confirmed from its official Google Play listing on 2026-09-28 (title, developer, last update and download count all matched). Status: verified. Verdict: confirmed. Package names are case-sensitive and must be matched exactly.

| ID | App | Package | Listing title, developer | Updated | Downloads | Source |
|---|---|---|---|---|---|---|
| flip-android-package | Flip | `id.flip` | "Flip: Transfer & Cashback", PT Fliptech Lentera Inspirasi Pertiwi | Sep 22, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=id.flip&hl=en_US&gl=ID> |
| pkg-gopay | GoPay | `com.gojek.gopay` | "GoPay: Transfer, Payment, QRIS", PT. GoTo Gojek Tokopedia Tbk | Sep 17, 2026 | 100M+ | <https://play.google.com/store/apps/details?id=com.gojek.gopay> |
| pkg-ovo | OVO | `ovo.id` | "OVO", PT Visionet Internasional | Sep 21, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=ovo.id> |
| pkg-dana | DANA | `id.dana` | "DANA Indonesia Digital Wallet", PT Espay Debit Indonesia Koe | Sep 28, 2026 | 100M+ | <https://play.google.com/store/apps/details?id=id.dana> |
| pkg-shopeepay | ShopeePay (standalone) | `com.shopeepay.id` | "ShopeePay – Dompet Serba Bisa", PT. AIRPAY INTERNATIONAL INDONESIA | Sep 23, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=com.shopeepay.id> |
| pkg-shopeepay | Shopee | `com.shopee.id` | "Shopee Indonesia", Shopee Indonesia | Sep 25, 2026 | 100M+ | <https://play.google.com/store/apps/details?id=com.shopee.id> |
| pkg-linkaja | LinkAja | `com.telkom.mwallet` | "LinkAja / LinkAja Syariah", PT Fintek Karya Nusantara | Sep 16, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=com.telkom.mwallet> |
| pkg-bca-mobile | BCA mobile | `com.bca` | "BCA mobile", PT Bank Central Asia Tbk. | Sep 17, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=com.bca> |
| pkg-mybca | myBCA | `com.bca.mybca.omni.android` | "myBCA: BCA Banking Apps", PT Bank Central Asia Tbk. | Sep 22, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=com.bca.mybca.omni.android> |
| pkg-livin | Livin' by Mandiri | `id.bmri.livin` | "Livin' by Mandiri", PT Bank Mandiri (Persero) Tbk | Sep 6, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=id.bmri.livin> |
| pkg-brimo | BRImo | `id.co.bri.brimo` | "BRImo", PT Bank Rakyat Indonesia (Persero) Tbk. | Sep 26, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=id.co.bri.brimo> |
| pkg-bni | wondr by BNI | `id.bni.wondr` | "wondr by BNI", PT Bank Negara Indonesia (Persero) Tbk | Jul 20, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=id.bni.wondr> |
| pkg-bni | BNI Mobile Banking | `src.com.bni` | "BNI Mobile Banking", PT Bank Negara Indonesia (Persero) Tbk | May 15, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=src.com.bni> |
| pkg-bsi | BYOND by BSI | `co.id.bankbsi.superapp` | "BYOND by BSI", PT Bank Syariah Indonesia, Tbk | Aug 26, 2026 | 5M+ | <https://play.google.com/store/apps/details?id=co.id.bankbsi.superapp> |
| pkg-bsi | BSI Mobile | `com.bsm.activity2` | "BSI Mobile", PT Bank Syariah Indonesia, Tbk | May 21, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=com.bsm.activity2> |
| pkg-jago | Jago | `com.jago.digitalBanking` | "Bank Jago/Jago Syariah", PT Bank Jago, Tbk | Sep 17, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=com.jago.digitalBanking> |
| pkg-seabank | SeaBank | `id.co.bankbkemobile.digitalbank` | "SeaBank", SeaBank Indonesia | Sep 24, 2026 | 50M+ | <https://play.google.com/store/apps/details?id=id.co.bankbkemobile.digitalbank> |
| pkg-blu | blu by BCA Digital | `com.bcadigital.blu` | "blu by BCA Digital", BCA Digital | Sep 8, 2026 | 5M+ | <https://play.google.com/store/apps/details?id=com.bcadigital.blu> |
| pkg-octo | OCTO by CIMB Niaga | `id.co.cimbniaga.mobile.android` | "OCTO by CIMB Niaga", PT. Bank CIMB Niaga, Tbk | Sep 27, 2026 | 10M+ | <https://play.google.com/store/apps/details?id=id.co.cimbniaga.mobile.android> |
| pkg-permata | Permata ME | `net.myinfosys.PermataMobileX` | "Permata ME", PT Bank Permata Tbk | Sep 26, 2026 | 5M+ | <https://play.google.com/store/apps/details?id=net.myinfosys.PermataMobileX> |

**Spec:** F1.1 source registry; section 3.2.

**Implication for Finly:** Add all of these to the source allowlist, with these package-specific notes:

- **GoPay:** GoPay notifications may also come from the Gojek app. Confirm from real opted-in samples before allowlisting any other package.
- **ShopeePay:** allowlist both packages. The `com.shopee.id` parser must be strict, because that app also posts shopping and promo notifications, which must be dropped in memory.
- **BCA:** treat myBCA as a separate source from BCA mobile, since their templates may differ.
- **BNI and BSI:** allowlist both apps of each bank. Give the legacy apps lower template priority and watch their update cadence for a possible sunset.
- **Jago:** the id is case-sensitive; the all-lowercase `com.jago.digitalbanking` returns HTTP 404 on Google Play. Match package names exactly in the Kotlin allowlist.
- **Permata:** the package id still carries the old PermataMobileX name and mixed case. Show "Permata ME" as the display name.

### Tax on restaurant bills

#### tax-pbjt. What is the maximum PBJT rate on food and beverages, and what is its base?

UU 1/2022 (HKPD) sets the rules:

- Pasal 58(1): "Tarif PBJT ditetapkan paling tinggi sebesar 10%". Pasal 58(4): the actual rate is set by each region's Perda.
- Pasal 58(2): entertainment at discotheques, karaoke, nightclubs, bars and spas is 40–75%.
- Pasal 57(1): the tax base is "jumlah yang dibayarkan oleh konsumen barang atau jasa tertentu".
- Pasal 51(1): the tax object covers food and drink from restaurants that provide at least tables, chairs and/or eating utensils, and from caterers.
- Pasal 51(2) excludes sellers below a Perda revenue threshold, toko swalayan that do not sell solely food and drink, food and drink factories, and airport lounges.

- **Status:** verified. **Verdict:** confirmed from the official salinan.
- **Spec:** F3 ("never hardcode tax or service rates"); glossary PB1/PBJT.
- **Sources:** <https://djpk.kemenkeu.go.id/wp-content/uploads/2022/01/Salinan-UU-Nomor-1-Tahun-2022.pdf>
- **Implication for Finly:** This confirms F3's "never hardcode tax" rule. Rates of 10% or below are normal and vary by region, and some receipts carry no PBJT. The splitter must support tax computed on subtotal plus service as well as on subtotal alone. Flag a detected food-and-beverage tax above 10% for review.

#### tax-ppn. What is the PPN rate in 2025–2026, and does it apply to restaurant bills?

A DJP article on pajak.go.id (06 Jan 2025) about PMK 131/2024, effective 1 Jan 2025, explains the rates. The PPN rate is 12%. For luxury (PPnBM) goods, 12% applies to the full price; for deliveries to final consumers this effective 12% applies from 1 Feb 2025. For other goods and services the base is a "nilai lain" of 11/12, so the effective rate is 11%. The article carries a disclaimer that it is the author's personal opinion.

A DJP article from 19 May 2022 says restaurant food is not subject to PPN: under UU PPN Pasal 4A as amended by UU HPP, "makanan dan minuman yang disajikan di hotel, restoran, rumah makan, warung, dan sejenisnya" are regional-tax objects, so PBJT applies instead, at a maximum of 10%. The same article says charging 11% on a PBJT object "jelas sebuah kekeliruan", and that sellers excluded from PBJT, such as supermarkets, factories and airport lounges, fall under PPN instead.

- **Status:** verified. **Verdict:** confirmed. The verifier added the 1 Feb 2025 date and the disclaimer on the PMK explainer, which is hosted on DJP's official site.
- **Spec:** F3; glossary PPN.
- **Sources:**
  - <https://www.pajak.go.id/en/node/113453> (PMK 131/2024 explainer; author disclaimer)
  - <https://www.pajak.go.id/en/node/81110> ("Makan di Restoran Tidak Kena PPN")
- **Implication for Finly:** The receipt parser should treat "PB1", "PBJT" and "Pajak Resto" as the regional tax. A "PPN 11%" line on a restaurant bill is anomalous: keep it as a separate tax line exactly as printed and do not relabel it. Places outside PBJT scope, such as supermarkets, may legitimately show PPN. Keep all rates data-driven.

---

## Compliance and infrastructure

### Indonesian law and regulation

#### LEG-01. What does UU 27/2022 (PDP) require of Finly?

Checked against the official BPK text of UU 27/2022 (enacted and promulgated 17 Oct 2022; BPK status "Berlaku").

- **Financial data:** Pasal 4(2)(f) lists "data keuangan pribadi" as specific personal data. The elucidation says this includes, but is not limited to, bank deposit amounts (savings, time deposits) and credit card data. Pasal 4(2)(e) lists "data anak".
- **Data subject rights (Pasal 5–13, deadlines in Pasal 30–44):** correction, access, withdrawal of consent and restriction each run on a 3x24-hour clock. There is also a right to object to decisions based only on automated processing, and a portability right.
- **DPIA (Pasal 34):** required for high-risk processing, including processing of specific personal data.
- **Breach notice (Pasal 46):** after a data protection failure, give written notice within 3x24 hours to the data subjects and to the "lembaga" (46(1)). The notice must at least state what data was exposed, when and how, and the handling and recovery steps (46(2)). In certain cases the public must also be told (46(3)).
- **DPO (Pasal 53(1)):** appoint one when (a) processing is for public services, (b) core activities need large-scale regular and systematic monitoring, or (c) core activities are large-scale processing of specific data or criminal data. The BPK record notes that MK decision 151/PUU-XXII/2024 makes the "dan" in 53(1)(b) read as "dan/atau".
- **Cross-border transfer (Pasal 56(2)–(5)):** the destination must offer an equal or higher level of protection; otherwise there must be adequate and binding protection; failing both, the data subject's consent is needed. Details are left to a PP.
- **Sanctions (Pasal 57):** written warning, temporary suspension, erasure and/or an administrative fine (57(2)). The fine is up to 2% of annual revenue or annual receipts, measured against the violation variable (57(3)). Sanctions are imposed by the lembaga (57(4)).
- **Timing:** Pasal 74 gave two years from promulgation to comply, so full compliance has been required since 17 Oct 2024.

- **Status:** verified. **Verdict:** confirmed. The verifier noted that the fine cap is 2% of annual revenue or receipts "terhadap variabel pelanggaran", not a flat 2%.
- **Spec:** section 1 (Privacy first); section 3.3; F1 email retention.
- **Sources:**
  - <https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022> (status Berlaku; MK 151/PUU-XXII/2024 note)
  - <https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf> (Pasal 46, 53, 56, 57, 58, 74 and the elucidation of Pasal 4(2)(f))
- **Implication for Finly:** The DPIA (Pasal 34) and a DPO (Pasal 53(1)(c), since Finly's core activity is processing specific data) are pre-launch deliverables. Build 3x24-hour workflows for breach notice, access, correction, consent withdrawal and restriction into the admin console and runbooks. Keep a transfer register for every foreign processor.

#### LEG-02. What is the status of the PDP implementing Government Regulation?

Many secondary sources report PP 33/2026 as the implementing regulation for UU 27/2022, including Hukumonline Pro, Kompasiana, law-firm and consultancy blogs, Justisio, Paralegal.id and Meridian Hukum. According to these sources it was enacted and promulgated on 16 July 2026 (Hukumonline lists 15 July as the enactment date), published in LN 2026 No. 88, and comes into force on 16 January 2027. It reportedly covers objection to automated processing, compensation, DPIA, DPO (PPDP), cross-border transfer, breach notification, internal data-processing policies and administrative sanctions by the PDP agency.

No primary source was found. BPK JDIH's newest-first list of 2026 PPs goes up to PP 31/2026. `peraturan.go.id/id/pp-no-33-tahun-2026` returns a 302 redirect to the index page. A `site:go.id` search for "Peraturan Pemerintah Nomor 33 Tahun 2026" found only a PMK and a Perpres with that number. The `jdih.setneg.go.id` listing returned 404, and Komdigi's press-release and JDIH pages returned nothing relevant to scripted fetches.

- **Status:** unverified. **Verdict:** downgraded. The dates, LN number and contents remain unconfirmed.
- **Spec:** section 1; `docs/OPEN_QUESTIONS.md`.
- **Sources:**
  - <https://pro.hukumonline.com/a/lt6a97c3fe4527c/pemerintah-akhirnya-terbitkan-kerangka-implementasi-pelindungan-data-pribadi--berlaku-mulai-16-januari-2027> (secondary)
  - <https://www.hukumonline.com/pusatdata/detail/lt6a9164bf1e96a/peraturan-pemerintah-nomor-33-tahun-2026/> (secondary; paywalled)
  - <https://veritask.ai/id/artikel/pengaturan-teknis-pelindungan-data-pribadi-dan-kewajiban-pengendali-serta-prosesor-akhirnya-terbit-lewat-pp-33-2026> (secondary)
  - <https://peraturan.bpk.go.id/Search?keywords=&tahun=2026&jenis=10&sort=terbaru> (tried: newest listed is PP 31/2026)
  - <https://peraturan.go.id/id/pp-no-33-tahun-2026> (tried: redirects to the index)
- **Implication for Finly:** Plan for PP 33/2026 as the probable baseline from about 16 Jan 2027, but log it in `docs/OPEN_QUESTIONS.md` and `docs/DECISIONS.md` as unverified. Do not hard-code its DPIA format, DPO criteria, transfer mechanisms or breach-notice format until the official LN 2026/88 text is obtained.

#### LEG-03. What is the status of the PDP supervisory agency (the "lembaga")?

From UU 27/2022 (primary): PDP is carried out by a lembaga (Pasal 58(2)), established by the President and responsible to the President (58(3)–(4)), regulated by a Perpres (58(5)). Its tasks are policy, supervision, administrative enforcement and out-of-court dispute facilitation (Pasal 59). Breach notices go to the lembaga (Pasal 46(1)(b)), and it imposes administrative sanctions (Pasal 57(4)).

From news (secondary): Kompas (27 Jul 2026) reports Komdigi saying the Perpres on the Badan PDP is being drafted; search snippets add that the draft was sent for presidential approval by a KemenPAN-RB letter dated 20 May 2026. Kompas (4 Sep 2026) and Bisnis (13 Sep 2026) report calls to speed up its formation. CNBC Indonesia (16 Sep 2026) reports that the agency does not exist yet. Secondary reports say Komdigi's Ditjen Pengawasan Ruang Digital is carrying out the PDP function in the interim. No Perpres was found in primary databases.

- **Status:** partially_verified. **Verdict:** confirmed. The interim role of Komdigi's Ditjen Pengawasan Ruang Digital comes from secondary search snippets only.
- **Spec:** section 1; threat model breach process.
- **Sources:**
  - <https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf> (Pasal 46, 57(4), 58, 59)
  - <https://nasional.kompas.com/read/2026/07/27/15423511/komdigi-ungkap-perpres-pembentukan-badan-perlindungan-data-pribadi-sedang> (secondary)
  - <https://teknologi.bisnis.com/read/20260913/84/2003698/pembentukan-badan-pdp-dipercepat-implementasi-uu-pdp-dinilai-belum-efektif> (secondary)
  - <https://www.cnbcindonesia.com/tech/20260916115609-37-768328/lembaga-perlindungan-data-belum-ada-di-ri-padahal-aturannya-sudah-ada> (secondary)
- **Implication for Finly:** The breach runbook must still notify data subjects within 3x24 hours and name the recipient authority as "Badan/Lembaga PDP, or Komdigi (Ditjen Pengawasan Ruang Digital) until it exists". Review the runbook when the Perpres is issued, and do not rely on the enforcement gap.

#### LEG-04. How does Indonesian law treat children's data, and what does that mean for an 18+ app?

- **UU PDP:** Pasal 4(2)(e) makes children's data specific data, and Pasal 25 requires parental or guardian consent. UU PDP does not define the age of a child.
- **PP 17/2025** (BPK status Berlaku, promulgated 27 Mar 2025): "Anak" means anyone under 18. Pasal 21(1): under 13, accounts only on low-risk products designed for children, with parental consent; 13 to under 16, only on low-risk products, with parental consent; 16 to under 18, accounts with parental consent. Pasal 49 gives PSEs two years from promulgation to comply, until about 27 Mar 2027.
- **Permenkomdigi 9/2026** (implements PP 17/2025): Komdigi JDIH metadata shows Tanggal Penetapan 06-03-2026, Tanggal Pengundangan 06-03-2026 and status BERLAKU, but the downloadable PDF is still headed "RANCANGAN", with the promulgation date and Berita Negara number left blank. Pasal 2(1): every PSE must publish the minimum age of children who may use its products. Pasal 2(3): age bands start at 3 years. Pasal 2(4): products must match the ages of those who use or may use them. Pasal 4: a self-assessment is mandatory. Pasal 62: the self-assessment report is due within 3 months of promulgation; if the JDIH date is right, that deadline was about 6 Jun 2026 and has passed. Pasal 63: in force on promulgation.
- Not verified: whether a separate civil contracting age (for example KUHPerdata, 21) matters.

- **Status:** partially_verified. **Verdict:** corrected. The researcher noted only the "RANCANGAN" PDF; the JDIH metadata lists the regulation as promulgated and in force, which makes the reporting deadline urgent.
- **Spec:** F9, "Minimum age 18 by default (Section 11)".
- **Sources:**
  - <https://peraturan.bpk.go.id/Download/224884/UU%20Nomor%2027%20Tahun%202022.pdf> (Pasal 4(2)(e), 25)
  - <https://peraturan.bpk.go.id/Details/316698/pp-no-17-tahun-2025> (Anak under 18; Pasal 21 tiers; Pasal 49)
  - <https://jdih.komdigi.go.id/produk_hukum/view/id/1007/t/peraturan+menteri+komunikasi+dan+digital+nomor+9+tahun+2026> (metadata vs "RANCANGAN" PDF)
- **Implication for Finly:** Keep the 18+ gate: collect date of birth, block under-18s, and never knowingly store children's data. Publish the minimum age (18) in Bahasa Indonesia now, and prepare and file the Permenkomdigi 9/2026 self-assessment promptly, because the reporting window may have closed. Ask counsel whether an 18+ finance app must file, and record the answer in an ADR.

#### LEG-05. Must Finly register as a PSE Lingkup Privat, and must it localize data?

PP 71/2019 Pasal 6(1)–(3): every PSE must register before its system is used, through the integrated electronic licensing service (OSS).

PM Kominfo 5/2020 (JDIH: enacted 16 Nov 2020, promulgated 24 Nov 2020, status berlaku, amended by Permenkominfo 10/2021), Pasal 2(1)–(3): every private PSE must register before its system is used. The scope includes apps used for (b)(2) financial transaction services, (b)(4) communication services including online chat and social networking, and (b)(6) personal data processing for public-facing electronic transactions. The definitions list "data keuangan pribadi" among specific personal data. Prohibited content must be taken down within 1x24 hours, or within 4 hours for urgent requests.

PP 71/2019 Pasal 21: private PSEs may manage, process and store systems and data inside and/or outside Indonesia (21(1)). When data is abroad, they must ensure effective supervision and law-enforcement access (21(2)–(3)). Financial-sector private PSEs follow the financial regulator's rules (21(4)).

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** section 4 infrastructure ("Primary data hosted in Indonesia"); F2 chat.
- **Sources:**
  - <https://jdih.komdigi.go.id/produk_hukum/view/id/759/t/peraturan+menteri+komunikasi+dan+informatika+nomor+5+tahun+2020> (Pasal 2; amended by 10/2021; takedown clauses)
  - <https://peraturan.bpk.go.id/Details/122030/pp-no-71-tahun-2019> (Pasal 6 and 21)
- **Implication for Finly:** Add a pre-launch task: PT entity, OSS registration and PSE Lingkup Privat registration. Jakarta hosting is a PDP-risk and business choice, not a PP 71 mandate. Build chat and content takedown tooling that can meet the 24-hour and 4-hour SLAs.

#### LEG-06. Could a non-custodial PFM and split-bill app fall under OJK licensing?

POJK 3/2024 (enacted and in force 19 Feb 2024; repeals POJK 13/POJK.02/2018):

- Pasal 1(3): ITSK is technology-based innovation affecting products, activities, services and business models in the digital financial ecosystem.
- Pasal 2 lists the ITSK scope: securities transaction settlement; capital raising; investment management; risk management; fund collection and/or distribution; market support; digital financial asset and crypto activities; and other digital financial service activities. The elucidation says only "Cukup jelas".
- Pasal 3(1): operators are LJK and/or "other parties carrying on activities in the financial sector". Pasal 3(2): operators must be a PT or another legal entity.
- Pasal 4(1): operators must meet OJK licensing.

OJK's ITSK licensing page says that since POJK 29/2024 (alternative credit scoring, PKA) and POJK 4/2025 (financial services aggregation, PAJK), those activities no longer use ITSK registration; applications go through the SPRINT OJK business-licensing module. SEOJK 6/SEOJK.07/2024 (ITSK registration) lists no business-model clusters and says nothing about PFM or budgeting.

Interpretation, not a legal opinion: record-keeping and bill-splitting without custody, lending, scoring or product comparison do not clearly fit Pasal 2, but the catch-all in Pasal 2(h) leaves some uncertainty.

- **Status:** partially_verified. **Verdict:** confirmed. The POJK 4/2025 page was not re-fetched.
- **Spec:** section 1 product promises; F5; F10–F14.
- **Sources:**
  - <https://ojk.go.id/id/regulasi/Pages/POJK-3-2024-Penyelenggaraan-Inovasi-Teknologi-Sektor-Keuangan.aspx> (Pasal 1(3), 2, 3, 4 and elucidation)
  - <https://ojk.go.id/id/fungsi-utama/itsk/perizinan-itsk-aset-keuangan-digital-aset-kripto/default.aspx> (PKA and PAJK via SPRINT)
  - <https://ojk.go.id/id/regulasi/Pages/Pendaftaran-Penyelenggara-Inovasi-Teknologi-Sektor-Keuangan.aspx> (SEOJK 6/SEOJK.07/2024)
- **Implication for Finly:** Write an ADR stating that v1 is non-custodial and has no product comparison, affiliate offers, credit scoring or lending. Keep any recommendation or comparison feature behind a flag, and get a written opinion from Indonesian counsel (or consult OJK) before launch.

#### LEG-07. Where are the Bank Indonesia payment-system licensing (PJP) boundaries?

PBI 22/23/PBI/2020:

- Pasal 12(1): PJP activities are account information services, payment initiation and/or acquiring, account issuance, and remittance.
- Pasal 12(2): account information means providing source-of-funds information for payment initiation, with the user's consent.
- Pasal 12(3): payment initiation covers forwarding payment transactions.
- Pasal 14: supporting providers give only technical support, processing control stays with the PJP or PIP, and they may not access or administer sources of funds.
- Pasal 15(1): anyone acting as a PJP must first get a BI licence.
- Pasal 16: licence categories 1–3 are set out in PBI 22/23 itself.

Interpretation, not a legal opinion: parsing a user's own notifications and emails, showing account details or the payer's QRIS image, and opening Flip do not forward payment instructions, so v1 appears to be outside PJP licensing.

- **Status:** partially_verified. **Verdict:** confirmed. The verifier did not confirm that PBI 22/23 has had no later amendment. A separate PBI 6/2026 on BI consumer protection (repealing PBI 3/2023) does not bear on PJP scope.
- **Spec:** F5 (Level 1 Flip handoff, QRIS image); F6.
- **Sources:**
  - <https://www.bi.go.id/id/publikasi/peraturan/Documents/PBI_222320.pdf> (Pasal 12, 14, 15, 16)
  - <https://www.bi.go.id/id/publikasi/peraturan/Pages/PBI_222320.aspx>
- **Implication for Finly:** Record "no custody, no payment initiation, no bank-API account access, no QRIS generation" as an architectural invariant in `docs/DECISIONS.md`. Keep Flip Level 2 and any SNAP or bank API behind flags, pending a BI assessment.

#### EMAIL-02. Do Gmail read scopes require restricted-scope verification?

Yes. Every app that requests restricted data and can access it from or through a third-party server must pass a security assessment by a Google-empanelled assessor under the App Defense Alliance CASA framework. Reverification and assessment are due at least every 12 months after the LOA date. Exceptions: personal use, development or testing, service-owned data, internal use, and domain-wide installation. The Gmail API scopes page classifies `gmail.readonly`, `gmail.metadata`, `gmail.modify` and `https://mail.google.com/` as Restricted, `gmail.send` as Sensitive, and `gmail.labels` as Non-sensitive.

- **Status:** verified. **Verdict:** corrected (upgraded from partially_verified after the scopes page was fetched; the exceptions list has five items).
- **Spec:** section 3.3 (mailbox OAuth deferred).
- **Sources:**
  - <https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification>
  - <https://developers.google.com/workspace/gmail/api/auth/scopes> (scope classifications)
- **Implication for Finly:** Any Gmail read access, even metadata only, triggers restricted-scope verification and an annual CASA assessment. This supports email forwarding for v1; budget time and cost for CASA before any mailbox-OAuth feature.

### Infrastructure

#### INF-01. Which services does AWS Jakarta (ap-southeast-3) offer?

The AWS regional table (source version 20251113) lists RDS for PostgreSQL, ElastiCache, KMS, CloudHSM, Secrets Manager, WAF, S3, ECS, SES and CloudFront in `ap-southeast-3`.

- **SES:** API endpoint `email.ap-southeast-3.amazonaws.com`. The SES endpoints page explicitly says SMTP endpoints are not available in Jakarta. Receiving endpoint: `inbound-smtp.ap-southeast-3.amazonaws.com`.
- **RDS** release calendar (latest minors released 25 Aug 2026): 18.6, 17.11, 16.15, 15.19 and 14.24. Standard support ends 28 Feb 2027 for major 14, 28 Feb 2030 for 17 and 28 Feb 2031 for 18.
- **ElastiCache:** Valkey 7.2 through 9.1; Redis OSS up to 7.1. Redis OSS v6 standard support ends 31 Jan 2027.
- Not verified: which exact versions can be created in `ap-southeast-3`.

- **Status:** partially_verified. **Verdict:** confirmed. The Fargate regions page was not re-fetched.
- **Spec:** section 4 infrastructure (PostgreSQL 16+, Redis, KMS, S3, Jakarta hosting).
- **Sources:**
  - <https://api.regional-table.region-services.aws.a2z.com/index.json> (source version 20251113063700)
  - <https://docs.aws.amazon.com/general/latest/gr/ses.html> (SMTP not available in Jakarta)
  - <https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-release-calendar.html>
  - <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html>
  - <https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate-Regions.html> (not re-fetched)
- **Implication for Finly:** AWS Jakarta can host the whole stack in-country. Standardize on RDS PostgreSQL 17 or 18 and ElastiCache Valkey, and send email through the SES v2 API rather than SMTP. Confirm versions with `describe-db-engine-versions` in `ap-southeast-3` before pinning them in IaC.

#### INF-02. What does GCP Jakarta (asia-southeast2) offer?

- **Cloud SQL for PostgreSQL:** supports 9.6 through 18. PostgreSQL 18 is the default, with latest minor 18.6. Extended support starts 1 Feb 2026 for 13 and 1 Feb 2027 for 14. Cloud SQL lists `asia-southeast2`.
- **Memorystore:** for Valkey, `asia-southeast2`, zones a, b and c. For Redis, also `asia-southeast2`, zones a, b and c (the correct docs page is `/memorystore/docs/redis/regions`; the `/locations` URL returns 404).
- **Cloud KMS** in `asia-southeast2`: Cloud HSM is multi-tenant only, and Cloud EKM is available.

- **Status:** verified. **Verdict:** corrected (Memorystore for Redis confirmed through the `/regions` page). The claim that GCP has no managed inbound email is an inference and was not verified.
- **Spec:** section 4 infrastructure.
- **Sources:**
  - <https://docs.cloud.google.com/sql/docs/postgres/db-versions>
  - <https://docs.cloud.google.com/sql/docs/postgres/locations>
  - <https://docs.cloud.google.com/memorystore/docs/valkey/locations>
  - <https://docs.cloud.google.com/memorystore/docs/redis/regions>
  - <https://docs.cloud.google.com/kms/docs/locations>
- **Implication for Finly:** GCP Jakarta is a viable fallback for the data tier (Cloud SQL, Memorystore Redis or Valkey, KMS). AWS stays preferred because SES inbound email can run in Jakarta. Record this in the hosting ADR.

#### INF-03. Where do inbound email providers process data, and what do they expose?

- **Amazon SES receiving:** available in `ap-southeast-3`. The SNS action carries a raw, unmodified copy of the MIME, up to 150 KB including headers; larger mail bounces, and AWS says to use S3 instead. Receipt verdicts: `spfVerdict`, `dkimVerdict`, `dmarcVerdict`, `spamVerdict` and `virusVerdict` (PASS, FAIL, GRAY or PROCESSING_FAILED). `dmarcPolicy` appears only when DMARC fails. There is no ARC verdict.
- **Postmark:** hosted at Deft (near Chicago) and on AWS, with no plans for EU servers. Message content and metadata are kept 45 days by default, adjustable from 7 to 365 days with the Retention Add-on. The article does not say retention can be disabled; the floor is 7 days.
- **SendGrid Inbound Parse:** messages up to 30 MB. Default fields include headers, `dkim`, `SPF`, `spam_score`, `sender_ip` and `envelope`; the raw-MIME option puts the message in the `email` field. Data residency is EU only, and the FAQ does not say whether Inbound Parse is covered.
- **Mailgun:** a forward URL ending in `mime` or `raw-mime` receives `body-mime`. Headers: `X-Mailgun-Spf` (Pass, Neutral, Fail, SoftFail) and `X-Mailgun-Dkim-Check-Result` (Pass, Fail); no DMARC or ARC header is documented. Retries last 8 hours. US and EU regions only; message data never leaves its region.
- **Cloudflare Email Routing:** `message.raw` is a MIME stream, with `rawSize` and a 25 MiB inbound limit. Mail that fails the sender's DMARC policy is rejected; mail must pass SPF or carry a valid DKIM signature. ARC is supported. The processing location is not stated.

- **Status:** partially_verified. **Verdict:** corrected (Postmark retention wording; SendGrid FAQ silent on Inbound Parse).
- **Spec:** section 3.3 and F1 (email forwarding, 7-day raw retention, `services/inbound-email`).
- **Sources:**
  - <https://docs.aws.amazon.com/ses/latest/dg/receiving-email-action-sns.html>
  - <https://docs.aws.amazon.com/ses/latest/dg/receiving-email-notifications-contents.html>
  - <https://postmarkapp.com/support/article/how-long-are-inbound-and-outbound-messages-stored-in-activity> (45 days default; 7–365 days with add-on)
  - <https://postmarkapp.com/eu-privacy>
  - <https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook>
  - <https://www.twilio.com/docs/sendgrid/data-residency/faq>
  - <https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/receive-http>
  - <https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/spam-filter>
  - <https://documentation.mailgun.com/docs/mailgun/api-reference/api-overview>
  - <https://developers.cloudflare.com/email-routing/email-workers/runtime-api/>
  - <https://developers.cloudflare.com/email-routing/postmaster/>
- **Implication for Finly:** Use SES receiving in Jakarta: the S3 action writes to a KMS-encrypted bucket with a 7-day lifecycle, plus an SQS or Lambda trigger. Every other option puts a copy outside Indonesia, and Postmark keeps it for at least 7 days. Re-verify DKIM, ARC and DMARC in-house from the raw MIME, and keep the provider behind an adapter with a mock.

#### INF-04. Can BullMQ run on ElastiCache Serverless?

No. BullMQ's production guide says `maxmemory-policy` must be `noeviction`, the only setting that guarantees correct queue behaviour. ElastiCache serverless caches do not use parameter groups and their configuration cannot be modified; serverless is fixed at `maxmemory-policy volatile-lru` and is always cluster-mode enabled. Node-based clusters can set `maxmemory-policy=noeviction` through a custom parameter group.

- **Status:** verified. **Verdict:** confirmed (new fact found while verifying INF-01).
- **Spec:** section 4 infrastructure (Redis, BullMQ worker).
- **Sources:**
  - <https://docs.bullmq.io/guide/going-to-production>
  - <https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/RedisConfiguration.html>
- **Implication for Finly:** Use a node-based ElastiCache Valkey cluster with a custom parameter group (`maxmemory-policy=noeviction`) for BullMQ, not ElastiCache Serverless. If cache and queue need different eviction policies, use separate clusters. Record this in the hosting ADR.

### Email authentication library

#### LIB-01. Which Node library should verify DKIM, ARC, SPF and DMARC?

From the npm registry: `mailauth` `latest` is 7.1.0, published 2026-09-27T07:00:33Z, licence "MIT", engines `node >=22.19.0`, types `index.d.ts`, repository `github.com/postalsys/mailauth`. Recent releases:

- 6.0.0 (2026-09-26): breaking; DMARC uses the RFC 9989 DNS Tree Walk, so verdicts can change.
- 7.0.0 (2026-09-27): breaking; `pct` removed, `np` and `t` rules applied, strict mode added.
- 7.1.0: `rejectRsaSha1` option, and a fix for `np` with a dangling CNAME.

`LICENSE.txt` is MIT-style text (Copyright 2020–2026 Postal Systems OÜ) without the notice-retention clause; the GitHub licence API reports NOASSERTION. Related parsers: `postal-mime` 4.0.0 (MIT-0, published 2026-09-26) and `mailparser` 3.9.30 (MIT, published 2026-09-28).

- **Status:** verified. **Verdict:** confirmed.
- **Spec:** F1 email; `services/inbound-email`.
- **Sources:**
  - <https://registry.npmjs.org/mailauth>
  - <https://github.com/postalsys/mailauth/releases>
  - <https://github.com/postalsys/mailauth/blob/master/LICENSE.txt>
  - <https://registry.npmjs.org/postal-mime>
  - <https://registry.npmjs.org/mailparser>
- **Implication for Finly:** Pin `mailauth` to exactly 7.1.0 and run inbound-email on Node >=22.19. Keep a regression corpus of consented bank emails (including Gmail-forwarded ones) to catch verdict changes. Record the non-standard MIT text in the dependency register.

### OTP delivery

#### OTP-01. What are the rules for WhatsApp authentication (OTP) templates?

- **Content and buttons:** the preset text is "`<VERIFICATION_CODE>` is your verification code." There is an optional security disclaimer ("For your security, do not share this code.") and an optional expiry warning of 1–90 minutes. Buttons: one-tap autofill, copy code, or zero-tap (no button). One-tap and zero-tap need `package_name` and `signature_hash`.
- **Delivery:** messages go only to the primary device; linked devices see a masked message. TTL defaults to 10 minutes (30 days for templates created before 23 Oct 2024) and ranges from 30 seconds to 15 minutes. Messages not delivered within the TTL are dropped.
- **Pricing:** Indonesia has authentication-international rates. They apply only when the business is eligible (more than 750K messages outside customer-service windows to such countries in a rolling 30 days) and is based outside Indonesia. An Indonesia-based business pays the standard rate.
- The docs do not state URL, media or emoji rules or a maximum code length.

- **Status:** verified. **Verdict:** confirmed. The verifier added the customer-service-window detail and the TTL default cut-off date.
- **Spec:** F9 sign-in (WhatsApp first, SMS fallback, 6 digits, 5-minute expiry).
- **Sources:**
  - <https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/authentication-templates>
  - <https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/time-to-live>
  - <https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/authentication-international-rates>
- **Implication for Finly:** A 6-digit code with a 5-minute expiry fits. Set the WhatsApp TTL to about 60–120 seconds so the SMS fallback fires inside the window. Register the signature hash for each build flavor for one-tap, and have the Indonesian PT own the WhatsApp Business Account.

#### OTP-02. Which OTP providers operate in Indonesia, and what SMS constraints apply?

- **Twilio Verify:** since 1 Mar 2024 you must bring your own WhatsApp sender. WhatsApp-to-SMS "Optimal Channel Selection" is a pilot (contact sales), with the same OTP valid on both channels.
- **Twilio's Indonesia SMS guidelines:** alphanumeric sender IDs must be pre-registered (3 weeks domestic, 4 weeks international). Numeric sender IDs are not supported domestically; internationally they are best effort and get overwritten. Since 21 Sep 2024, unregistered traffic to Telkomsel, (XL) Axiata and Smart(fren) is blocked. Sender IDs with fewer than 1,000 SMS per 3 months per network are deprovisioned, and Twilio recommends at least 5,000 SMS across networks.
- **Twilio's toll-fraud guidance:** Fraud Guard, Geo Permissions, per-prefix rate limits, Lookup line type, OTP conversion-rate monitoring, exponential delays, CAPTCHA or botd, and blocking VPNs and proxies.
- **OTP.ID:** operated by PT Aplikasi Kreasi Indonesia; offers WhatsApp, SMS, voice, email and missed-call OTP. It states no BSP status and no data location.

- **Status:** partially_verified. **Verdict:** confirmed. Twilio's page names the networks "Telkomsel, Axiata, and Smart".
- **Spec:** F9 OTP rules and SMS pumping protection.
- **Sources:**
  - <https://www.twilio.com/docs/verify/whatsapp>
  - <https://www.twilio.com/en-us/guidelines/id/sms>
  - <https://www.twilio.com/docs/verify/preventing-toll-fraud>
  - <https://otp.id/> (vendor's own site)
- **Implication for Finly:** Put the OTP provider behind an interface with a mock, and budget 3–4 weeks for sender-ID registration. Allow only +62 by default and add a conversion-rate alarm. Choose the vendor after due diligence on data location and PDP processor terms.

---

## Still unverified

These facts have status `unverified` or `partially_verified`. Each entry says what is missing and what would verify it.

**Rule for identifiers.** Any identifier not confirmed from a primary source (package names, URL schemes, link domains, deep-link paths) must be confirmed from the official store listing or in writing from the owner before use, and must stay behind a default-off flag until then. This applies today to: the Gojek app package (not identified; GoPay notifications may come from it), Flip's iOS URL scheme (not published), the Minta Uang link domain and path, and the flip.id universal-link paths (published in Flip's association files but not documented for third parties). The Android packages in the allowlist table were confirmed from official Play listings on 2026-09-28; re-check them against the listings before each release of the allowlist.

### Mobile stack

- **MOB-12 (partially_verified), App Intents from Expo.** Not verified: whether Xcode's App Intents metadata extraction picks up intents compiled into CocoaPods static libraries; `expo-app-intents` is alpha. Needed: a build test on SDK 57 with an intent in a pod, and a re-check of `expo-app-intents` when SDK 58 is stable.
- **MOB-19 (partially_verified), Hermes and JSC.** Not verified: whether JSC can still be selected on SDK 57 (the `jsEngine` field is missing from the SDK 56+ config types while the guide still documents it). Needed: a prebuild test on SDK 57, or confirmation from Expo. Low priority if no JSC fallback is planned.
- **MOB-21 (partially_verified), share extension through the Expo Modules API.** Not verified in practice: the two-part design (extension target via `@bacons/apple-targets`, App Group reader as an Expo module) on SDK 57 with UIScene enabled. Needed: a spike build on EAS.

### Web, backend and tooling

- **S4-09 (partially_verified), Hermes Intl coverage.** Not verified: which Intl APIs (PluralRules, Locale, RelativeTimeFormat, ListFormat) Hermes V1 on SDK 57 provides natively, and whether BigInt is available for `dinero.js/bigint`. Hermes's own doc is stale and FormatJS contradicts itself. Needed: a device test on Android and iOS with `shouldPolyfill` detection and `id-ID` formatting.

### Platform capabilities and store policies

- **ios-02-shortcuts-triggers (partially_verified).** Not verified: whether the iOS 27 Notification and Screenshot triggers can run without confirmation, what Shortcut Input they pass to an App Intent, and whether the Message trigger fires for Indonesian alphanumeric bank sender IDs. Apple does not document trigger input. Needed: device tests on iOS 27 (and iOS 17+ for Message and Email).
- **ios-04-share-extension-memory (partially_verified).** Not verified: the memory ceiling; Apple publishes no number, and the commonly cited ~120 MB is unverified. Needed: measurement on the oldest supported iPhone.
- **android-19-oem-background-killing (partially_verified).** Not verified: current HyperOS, ColorOS, realme UI and Funtouch/OriginOS settings paths (dontkillmyapp.com has no HyperOS section), and whether NotificationListenerService binding survives Samsung "Sleeping apps" on One UI 7/8. Needed: tests on real devices popular in Indonesia.

### Payments and Indonesian identifiers

- **flip-minta-uang-feature (partially_verified).** Not verified: whether Minta Uang still exists and whether non-Flip users can pay through it. Only 2022 news describes it, and Flip's help articles are gone. Needed: written confirmation from Flip.
- **flip-minta-uang-domain (unverified).** Not verified: the link domain and path format. Needed: written confirmation from Flip. Until then the domain allowlist stays empty and `flip_request_link` input is rejected.
- **flip-business-onboarding (partially_verified).** Not verified: whether a PKS or signed agreement is needed, the cost per inquiry, whether Bank Account Inquiry may be used without disbursement, and whether Finly would pass KYB. Needed: answers from Flip for Business.
- **qris-payload-validation (partially_verified).** Not verified: the QRIS-specific tags (the NMID template), merchant criteria and the QRIS TUNTAS code format. The QRIS document is released only to PJSP and licence applicants. Needed: rules from a licensed PJP partner, or a decision to validate EMVCo structure only.
- **qris-no-modification (partially_verified).** Not verified: a public primary text that binds third-party apps (the ASPI bulletin binds acquirers, merchants and ASPI members). Needed: nothing blocking; keep the spec's "never modify" rule regardless.
- **bank-codes-source (partially_verified).** Not verified: an authoritative BI list of bank codes or BI-FAST participants. The BCA table is a bank publication with misaligned columns. Needed: a list from BI, or row-by-row cross-checks with a verification date per row.
- **brand-guidelines (partially_verified).** Not verified: whether Flip's image-only brand PDF permits a third-party "Buka Flip" button logo, and whether the e-wallets and banks have third-party logo rules (not searched exhaustively). Needed: human review of the Flip PDF or Flip's approval; default to neutral monograms.

### Compliance and infrastructure

- **LEG-02 (unverified), PP 33/2026.** Not verified: existence, enactment date (15 or 16 July 2026), LN 2026 No. 88, the 16 Jan 2027 start date and all contents. Needed: the official text from peraturan.go.id, JDIH Setneg or BPK.
- **LEG-03 (partially_verified), PDP agency.** Not verified: any Perpres establishing the agency, and the interim role of Komdigi's Ditjen Pengawasan Ruang Digital (secondary snippets only). Needed: a primary Komdigi or Perpres source.
- **LEG-04 (partially_verified), children's data and age.** Not verified: whether Permenkomdigi 9/2026 was actually promulgated (metadata says yes, the PDF says "RANCANGAN"), its Berita Negara number, whether an 18+ finance app must file the self-assessment, and whether a civil contracting age of 21 matters. Needed: the Berita Negara text and Indonesian counsel.
- **LEG-06 (partially_verified), OJK scope.** Not verified: that a non-custodial PFM and split-bill app is outside ITSK, PAJK and PKA; the POJK 4/2025 page was not re-fetched. Needed: a written legal opinion or an OJK consultation.
- **LEG-07 (partially_verified), BI PJP scope.** Not verified: that PBI 22/23/PBI/2020 has no later amendment affecting Pasal 12, and that v1 is outside PJP licensing. Needed: counsel's check of amendments and a legal opinion or BI consultation.
- **INF-01 (partially_verified), AWS Jakarta versions.** Not verified: the exact RDS PostgreSQL and ElastiCache Valkey versions that can be created in `ap-southeast-3` (the public regional table is dated 2025-11-13), and the Fargate regions page. Needed: `describe-db-engine-versions` and `describe-cache-engine-versions` with an AWS account.
- **INF-03 (partially_verified), inbound email providers.** Not verified: where Cloudflare Email Routing processes mail and whether it keeps a copy, whether Postmark retention can go below 7 days, and whether SendGrid's EU residency covers Inbound Parse. Needed: vendor answers; not blocking if SES Jakarta is chosen.
- **OTP-02 (partially_verified), OTP providers.** Not verified: data location, BSP status and processor terms for OTP.ID and other local vendors. Needed: vendor due diligence.

---

## Open questions

Deduplicated from all five research topics and grouped by owner.

### Product owner

1. **EAS plan.** Signed over-the-air updates need EAS Production ($199/mo); the Free plan caps updates at 1K MAUs. Approve a plan, or keep EAS Update off in production. (MOB-08)
2. **IDR minor units.** Confirm that IDR is stored in sen (ISO 4217 exponent 2, so Rp 50.000 = 5,000,000) and that the UI formats with 0 fraction digits and rejects sub-rupiah input. (S4-19)
3. **Analytics residency.** Choose between self-hosted PostHog (unsupported hobby deploy), PostHog Cloud (US/EU only, needs legal sign-off) or another tool. (S4-23; legal input in the Legal list)
4. **SMS flavor.** Decide whether to pursue it at all: Play grants the exception only when "there's currently no alternative method", a separate applicationId may need its own listing, Data safety form and Financial features declaration and must pass the repetitive-content and spam policies, and sideloading or OEM-store distribution may leave the flavor unable to read SMS. (android-13, android-24)
5. **Play Financial features declaration.** Choose between "Support services > Other" and "My app doesn't provide any financial features" for a PFM and split-bill app; consider asking Play policy support. (STORE-01)
6. **Contact discovery.** Decide whether full address-book matching is worth the Play declaration cost, or stay picker-first. (android-22)
7. **BI-FAST Request for Payment.** BI says RFP (live since Dec 2024) can be used for split bills, with a Rp2.500 maximum payer fee and the Rp250 juta cap, but only BI-FAST participants can initiate it. Should a participant partnership be recorded as a future Level-3 alternative to Flip? (bi-fast-fee-limit)
8. **Bank code source.** Decide whether to request an authoritative list from BI or accept bank-published tables with a verification date per row. (bank-codes-source)

### Legal (Indonesian counsel)

1. **PP 33/2026.** Obtain the official text (LN 2026 No. 88), confirm the enactment date (15 or 16 July 2026) and the 16 Jan 2027 start date, and extract its DPIA, DPO, breach-notice format and cross-border-transfer mechanisms. (LEG-02)
2. **PDP agency.** Has a Perpres establishing the Badan/Lembaga PDP been issued? Until then, confirm from a primary source who receives Pasal 46 breach notices (reportedly Komdigi's Ditjen Pengawasan Ruang Digital). (LEG-03)
3. **Permenkomdigi 9/2026 (urgent).** Obtain the Berita Negara number and confirm whether it is in force. If it is, the Pasal 62 self-assessment deadline (about 6 Jun 2026) has passed. Confirm whether an 18+ finance app must still file. (LEG-04)
4. **Contracting age.** Should Finly apply a contracting-capacity age other than 18 (for example KUHPerdata Pasal 330, age 21 unless married) for terms-of-service validity? (LEG-04)
5. **Cross-border transfers.** Which Pasal 56 (and PP 33/2026) transfer basis can Finly rely on for US processors such as Postmark, SendGrid, Twilio, Meta and Google Firebase, and for the Expo push service? The Komdigi release on a trade agreement as a transfer mechanism could not be fetched (403), and the location of Expo's push servers is unknown. (INF-03, MOB-20)
6. **Analytics residency.** Do UU PDP or OJK rules restrict pseudonymous analytics data leaving Indonesia? (S4-23)
7. **OJK and BI scope.** Get a written legal opinion (or an OJK or BI consultation) that a non-custodial PFM and split-bill app with a Flip Level 1 handoff is outside ITSK, PAJK, PKA and PJP licensing, and decide which future features trigger re-assessment. Confirm that PBI 22/23/PBI/2020 has no later amendment affecting Pasal 12. (LEG-06, LEG-07)
8. **Licences in the dependency register.** Check the licence embedded in the official `unleashorg/unleash-server` Docker image (the v8.0.0 release notes say Apache 2.0; a PR #12086 review comment says AGPL-v3), and resolve `@dariyd/react-native-document-scanner` (npm says MIT, the repo `LICENSE` is Apache-2.0) if it is ever used. (S4-24, MOB-14)
9. **Flip brand use.** Review Flip's image-only brand guideline PDF from `flip.id/en/media-kit` for third-party use of the Flip logo on a "Buka Flip" button, or get Flip's approval. (brand-guidelines)

### Flip partnership

1. **Minta Uang.** Is it still offered after its help articles were removed? What is its link domain and path format? Can a non-Flip payer use a Minta Uang link? (flip-minta-uang-feature, flip-minta-uang-domain)
2. **Universal links and pre-fill.** May third parties open the flip.id universal-link paths in Flip's apple-app-site-association (for example `/kirim`, `/home`, `/receive-money`, `/split-payment`, `/me/*`)? Is any pre-fill of bank, account or amount planned? The answer decides whether "Buka Flip" on iOS always uses the App Store link. (flip-deeplink, flip-ios-appstore-id)
3. **Flip for Business.** Can Bank Account Inquiry be used on its own, without disbursement volume, for a "Nama terverifikasi" badge? What does each inquiry cost? Is a signed agreement or PKS needed beyond KYB and UAT? Would Finly's use case pass KYB? (flip-business-onboarding)

### Engineering

Decisions and ADRs:

1. **Expo SDK 58.** Start on SDK 57 and upgrade after SDK 58 goes stable (it waits on React Native 0.88 final; rc.3 was published 2026-09-28). The beta notes state no new Android or iOS minimums. Apple has not announced when Xcode 27 or the iOS 27 SDK becomes mandatory, and EAS Xcode 27 images are "coming soon". (MOB-01, MOB-03, MOB-06)
2. **Drizzle 0.45.x or 1.0 RC** for both API and mobile. No GA date was found. The npm peer range does not tie v1 to SDK 58, but the v1 expo migrator is untested against expo-sqlite 57.x, and the 0.x docs need to be located. (MOB-10, S4-14)
3. **QRIS validation scope.** Record whether Finly validates EMVCo structure only, permanently, or seeks QRIS-specific rules through a licensed PJP partner. (qris-standard-basis)
4. **"Buka Flip" on iOS.** Record whether it always goes to `https://apps.apple.com/app/id1439301290` or tries a flip.id universal link after Flip allows it. (flip-ios-appstore-id)
5. **Sentry v11.** Adopt v11 with an explicit restrictive `dataCollection`, or pin 10.75.x until reviewed. `@sentry/react-native` 8.x is still on the v10 core. (S4-22)
6. **Biometrics.** Decide whether `expo-secure-store` `requireAuthentication` is enough for F9's Class 3 requirement or a native Keystore-bound BiometricPrompt module is needed. (MOB-15, android-18)
7. **ElastiCache layout.** One node-based Valkey cluster with `noeviction` for both queue and cache, or separate queue and cache clusters. Check the cost of Multi-AZ node-based clusters in `ap-southeast-3`. (INF-04)

Spikes and checks:

8. **OpenAPI 3.1.** Does `@nestjs/swagger` 12 with `setOpenAPIVersion('3.1.0')` and an explicit zod-openapi `standardSchemaConverter` (`openapiVersion: '3.1.0'`) produce a valid 3.1 document? Add a CI validator. (S4-11)
9. **openapi-typescript with TypeScript 6.** It declares peer `typescript ^5.x`; confirm it runs with TypeScript 6.0.x (TypeScript 7 has no JS API) before choosing it. (S4-18)
10. **Hermes Intl.** Which FormatJS polyfills (PluralRules, Locale, RelativeTimeFormat, ListFormat) are still needed on Hermes V1, and is BigInt available for `dinero.js/bigint`? Can JSC still be selected on SDK 57? (S4-09, MOB-19)
11. **App Intents in pods.** Does Xcode's App Intents metadata extraction pick up intents compiled into CocoaPods static libraries? Apple documents only frameworks via `AppIntentsPackage` (iOS 17+). (MOB-12)
12. **16 KB alignment.** Are third-party `.so` files (SQLCipher, Nitro, scanner SDKs) 16 KB-aligned under React Native 0.86 with NDK 27.1? Add the CI check before 2027-02-01. (MOB-05)
13. **expo-share-extension on SDK 57.** Its README table stops at SDK 54. Low priority, since `@bacons/apple-targets` is the recommendation. (MOB-13)
14. **Python 3.14 wheels.** Do the OCR and ML dependencies publish wheels for Python 3.14? (S4-20)
15. **Next.js security release.** Review the contents of 16.3.7 and 15.5.27 (nine vulnerabilities) when they ship on 2026-09-30. (S4-05)
16. **socket.io 4.8.4.** `@nestjs/platform-socket.io` 12.1.1 pins 4.8.3; check whether 4.8.4 contains a security fix that needs a pnpm override. (S4-10)
17. **Nest CLI floor.** The migration guide says 22.22.3+, 24.15+ or 26+, while `@nestjs/cli` 12.0.8's engines field says `>= 20.11`. Make sure CI and dev images meet the documented floor. (S4-10)
18. **Managed Redis 8 in Jakarta.** Not checked (for example Redis Cloud or Memorystore for Redis 8). Low priority, since Valkey is recommended. (S4-16)
19. **Cloud versions.** Confirm the exact RDS PostgreSQL and ElastiCache Valkey versions creatable in `ap-southeast-3`, and the Cloud SQL PostgreSQL versions in `asia-southeast2`. (INF-01, INF-02)
20. **Inbound email vendors.** Where does Cloudflare Email Routing process mail and does it keep a copy? Can Postmark inbound retention go below 7 days? Not blocking if SES Jakarta is chosen. (INF-03)
21. **OTP vendors.** WhatsApp template limits (maximum code length, URL, media and emoji rules) are not documented. Build a shortlist of BSPs or OTP vendors with in-country processing, pending due diligence on OTP.ID, Twilio and others. (OTP-01, OTP-02)
22. **Play Integrity quota.** How long does a quota increase take, and what size should Finly request before launch (default 10,000 requests/day)? (android-15)
23. **Vision OCR for Indonesian.** Does `RecognizeTextRequest` or `RecognizeDocumentsRequest` support `id-ID`? Check with `supportedRecognitionLanguages` on a device. (ios-07)

Device tests:

24. **iOS 27 Shortcuts.** Can the Notification and Screenshot triggers run without confirmation, and what input do they pass to a third-party App Intent? Does the Message trigger fire for Indonesian alphanumeric bank sender IDs and expose the body without asking? (ios-02)
25. **Share Extension memory.** Measure the ceiling on the oldest supported iPhone. (ios-04)
26. **Android OTP redaction.** Does Android 15+ OTP redaction hide fields Finly needs in Indonesian bank and e-wallet notifications (for example reference numbers or "kode" strings)? Test against the conformance corpus on Android 15, 16 and 17. (android-11)
27. **OEM background killing.** Check HyperOS, ColorOS/realme UI and Funtouch/OriginOS paths on devices popular in Indonesia, and whether NotificationListenerService binding survives Samsung "Sleeping apps" and "Put unused apps to sleep" on One UI 7/8. (android-19)
28. **OEM store installers.** Do GetApps, OPPO App Market, V-Appstore and Galaxy Store allowlist hard-restricted SMS permissions at install time? (android-24)
29. **Notification source packages.** From real opted-in samples, confirm which packages post GoPay (`com.gojek.gopay` or the Gojek app) and ShopeePay (`com.shopeepay.id` or `com.shopee.id`) transaction notifications, and whether BNI Mobile Banking (`src.com.bni`) and BSI Mobile (`com.bsm.activity2`) are being sunset in favour of wondr and BYOND. (pkg-gopay, pkg-shopeepay, pkg-bni, pkg-bsi)

### Resolved during verification

- `@bacons/apple-targets` licence: an MIT `LICENSE` exists in `packages/apple-targets`. (MOB-13)
- `@infinitered/react-native-mlkit-document-scanner` is Android-only. (MOB-14)
- Expo SDK 57 targets API 36, which meets Google Play's current rule. (MOB-04, android-23)
- Memorystore for Redis is available in `asia-southeast2`. (INF-02)
- The BI-FAST Rp250 juta limit applies to all services, with no "initial stage" qualifier in the current FAQ. (bi-fast-fee-limit)
- Gmail read scopes, including `gmail.metadata`, are Restricted. (EMAIL-02)
