package expo.modules.kidmodevice

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import java.util.Calendar

/**
 * Enforces blocked apps, daily limits and bedtime.
 * Only reads the package name of the foreground window (canRetrieveWindowContent=false),
 * never the screen content.
 */
class GuardAccessibilityService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())
  private var currentPkg: String? = null
  private var neverBlock: Set<String> = emptySet()
  private var homes: Set<String> = emptySet()
  private var neverBlockAt = 0L
  private var usageCache: Map<String, Double> = emptyMap()
  private var usageCacheAt = 0L

  private val tick = object : Runnable {
    override fun run() {
      // Re-check the open app so limits/bedtime kick in while it stays open.
      currentPkg?.let { check(it) }
      handler.postDelayed(this, CHECK_INTERVAL_MS)
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    running = true
    handler.postDelayed(tick, CHECK_INTERVAL_MS)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
    val pkg = event.packageName?.toString() ?: return
    // Keyboards / system UI popups fire window events too; don't treat them as "the open app".
    if (pkg in exempt()) {
      if (pkg in homes) currentPkg = null
      return
    }
    currentPkg = pkg
    check(pkg)
  }

  private fun exempt(): Set<String> {
    val now = System.currentTimeMillis()
    if (now - neverBlockAt > 10 * 60_000) {
      neverBlock = UsageHelper.neverBlock(this)
      homes = UsageHelper.homePackages(this)
      neverBlockAt = now
    }
    return neverBlock
  }

  private fun usage(): Map<String, Double> {
    val now = System.currentTimeMillis()
    if (now - usageCacheAt > USAGE_CACHE_MS) {
      val start = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
      }.timeInMillis
      usageCache = UsageHelper.minutesByPackage(this, start, now)
      usageCacheAt = now
    }
    return usageCache
  }

  private fun check(pkg: String) {
    if (pkg in exempt()) return
    val rules = RulesStore.load(this)
    val reason = RulesStore.evaluate(rules, pkg, usage(), Calendar.getInstance()) ?: return
    performGlobalAction(GLOBAL_ACTION_HOME)
    currentPkg = null
    BlockActivity.show(this, UsageHelper.label(this, pkg), reason)
  }

  override fun onInterrupt() {}

  override fun onDestroy() {
    running = false
    handler.removeCallbacks(tick)
    super.onDestroy()
  }

  companion object {
    @Volatile var running = false
    private const val CHECK_INTERVAL_MS = 30_000L
    private const val USAGE_CACHE_MS = 30_000L
  }
}
