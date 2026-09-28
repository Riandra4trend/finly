package id.finly.capture

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat

/**
 * Posts a local notification from the app itself so the user can see that the
 * listener is bound (F9 step 6). The private marker extra is the only way the
 * app's own package passes the listener.
 */
internal object SelfTest {
  const val EXTRA_MARKER = "id.finly.capture.SELF_TEST"
  private const val CHANNEL_ID = "finly_capture_self_test"
  private const val NOTIFICATION_ID = 0x46494e /* "FIN" */

  /** False when notifications are not allowed (Android 13+ runtime permission). */
  fun post(context: Context, channelName: String, title: String, text: String): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return false
    }
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (!manager.areNotificationsEnabled()) return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, channelName, NotificationManager.IMPORTANCE_DEFAULT))
    }
    val extras = Bundle().apply { putBoolean(EXTRA_MARKER, true) }
    val notification =
      NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(text)
        .setStyle(NotificationCompat.BigTextStyle().bigText(text))
        .addExtras(extras)
        .setAutoCancel(true)
        .setTimeoutAfter(60_000)
        .build()
    manager.notify(NOTIFICATION_ID, notification)
    return true
  }
}
