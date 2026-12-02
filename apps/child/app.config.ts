import type { ExpoConfig } from 'expo/config';

// Discreet (not hidden) display name so the app doesn't stand out in the launcher.
// Change CHILD_APP_NAME if you prefer another low-key label. Must stay visible per
// store policy — this is not stealth, and on Android 10+ the icon can't be hidden.
const CHILD_APP_NAME = process.env.CHILD_APP_NAME || 'Device Health';

const config: ExpoConfig = {
  name: CHILD_APP_NAME,
  slug: 'kidmo-child',
  owner: 'anand-pandey',
  scheme: 'kidmochild',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  platforms: ['android'],
  android: {
    package: 'com.kidmo.child',
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'POST_NOTIFICATIONS',
      'RECEIVE_BOOT_COMPLETED',
      'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
      'CAMERA',
    ],
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-background-task',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission: 'KIDMO shares your location with your parent so they know you are safe.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    ['expo-camera', { cameraPermission: 'Used once to scan the pairing QR code from your parent’s phone.' }],
  ],
  experiments: { typedRoutes: false },
  extra: { eas: { projectId: '514a9992-e5d1-43aa-a214-2fd4adecbb94' } },
};

export default config;
