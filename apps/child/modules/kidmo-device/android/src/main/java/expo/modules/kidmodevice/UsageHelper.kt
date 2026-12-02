package expo.modules.kidmodevice

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.view.inputmethod.InputMethodManager
import android.telecom.TelecomManager

object UsageHelper {
  // UsageEvents.Event constants (numeric so they work on every API level).
  private const val ACTIVITY_RESUMED = 1   // == MOVE_TO_FOREGROUND
  private const val ACTIVITY_PAUSED = 2    // == MOVE_TO_BACKGROUND
  private const val ACTIVITY_STOPPED = 23
  private const val SCREEN_NON_INTERACTIVE = 16
  private const val DEVICE_SHUTDOWN = 26

  fun hasAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /**
   * Foreground minutes per package between start and end, computed from raw events
   * (more accurate than the aggregated UsageStats buckets).
   */
  fun minutesByPackage(context: Context, start: Long, end: Long): Map<String, Double> {
    if (!hasAccess(context) || end <= start) return emptyMap()
    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val events = usm.queryEvents(start, end) ?: return emptyMap()
    val ignored = ignoredPackages(context)

    val openSince = HashMap<String, Long>()      // "pkg/class" -> resumed at
    val totals = HashMap<String, Long>()          // pkg -> ms
    val e = UsageEvents.Event()

    fun close(key: String, at: Long) {
      val since = openSince.remove(key) ?: return
      val pkg = key.substringBefore('/')
      totals[pkg] = (totals[pkg] ?: 0L) + (at - since).coerceAtLeast(0L)
    }

    while (events.hasNextEvent()) {
      events.getNextEvent(e)
      val pkg = e.packageName ?: continue
      val key = "$pkg/${e.className}"
      when (e.eventType) {
        ACTIVITY_RESUMED -> if (pkg !in ignored) openSince.putIfAbsent(key, e.timeStamp)
        ACTIVITY_PAUSED, ACTIVITY_STOPPED -> close(key, e.timeStamp)
        SCREEN_NON_INTERACTIVE, DEVICE_SHUTDOWN -> openSince.keys.toList().forEach { close(it, e.timeStamp) }
      }
    }
    val now = minOf(end, System.currentTimeMillis())
    openSince.keys.toList().forEach { close(it, now) }

    return totals.mapValues { it.value / 60_000.0 }
  }

  fun usageList(context: Context, start: Long, end: Long): List<Map<String, Any>> =
    minutesByPackage(context, start, end)
      .filter { it.value > 0 }
      .map { (pkg, min) -> mapOf("packageName" to pkg, "label" to label(context, pkg), "minutes" to min) }
      .sortedByDescending { it["minutes"] as Double }

  fun installedApps(context: Context): List<Map<String, Any>> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(launcher, 0)
      .map { it.activityInfo.applicationInfo }
      .distinctBy { it.packageName }
      .filter { it.packageName != context.packageName }
      .map { info ->
        val system = (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0 &&
          (info.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0
        mapOf(
          "packageName" to info.packageName,
          "label" to pm.getApplicationLabel(info).toString(),
          "isSystem" to system,
        )
      }
      .sortedBy { (it["label"] as String).lowercase() }
  }

  fun label(context: Context, pkg: String): String = try {
    val pm = context.packageManager
    pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
  } catch (e: PackageManager.NameNotFoundException) {
    pkg
  }

  fun homePackages(context: Context): Set<String> {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    return context.packageManager.queryIntentActivities(home, 0).map { it.activityInfo.packageName }.toSet()
  }

  /** Launchers, keyboards and system UI: not counted as screen time, never blocked. */
  fun ignoredPackages(context: Context): Set<String> {
    val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
    val imes = imm.enabledInputMethodList.map { it.packageName }
    return homePackages(context) + imes + setOf("android", "com.android.systemui", context.packageName)
  }

  /** Packages that must always stay usable: calls, emergency, settings, this app. */
  fun neverBlock(context: Context): Set<String> {
    val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
    val dialer = try { telecom?.defaultDialerPackage } catch (e: SecurityException) { null }
    return ignoredPackages(context) + setOfNotNull(
      dialer,
      "com.android.phone",
      "com.android.server.telecom",
      "com.android.emergency",
      "com.google.android.dialer",
      "com.android.dialer",
      "com.android.settings",
    )
  }
}
