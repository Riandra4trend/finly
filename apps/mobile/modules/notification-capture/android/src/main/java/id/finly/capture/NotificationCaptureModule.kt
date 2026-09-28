package id.finly.capture

import android.app.ActivityManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JS API of notification capture (apps/mobile/modules/notification-capture/index.ts).
 * Verification deferred: needs the Android SDK and a JDK (README.md).
 */
class NotificationCaptureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FinlyNotificationCapture")

    Events(EVENT_CAPTURED, EVENT_LISTENER)

    OnCreate { CaptureBus.attach(this@NotificationCaptureModule) }

    OnDestroy { CaptureBus.detach(this@NotificationCaptureModule) }

    AsyncFunction("getStatus") {
      val store = CaptureStore.get(context)
      mapOf(
        "lowRamUnsupported" to isLowRamUnsupported(),
        "accessGranted" to isAccessGranted(),
        "listenerConnected" to CaptureListenerService.connected,
        "enabled" to store.enabled,
        "sdkInt" to Build.VERSION.SDK_INT,
        "manufacturer" to Build.MANUFACTURER,
        "brand" to Build.BRAND,
        "lastConnectedAt" to store.lastConnectedAt.toJsTime(),
        "lastDisconnectedAt" to store.lastDisconnectedAt.toJsTime(),
        "lastNotificationAt" to store.lastNotificationAt.toJsTime(),
        "lastSelfTestAt" to store.lastSelfTestAt.toJsTime(),
        "queueSize" to store.peek().size,
        "allowlistSize" to store.allowlist.size,
      )
    }

    // Consent switch: nothing is captured until the user agreed in the app.
    AsyncFunction("setEnabled") { enabled: Boolean ->
      val store = CaptureStore.get(context)
      store.enabled = enabled
      if (!enabled) store.clear()
    }

    // Verified Android packages from the server's source registry.
    AsyncFunction("setAllowlist") { packages: List<String> ->
      CaptureStore.get(context).allowlist = packages.filter { PACKAGE_NAME.matches(it) }.toSet()
    }

    AsyncFunction("openAccessSettings") {
      val component = ComponentName(context, CaptureListenerService::class.java)
      val intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component.flattenToString())
        } else {
          Intent(ACTION_NOTIFICATION_LISTENER_SETTINGS)
        }
      if (!start(intent)) start(Intent(ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    // The battery optimization list (no direct exemption request; fact android-19-oem-background-killing).
    AsyncFunction("openBatterySettings") {
      if (!start(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) openAppDetails()
    }

    AsyncFunction("openAppSettings") { openAppDetails() }

    // Asks the system to bind the listener again (API 24+). False without access.
    AsyncFunction("requestRebind") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !isAccessGranted()) return@AsyncFunction false
      try {
        android.service.notification.NotificationListenerService.requestRebind(ComponentName(context, CaptureListenerService::class.java))
        true
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("postSelfTest") { channelName: String, title: String, text: String ->
      SelfTest.post(context, channelName, title, text)
    }

    AsyncFunction("peekQueue") {
      CaptureStore.get(context).peek().map { it.toMap() }
    }

    AsyncFunction("ackQueue") { ids: List<String> ->
      CaptureStore.get(context).ack(ids.toSet())
    }
  }

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  /** Listeners cannot be bound on low-RAM devices on Android 10 or lower (fact android-10-nls-lowram-rebind). */
  private fun isLowRamUnsupported(): Boolean {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return am.isLowRamDevice && Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q
  }

  private fun isAccessGranted(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      return manager.isNotificationListenerAccessGranted(ComponentName(context, CaptureListenerService::class.java))
    }
    return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
  }

  private fun start(intent: Intent): Boolean {
    val activity = appContext.currentActivity
    return try {
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun openAppDetails() {
    start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
  }

  private fun Long.toJsTime(): Double? = if (this > 0L) this.toDouble() else null

  companion object {
    const val EVENT_CAPTURED = "onCapture"
    const val EVENT_LISTENER = "onListenerState"
    private const val ACTION_NOTIFICATION_LISTENER_SETTINGS = "android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"
    private val PACKAGE_NAME = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
  }
}
