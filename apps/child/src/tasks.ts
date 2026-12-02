import * as BackgroundTask from 'expo-background-task';
import type * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { ensureSignedIn } from './firebase';
import { LOCATION_TASK, startLocationTracking } from './location';
import { currentChildId, handleUnpaired, isPermissionDenied, runFullSync, uploadLocation } from './sync';

export const SYNC_TASK = 'kidmo-sync';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const childId = await currentChildId();
  if (!childId) return;
  try {
    await ensureSignedIn();
    // Oldest first so the server sees them in order.
    const sorted = [...data.locations].sort((a, b) => a.timestamp - b.timestamp);
    for (const loc of sorted) await uploadLocation(childId, loc);
  } catch (e) {
    if (isPermissionDenied(e)) await handleUnpaired();
    else console.warn('location upload failed', e);
  }
});

TaskManager.defineTask(SYNC_TASK, async () => {
  try {
    // Re-start location if it stopped (e.g. after a reboot). May be refused by Android
    // in the background; then the parent sees "location off" until the app is opened.
    await startLocationTracking().catch(() => false);
    await runFullSync();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (e) {
    console.warn('sync failed', e);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Every ~15 minutes (Android's minimum): rules, usage, status heartbeat. */
export async function registerSyncTask() {
  const status = await BackgroundTask.getStatusAsync();
  if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
  if (!(await TaskManager.isTaskRegisteredAsync(SYNC_TASK))) {
    await BackgroundTask.registerTaskAsync(SYNC_TASK, { minimumInterval: 15 });
  }
  return true;
}
