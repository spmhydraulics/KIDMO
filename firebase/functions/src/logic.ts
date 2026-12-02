/** Pure helpers used by the Cloud Functions (unit-tested without Firebase). */
import {
  describeGeofenceEvent,
  evaluateGeofences,
  shouldNotify,
  type Alert,
  type ChildDeviceStatus,
  type GeoState,
  type LocationPoint,
  type PermissionStatus,
  type Place,
} from '../../../packages/shared/src';

export const OFFLINE_AFTER_MS = 6 * 60 * 60 * 1000;
export const LOW_BATTERY_PCT = 15;

export function geofenceAlerts(
  childName: string,
  geoState: GeoState,
  places: Record<string, Place>,
  point: LocationPoint,
): { geoState: GeoState; alerts: Alert[] } {
  const prev = geoState[point.source] ?? {};
  const { inside, events } = evaluateGeofences(prev, places, point);
  const alerts: Alert[] = [];
  for (const ev of events) {
    const place = places[ev.placeId];
    if (!shouldNotify(place, ev.type)) continue;
    const label = point.source === 'tracker' ? `${childName}'s tracker` : childName;
    const { title, message } = describeGeofenceEvent(label, place, ev.type);
    alerts.push({
      type: ev.type === 'enter' ? 'place_enter' : 'place_exit',
      title,
      message,
      ts: point.ts,
      read: false,
      placeId: ev.placeId,
      source: point.source,
      location: { lat: point.lat, lng: point.lng },
    });
  }
  return { geoState: { ...geoState, [point.source]: inside }, alerts };
}

const PERMISSION_LABELS: Record<keyof PermissionStatus, string> = {
  location: 'location',
  backgroundLocation: 'background location',
  usageAccess: 'usage access',
  accessibility: 'app blocking (accessibility)',
  vpn: 'web filter (VPN)',
  batteryUnrestricted: 'battery optimization exemption',
};

/** Alert when protections go from all-on to something-off. */
export function protectionAlert(
  childName: string,
  before: ChildDeviceStatus | undefined,
  after: ChildDeviceStatus | undefined,
): Alert | null {
  // Only on a true -> false transition, so the setup phase doesn't alert.
  if (!after || after.protectionOk || before?.protectionOk !== true) return null;
  const off = (Object.keys(PERMISSION_LABELS) as (keyof PermissionStatus)[])
    .filter((k) => after.permissions && after.permissions[k] === false)
    .map((k) => PERMISSION_LABELS[k]);
  return {
    type: 'protection_off',
    title: `Protection turned off on ${childName}'s phone`,
    message: off.length ? `Disabled: ${off.join(', ')}.` : 'A protection setting was disabled.',
    ts: after.lastSeen || Date.now(),
    read: false,
  };
}

export function lowBatteryAlert(
  childName: string,
  previousBattery: number | null | undefined,
  battery: number | null,
  ts: number,
): Alert | null {
  if (battery == null || battery >= LOW_BATTERY_PCT) return null;
  if (previousBattery != null && previousBattery < LOW_BATTERY_PCT) return null;
  return {
    type: 'tracker_low_battery',
    title: `${childName}'s GPS tracker battery is low`,
    message: `Tracker battery at ${Math.round(battery)}%. Please charge it.`,
    ts,
    read: false,
  };
}

export function needsOfflineAlert(
  lastSeen: number | undefined,
  offlineAlertedAt: number | undefined,
  now: number,
): boolean {
  if (!lastSeen || now - lastSeen < OFFLINE_AFTER_MS) return false;
  return !offlineAlertedAt || offlineAlertedAt < lastSeen;
}
