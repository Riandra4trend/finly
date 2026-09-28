package id.finly.capture

import androidx.core.os.bundleOf
import java.lang.ref.WeakReference

/**
 * Hands listener events to the JS module while the app runs. When the app is
 * not running the events are dropped; the queue keeps the items for the next
 * drain. Events carry ids only, never notification text.
 */
internal object CaptureBus {
  private var module: WeakReference<NotificationCaptureModule>? = null

  fun attach(m: NotificationCaptureModule) {
    module = WeakReference(m)
  }

  fun detach(m: NotificationCaptureModule) {
    if (module?.get() === m) module = null
  }

  fun emitCaptured(id: String, selfTest: Boolean) {
    try {
      module?.get()?.sendEvent(NotificationCaptureModule.EVENT_CAPTURED, bundleOf("id" to id, "selfTest" to selfTest))
    } catch (_: Exception) {
      // JS not ready: the item stays queued.
    }
  }

  fun emitListenerState(connected: Boolean) {
    try {
      module?.get()?.sendEvent(NotificationCaptureModule.EVENT_LISTENER, bundleOf("connected" to connected))
    } catch (_: Exception) {
      // JS not ready.
    }
  }
}
