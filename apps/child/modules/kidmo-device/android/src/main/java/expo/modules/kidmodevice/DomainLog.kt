package expo.modules.kidmodevice

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Rolling log of website domains looked up through the filter (domain only — HTTPS
 * hides full URLs and search terms). Persisted so it survives the VPN restarting.
 */
object DomainLog {
  private const val PREFS = "kidmo_web"
  private const val KEY = "domains"
  private const val LIMIT = 200
  private const val MIN_WRITE_GAP_MS = 5_000L

  private val lock = Any()
  private val entries = LinkedHashMap<String, Entry>() // insertion order; most-recent moved to end
  private var loaded = false
  private var lastPersist = 0L

  private class Entry(var count: Int, var lastTs: Long, var blocked: Boolean)

  fun record(context: Context, domain: String, blocked: Boolean) {
    val d = domain.lowercase().trimEnd('.')
    if (d.isEmpty() || !d.contains('.')) return
    synchronized(lock) {
      ensureLoaded(context)
      val e = entries.remove(d)
      if (e != null) {
        e.count++
        e.lastTs = System.currentTimeMillis()
        e.blocked = blocked
        entries[d] = e
      } else {
        entries[d] = Entry(1, System.currentTimeMillis(), blocked)
        while (entries.size > LIMIT) entries.remove(entries.keys.first())
      }
      val now = System.currentTimeMillis()
      if (now - lastPersist > MIN_WRITE_GAP_MS) {
        persist(context)
        lastPersist = now
      }
    }
  }

  /** Most-recent first, as plain maps for the JS bridge. */
  fun recent(context: Context): List<Map<String, Any>> = synchronized(lock) {
    ensureLoaded(context)
    persist(context)
    entries.entries.reversed().map { (domain, e) ->
      mapOf("domain" to domain, "count" to e.count, "lastTs" to e.lastTs.toDouble(), "blocked" to e.blocked)
    }
  }

  fun clear(context: Context) = synchronized(lock) {
    entries.clear()
    prefs(context).edit().remove(KEY).apply()
  }

  private fun ensureLoaded(context: Context) {
    if (loaded) return
    loaded = true
    val raw = prefs(context).getString(KEY, null) ?: return
    try {
      val arr = JSONArray(raw)
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        entries[o.getString("d")] = Entry(o.optInt("c", 1), o.optLong("t"), o.optBoolean("b"))
      }
    } catch (e: Exception) {
      // start fresh on a corrupt log
    }
  }

  private fun persist(context: Context) {
    val arr = JSONArray()
    for ((domain, e) in entries) {
      arr.put(JSONObject().put("d", domain).put("c", e.count).put("t", e.lastTs).put("b", e.blocked))
    }
    prefs(context).edit().putString(KEY, arr.toString()).apply()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
