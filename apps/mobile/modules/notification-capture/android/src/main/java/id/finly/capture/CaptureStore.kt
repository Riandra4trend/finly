package id.finly.capture

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Device-local state of notification capture: the consent switch, the verified
 * package allowlist (from the server's source registry), listener heartbeats and
 * a small queue of allowlisted notification texts waiting for the app to parse
 * and upload. Everything lives in app-private storage excluded from backups.
 *
 * Notifications from packages outside the allowlist never reach this class:
 * the listener drops them in memory first.
 */
internal class CaptureStore private constructor(context: Context) {
  private val prefs: SharedPreferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private val queueFile = File(context.noBackupFilesDir, QUEUE_FILE)

  /** The user agreed to the disclosure and turned capture on in the app. */
  var enabled: Boolean
    get() = prefs.getBoolean(KEY_ENABLED, false)
    set(value) = prefs.edit().putBoolean(KEY_ENABLED, value).apply()

  var allowlist: Set<String>
    get() = prefs.getStringSet(KEY_ALLOWLIST, emptySet())?.toSet() ?: emptySet()
    set(value) = prefs.edit().putStringSet(KEY_ALLOWLIST, HashSet(value)).apply()

  var lastConnectedAt: Long
    get() = prefs.getLong(KEY_CONNECTED_AT, 0L)
    set(value) = prefs.edit().putLong(KEY_CONNECTED_AT, value).apply()

  var lastDisconnectedAt: Long
    get() = prefs.getLong(KEY_DISCONNECTED_AT, 0L)
    set(value) = prefs.edit().putLong(KEY_DISCONNECTED_AT, value).apply()

  /** Last allowlisted notification (not the self-test). */
  var lastNotificationAt: Long
    get() = prefs.getLong(KEY_NOTIFICATION_AT, 0L)
    set(value) = prefs.edit().putLong(KEY_NOTIFICATION_AT, value).apply()

  var lastSelfTestAt: Long
    get() = prefs.getLong(KEY_SELF_TEST_AT, 0L)
    set(value) = prefs.edit().putLong(KEY_SELF_TEST_AT, value).apply()

  fun isAllowed(packageName: String): Boolean = allowlist.contains(packageName)

  /** Adds an item unless the same notification (key and content) is already queued. */
  @Synchronized
  fun enqueue(item: QueuedCapture): Boolean {
    val items = readQueue()
    if (items.any { it.key == item.key && it.title == item.title && it.text == item.text }) return false
    items.add(item)
    while (items.size > MAX_QUEUE) items.removeAt(0)
    writeQueue(items)
    return true
  }

  @Synchronized
  fun peek(): List<QueuedCapture> = readQueue()

  @Synchronized
  fun ack(ids: Set<String>) {
    writeQueue(readQueue().filterNot { ids.contains(it.id) }.toMutableList())
  }

  @Synchronized
  fun clear() {
    queueFile.delete()
  }

  private fun readQueue(): MutableList<QueuedCapture> {
    if (!queueFile.exists()) return mutableListOf()
    return try {
      val array = JSONArray(queueFile.readText())
      MutableList(array.length()) { i -> QueuedCapture.fromJson(array.getJSONObject(i)) }
    } catch (_: Exception) {
      // A corrupt queue is discarded rather than crashing the listener.
      mutableListOf()
    }
  }

  private fun writeQueue(items: List<QueuedCapture>) {
    if (items.isEmpty()) {
      queueFile.delete()
      return
    }
    val tmp = File(queueFile.path + ".tmp")
    tmp.writeText(JSONArray(items.map { it.toJson() }).toString())
    if (!tmp.renameTo(queueFile)) {
      queueFile.delete()
      tmp.renameTo(queueFile)
    }
  }

  companion object {
    private const val PREFS = "finly_notification_capture"
    private const val QUEUE_FILE = "finly_capture_queue.json"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_ALLOWLIST = "allowlist"
    private const val KEY_CONNECTED_AT = "last_connected_at"
    private const val KEY_DISCONNECTED_AT = "last_disconnected_at"
    private const val KEY_NOTIFICATION_AT = "last_notification_at"
    private const val KEY_SELF_TEST_AT = "last_self_test_at"
    /** Oldest items are dropped past this size (the app normally drains within minutes). */
    private const val MAX_QUEUE = 200

    @Volatile
    private var instance: CaptureStore? = null

    fun get(context: Context): CaptureStore =
      instance ?: synchronized(this) {
        instance ?: CaptureStore(context.applicationContext).also { instance = it }
      }
  }
}

/** One allowlisted notification waiting for the app. */
internal data class QueuedCapture(
  val id: String,
  val key: String,
  val packageName: String,
  val title: String?,
  val text: String?,
  val postedAt: Long,
  val selfTest: Boolean,
) {
  fun toJson(): JSONObject =
    JSONObject().apply {
      put("id", id)
      put("key", key)
      put("packageName", packageName)
      put("title", title ?: JSONObject.NULL)
      put("text", text ?: JSONObject.NULL)
      put("postedAt", postedAt)
      put("selfTest", selfTest)
    }

  fun toMap(): Map<String, Any?> =
    mapOf(
      "id" to id,
      "packageName" to packageName,
      "title" to title,
      "text" to text,
      "postedAt" to postedAt.toDouble(),
      "selfTest" to selfTest,
    )

  companion object {
    fun fromJson(o: JSONObject): QueuedCapture =
      QueuedCapture(
        id = o.getString("id"),
        key = o.optString("key", ""),
        packageName = o.getString("packageName"),
        title = if (o.isNull("title")) null else o.getString("title"),
        text = if (o.isNull("text")) null else o.getString("text"),
        postedAt = o.optLong("postedAt", 0L),
        selfTest = o.optBoolean("selfTest", false),
      )
  }
}
