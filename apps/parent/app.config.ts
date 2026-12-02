import fs from 'node:fs';
import path from 'node:path';
import type { ExpoConfig } from 'expo/config';

// google-services.json is only needed for push notifications (FCM).
const googleServicesFile = fs.existsSync(path.join(__dirname, 'google-services.json'))
  ? './google-services.json'
  : undefined;

const config: ExpoConfig = {
  name: 'KIDMO Parent',
  slug: 'kidmo-parent',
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
};

export default config;
