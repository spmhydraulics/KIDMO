package expo.modules.kidmodevice

import android.app.admin.DevicePolicyManager
import android.content.Context
import android.os.Build
import android.os.UserManager

/** Thin wrapper over DevicePolicyManager for the lockdown features. */
object DeviceOwner {
  private fun dpm(context: Context) =
    context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

  fun isDeviceOwner(context: Context): Boolean =
    dpm(context).isDeviceOwnerApp(context.packageName)

  fun isAdminActive(context: Context): Boolean =
    dpm(context).isAdminActive(KidmoDeviceAdminReceiver.component(context))

  /**
   * Turns on every lockdown available to a Device Owner:
   * block uninstall of this app, block factory reset, safe boot and adding users.
   * No-op (returns false) if the app isn't the Device Owner.
   */
  fun applyLockdown(context: Context): Boolean {
    val dpm = dpm(context)
    if (!dpm.isDeviceOwnerApp(context.packageName)) return false
    val admin = KidmoDeviceAdminReceiver.component(context)
    runCatching { dpm.setUninstallBlocked(admin, context.packageName, true) }
    for (r in RESTRICTIONS) runCatching { dpm.addUserRestriction(admin, r) }
    return true
  }

  /** Removes the lockdown so the app can be uninstalled again (parent-initiated). */
  fun removeLockdown(context: Context): Boolean {
    val dpm = dpm(context)
    if (!dpm.isDeviceOwnerApp(context.packageName)) return false
    val admin = KidmoDeviceAdminReceiver.component(context)
    runCatching { dpm.setUninstallBlocked(admin, context.packageName, false) }
    for (r in RESTRICTIONS) runCatching { dpm.clearUserRestriction(admin, r) }
    return true
  }

  private val RESTRICTIONS: List<String>
    get() = buildList {
      add(UserManager.DISALLOW_FACTORY_RESET)
      add(UserManager.DISALLOW_SAFE_BOOT)
      add(UserManager.DISALLOW_ADD_USER)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) add(UserManager.DISALLOW_UNINSTALL_APPS)
    }
}
