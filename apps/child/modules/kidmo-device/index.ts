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
  /** Rules JSON (ChildRules) used by the accessibility blocker and DNS filter. */
  setRules(json: string): void;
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
  setRules: () => {},
};

export default native ?? stub;
