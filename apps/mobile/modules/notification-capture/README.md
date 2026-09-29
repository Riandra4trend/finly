# Finly notification capture (Android)

A local Expo module with a `NotificationListenerService` for F1 automatic capture on Android (SPEC §3.2, F9 step 6).

**Verification deferred.** The build machine has no Android SDK or JDK, so this Kotlin code has not been compiled or run. The JS side is optional (`requireOptionalNativeModule`), so the app still runs on web, on iOS and in Expo Go without it.

## What it does

- `CaptureListenerService` receives posted notifications. It checks the package against the verified allowlist first; everything else is dropped in memory and never logged, stored or sent. Nothing is captured until the user agreed to the in-app disclosure (`setEnabled(true)`), even with Notification Access granted.
- For allowlisted packages it extracts the title and text (big text first) and writes them to a small queue in app-private storage (`noBackupFilesDir`, at most 200 items). It emits `onCapture` with the item id only.
- The app (JS) drains the queue with `peekQueue()`, parses each text on the device with `@finly/parsers`, uploads candidates to `POST /v1/captures:batch`, and then calls `ackQueue(ids)`. It drains on app start, on foreground, on every `onCapture` event while running, and every 60 s while open.
- `onListenerDisconnected` calls `requestRebind`; the app also calls `requestRebind()` when access is granted but the listener is not bound.
- `getStatus()` reports access, binding, the low-RAM Android 10-or-lower case (listeners are never bound there, so the app offers email forwarding), heartbeats and the queue size.
- Android 15+ may withhold sensitive (OTP) content from listeners; whatever text remains is queued and the parsers tolerate missing fields.
- `postSelfTest()` posts a notification from Finly itself with a private marker extra; only that notification passes the listener for the app's own package.
- The config plugin (`app.plugin.js`) adds the service (protected by `BIND_NOTIFICATION_LISTENER_SERVICE`, filter types alerting and silent) and `POST_NOTIFICATIONS`.

## Build and verify on a machine with the Android SDK (API 36) and JDK 17

```sh
pnpm install
cd apps/mobile
npx expo prebuild -p android --clean
cd android && ./gradlew assembleDebug        # compiles the module
cd .. && npx expo run:android                # installs a development build
# or: npx eas-cli@latest build --profile development --platform android
```

Then, on a device:

1. Akun → Pencatatan otomatis → Notifikasi bank (Android): read the disclosure, tap **Setuju**, open Notification Access and enable Finly.
2. Tap **Kirim notifikasi tes**: the status should show "Tes berhasil" within a few seconds.
3. With a DEMO source enabled in development, post a notification from an allowlisted package (or use `/capture/simulate`) and check the Review Inbox.
4. Revoke Notification Access in system settings, reopen the app: Beranda shows the warning.

Check the merged manifest: `apps/mobile/android/app/build/intermediates/merged_manifests/debug/AndroidManifest.xml` must contain the service once, with `android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"`.
