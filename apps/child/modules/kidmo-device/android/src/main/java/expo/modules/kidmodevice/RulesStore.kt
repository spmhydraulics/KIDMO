package expo.modules.kidmodevice

import android.content.Context
import org.json.JSONObject
import java.util.Calendar

/**
 * Rules pushed from JS (ChildRules JSON) and persisted so enforcement keeps working
 * when the app is closed or offline.
 *
 * Mirrors packages/shared/src/rules.ts (evaluateApp / isInBedtime / isDomainBlocked).
 * Change both together.
 */
data class Rules(
  val blockedApps: Set<String> = emptySet(),
  val dailyLimits: Map<String, Int> = emptyMap(),
  val totalDailyLimitMinutes: Int? = null,
  val bedtimeEnabled: Boolean = false,
  val bedtimeStart: Int = 0,
  val bedtimeEnd: Int = 0,
  val alwaysAllowedApps: Set<String> = emptySet(),
  val blockedDomains: List<String> = emptyList(),
  val familyFilter: Boolean = false,
)

object RulesStore {
  private const val PREFS = "kidmo_rules"
  private const val KEY_RULES = "rules"
  private const val KEY_VPN_WANTED = "vpn_wanted"

  @Volatile private var cachedJson: String? = null
  @Volatile private var cached: Rules = Rules()

  fun save(context: Context, json: String) {
    parse(json) // validate before storing
    prefs(context).edit().putString(KEY_RULES, json).apply()
  }

  fun load(context: Context): Rules {
    val json = prefs(context).getString(KEY_RULES, null) ?: return Rules()
    if (json != cachedJson) {
      cached = try { parse(json) } catch (e: Exception) { Rules() }
      cachedJson = json
    }
    return cached
  }

  fun setVpnWanted(context: Context, wanted: Boolean) =
    prefs(context).edit().putBoolean(KEY_VPN_WANTED, wanted).apply()

  fun isVpnWanted(context: Context) = prefs(context).getBoolean(KEY_VPN_WANTED, false)

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun parse(json: String): Rules {
    val o = JSONObject(json)
    fun strings(key: String): List<String> {
      val arr = o.optJSONArray(key) ?: return emptyList()
      return (0 until arr.length()).map { arr.getString(it) }
    }
    val limits = mutableMapOf<String, Int>()
    o.optJSONObject("dailyLimits")?.let { l -> l.keys().forEach { k -> limits[k] = l.getInt(k) } }
    val bed = o.optJSONObject("bedtime")
    return Rules(
      blockedApps = strings("blockedApps").toSet(),
      dailyLimits = limits,
      totalDailyLimitMinutes = if (o.isNull("totalDailyLimitMinutes")) null else o.optInt("totalDailyLimitMinutes"),
      bedtimeEnabled = bed?.optBoolean("enabled") ?: false,
      bedtimeStart = parseHHMM(bed?.optString("start") ?: "00:00"),
      bedtimeEnd = parseHHMM(bed?.optString("end") ?: "00:00"),
      alwaysAllowedApps = strings("alwaysAllowedApps").toSet(),
      blockedDomains = strings("blockedDomains").map { it.lowercase().trimEnd('.') },
      familyFilter = o.optString("webFilter") == "family",
    )
  }

  private fun parseHHMM(s: String): Int {
    val parts = s.trim().split(":")
    if (parts.size != 2) return 0
    return (parts[0].toIntOrNull() ?: 0) * 60 + (parts[1].toIntOrNull() ?: 0)
  }

  fun isInBedtime(r: Rules, now: Calendar): Boolean {
    if (!r.bedtimeEnabled || r.bedtimeStart == r.bedtimeEnd) return false
    val cur = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE)
    return if (r.bedtimeStart < r.bedtimeEnd) cur >= r.bedtimeStart && cur < r.bedtimeEnd
    else cur >= r.bedtimeStart || cur < r.bedtimeEnd
  }

  /** @return block reason ("blocked" | "app_limit" | "total_limit" | "bedtime") or null if allowed. */
  fun evaluate(r: Rules, pkg: String, usageMinutes: Map<String, Double>, now: Calendar): String? {
    if (pkg in r.blockedApps) return "blocked"
    if (pkg in r.alwaysAllowedApps) return null
    if (isInBedtime(r, now)) return "bedtime"
    val limit = r.dailyLimits[pkg]
    if (limit != null && (usageMinutes[pkg] ?: 0.0) >= limit) return "app_limit"
    val total = r.totalDailyLimitMinutes
    if (total != null && usageMinutes.values.sum() >= total) return "total_limit"
    return null
  }

  fun isDomainBlocked(r: Rules, domain: String): Boolean {
    val d = domain.lowercase().trimEnd('.')
    return r.blockedDomains.any { d == it || d.endsWith(".$it") }
  }
}
