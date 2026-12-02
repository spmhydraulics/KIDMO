import * as Location from 'expo-location';

export const LOCATION_TASK = 'kidmo-location';

/** Starts background location with a visible "KIDMO is active" notification. */
export async function startLocationTracking(): Promise<boolean> {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  if (!fg.granted || !bg.granted) return false;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return true;

  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 3 * 60_000,
    distanceInterval: 50,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: 'KIDMO is active',
      notificationBody: 'Sharing your location with your parent',
      notificationColor: '#4F46E5',
      killServiceOnDestroy: false,
    },
  });
  return true;
}

/** Walks the child through foreground then "Allow all the time" location permission. */
export async function requestLocationPermissions(): Promise<boolean> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return false;
  // On Android 11+ this opens system settings where the child picks "Allow all the time".
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.granted;
}
