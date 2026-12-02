package expo.modules.kidmodevice

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.util.Log

/** Restarts the web filter after a reboot or app update (if it was on and consent is still granted). */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    if (!RulesStore.isVpnWanted(context) || VpnService.prepare(context) != null) return
    try {
      context.startService(Intent(context, DnsVpnService::class.java))
    } catch (e: Exception) {
      Log.w("KidmoBoot", "Could not restart VPN", e)
    }
  }
}
