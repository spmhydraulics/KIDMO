import fs from 'node:fs';
import path from 'node:path';
import type { ExpoConfig } from 'expo/config';

// google-services.json is only needed for push notifications (FCM).
// On EAS cloud builds it arrives as the GOOGLE_SERVICES_JSON file secret (a path);
// locally we look for the file next to this config.
const localGoogleServices = path.join(__dirname, 'google-services.json');
const googleServicesFile =
  process.env.GOOGLE_SERVICES_JSON && fs.existsSync(process.env.GOOGLE_SERVICES_JSON)
    ? process.env.GOOGLE_SERVICES_JSON
    : fs.existsSync(localGoogleServices)
      ? './google-services.json'
      : undefined;

const config: ExpoConfig = {
  name: 'KIDMO Parent',
  slug: 'kidmo-parent',
  owner: 'anand-pandey',
  scheme: 'kidmoparent',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: 'com.kidmo.parent',
    googleServicesFile,
    config: {
      googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY ?? '' },
    },
    permissions: ['POST_NOTIFICATIONS'],
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    ['expo-notifications', { color: '#4F46E5' }],
  ],
  experiments: { typedRoutes: false },
  extra: { eas: { projectId: '37b0f6a8-5885-49b3-bc85-6f6bac786116' } },
};

export default config;
