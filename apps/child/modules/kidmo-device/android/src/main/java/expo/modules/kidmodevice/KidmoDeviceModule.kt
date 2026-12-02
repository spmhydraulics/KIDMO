package expo.modules.kidmodevice

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.net.VpnService
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KidmoDeviceModule : Module() {
  private var vpnPromise: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("KidmoDevice")

    // --- Screen time -------------------------------------------------------
    Function("hasUsageAccess") { UsageHelper.hasAccess(context) }

    Function("openUsageAccessSettings") {
      openSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
    }

    Function("getUsage") { startMs: Double, endMs: Double ->
      UsageHelper.usageList(context, startMs.toLong(), endMs.toLong())
    }

    Function("getInstalledApps") { UsageHelper.installedApps(context) }

    // --- App blocking (accessibility) -----------------------------------------
    Function("isAccessibilityEnabled") { isAccessibilityEnabled(context) }

    Function("openAccessibilitySettings") {
      openSettings(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
    }

    Function("setRules") { json: String -> RulesStore.save(context, json) }

    // --- Battery -------------------------------------------------------------
    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("requestIgnoreBatteryOptimizations") {
      openSettings(
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${context.packageName}")),
      )
    }

    // --- Web filter (VPN) ----------------------------------------------------
    AsyncFunction("prepareVpn") { promise: Promise ->
      val consent = VpnService.prepare(context)
      val activity = appContext.currentActivity
      if (consent == null) {
        promise.resolve(true)
      } else if (activity == null) {
        promise.resolve(false)
      } else {
        vpnPromise?.resolve(false)
        vpnPromise = promise
        activity.startActivityForResult(consent, VPN_REQUEST_CODE)
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == VPN_REQUEST_CODE) {
        vpnPromise?.resolve(payload.resultCode == Activity.RESULT_OK)
        vpnPromise = null
      }
    }

    Function("startVpn") {
      RulesStore.setVpnWanted(context, true)
      context.startService(Intent(context, DnsVpnService::class.java))
      Unit
    }

    Function("stopVpn") {
      RulesStore.setVpnWanted(context, false)
      DnsVpnService.instance?.let {
        it.shutdown()
        it.stopSelf()
      }
    }

    Function("isVpnRunning") { DnsVpnService.running }

    // --- Website history -----------------------------------------------------
    Function("getRecentDomains") { DomainLog.recent(context) }
    Function("clearDomains") { DomainLog.clear(context) }

    // --- Device Owner lockdown ----------------------------------------------
    Function("isDeviceOwner") { DeviceOwner.isDeviceOwner(context) }
    Function("applyLockdown") { DeviceOwner.applyLockdown(context) }
    Function("removeLockdown") { DeviceOwner.removeLockdown(context) }
  }

  private fun openSettings(intent: Intent) {
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(intent)
    } catch (e: Exception) {
      context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun isAccessibilityEnabled(ctx: Context): Boolean {
    val enabled = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
    val full = "${ctx.packageName}/${GuardAccessibilityService::class.java.name}"
    val short = "${ctx.packageName}/.${GuardAccessibilityService::class.java.simpleName}"
    return enabled.split(':').any { it.equals(full, ignoreCase = true) || it.equals(short, ignoreCase = true) }
  }

  companion object {
    private const val VPN_REQUEST_CODE = 0x4B44 // "KD"
  }
}
