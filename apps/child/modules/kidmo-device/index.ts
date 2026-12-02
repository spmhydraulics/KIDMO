import { requireOptionalNativeModule } from 'expo';

export interface UsageEntry {
  packageName: string;
  label: string;
  minutes: number;
}

export interface NativeInstalledApp {
  packageName: string;
  label: string;
  isSystem: boolean;
}

export interface RecentDomain {
  domain: string;
  count: number;
  lastTs: number;
  blocked: boolean;
}

interface KidmoDeviceNative {
  hasUsageAccess(): boolean;
  openUsageAccessSettings(): void;
  isAccessibilityEnabled(): boolean;
  openAccessibilitySettings(): void;
  isIgnoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): void;
  /** Shows Android's VPN consent dialog if needed. Resolves true when allowed. */
  prepareVpn(): Promise<boolean>;
  startVpn(): void;
  stopVpn(): void;
  isVpnRunning(): boolean;
  getUsage(startMs: number, endMs: number): UsageEntry[];
  getInstalledApps(): NativeInstalledApp[];
  /** Website domains looked up through the filter, most-recent first. */
  getRecentDomains(): RecentDomain[];
  clearDomains(): void;
  /** Rules JSON (ChildRules) used by the accessibility blocker and DNS filter. */
  setRules(json: string): void;
  /** True when provisioned as Device Owner (uninstall/factory-reset lockdown possible). */
  isDeviceOwner(): boolean;
  /** Blocks uninstall + factory reset. Returns false if not Device Owner. */
  applyLockdown(): boolean;
  removeLockdown(): boolean;
}

const native = requireOptionalNativeModule<KidmoDeviceNative>('KidmoDevice');

/** True when running in a dev build that includes the native module (not Expo Go). */
export const isAvailable = native != null;

const stub: KidmoDeviceNative = {
  hasUsageAccess: () => false,
  openUsageAccessSettings: () => {},
  isAccessibilityEnabled: () => false,
  openAccessibilitySettings: () => {},
  isIgnoringBatteryOptimizations: () => false,
  requestIgnoreBatteryOptimizations: () => {},
  prepareVpn: async () => false,
  startVpn: () => {},
  stopVpn: () => {},
  isVpnRunning: () => false,
  getUsage: () => [],
  getInstalledApps: () => [],
  getRecentDomains: () => [],
  clearDomains: () => {},
  setRules: () => {},
  isDeviceOwner: () => false,
  applyLockdown: () => false,
  removeLockdown: () => false,
};

export default native ?? stub;
