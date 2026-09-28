package id.finly.capture

import android.app.Notification
import android.content.ComponentName
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.UUID

/**
 * The notification listener (SPEC 3.2). It does as little as possible:
 * allowlist check, extract title and text, write to the local queue and tell
 * the app. Parsing and upload happen in the app (JS, @finly/parsers).
 *
 * Privacy rules:
 * - Packages outside the verified allowlist are dropped here, in memory. Their
 *   content is never logged, stored or transmitted.
 * - Nothing is captured until the user agreed to the in-app disclosure
 *   (store.enabled), even when Notification Access is granted.
 * - The app's own package is accepted only for the self-test notification,
 *   which carries a private marker extra.
 */
class CaptureListenerService : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    connected = true
    CaptureStore.get(this).lastConnectedAt = System.currentTimeMillis()
    CaptureBus.emitListenerState(true)
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    connected = false
    CaptureStore.get(this).lastDisconnectedAt = System.currentTimeMillis()
    CaptureBus.emitListenerState(false)
    // Ask to be bound again (API 24+; fails harmlessly when access was revoked).
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      try {
        NotificationListenerService.requestRebind(ComponentName(this, CaptureListenerService::class.java))
      } catch (_: Exception) {
        // Access revoked: the app shows the warning next time it opens.
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    try {
      handle(sbn)
    } catch (_: Exception) {
      // Never crash the listener and never log notification content.
    }
  }

  private fun handle(sbn: StatusBarNotification) {
    val packageName = sbn.packageName ?: return
    val notification = sbn.notification ?: return
    val extras = notification.extras ?: return
    val store = CaptureStore.get(this)

    val selfTest = packageName == this.packageName && extras.getBoolean(SelfTest.EXTRA_MARKER, false)
    if (!selfTest) {
      // Allowlist first: everything else stops here, in memory.
      if (!store.enabled || !store.isAllowed(packageName)) return
      // A group summary repeats its children.
      if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
    }

    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim()
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim()
    // Android 15+ can withhold sensitive content (fact android-11-sensitive-notifications):
    // whatever text is left is queued; the parsers tolerate missing fields.
    if (title.isNullOrEmpty() && text.isNullOrEmpty()) return

    val now = System.currentTimeMillis()
    val item =
      QueuedCapture(
        id = UUID.randomUUID().toString(),
        key = sbn.key ?: "",
        packageName = packageName,
        title = title?.take(300),
        text = text?.take(4000),
        postedAt = sbn.postTime,
        selfTest = selfTest,
      )
    if (selfTest) store.lastSelfTestAt = now else store.lastNotificationAt = now
    if (store.enqueue(item)) CaptureBus.emitCaptured(item.id, selfTest)
  }

  companion object {
    /** True while the system has this listener bound in the app process. */
    @Volatile
    @JvmStatic
    var connected: Boolean = false
      private set
  }
}
