package expo.modules.kidmodevice

import android.app.admin.DeviceAdminReceiver
import android.content.ComponentName
import android.content.Context

/**
 * Device admin / owner receiver. Becomes Device Owner when provisioned once over USB:
 *   adb shell dpm set-device-owner com.kidmo.child/expo.modules.kidmodevice.KidmoDeviceAdminReceiver
 * As Device Owner the app can block its own uninstall and disable factory reset,
 * so the child can't remove protection. See docs/SETUP.md.
 */
class KidmoDeviceAdminReceiver : DeviceAdminReceiver() {
  companion object {
    fun component(context: Context) = ComponentName(context.applicationContext, KidmoDeviceAdminReceiver::class.java)
  }
}
