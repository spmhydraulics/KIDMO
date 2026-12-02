import type { LatLng, Place } from './types';

const EARTH_RADIUS_M = 6_371_000;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface GeofenceEvent {
  placeId: string;
  type: 'enter' | 'exit';
}

export interface GeofenceResult {
  inside: Record<string, boolean>;
  events: GeofenceEvent[];
}

/** Ignore fixes worse than this; they cause false enter/exit alerts. */
export const MAX_USABLE_ACCURACY_M = 250;

/**
 * Compare a new location fix with the places the child was inside before.
 * Uses hysteresis so a fix jittering on the boundary doesn't spam alerts:
 * you enter at distance <= radius, but only exit beyond radius + margin.
 */
export function evaluateGeofences(
  previousInside: Record<string, boolean>,
  places: Record<string, Place>,
  point: LatLng & { accuracy?: number | null },
): GeofenceResult {
  const inside: Record<string, boolean> = {};
  const events: GeofenceEvent[] = [];
  const accuracy = point.accuracy ?? 0;

  if (accuracy > MAX_USABLE_ACCURACY_M) {
    // Too imprecise to decide anything: keep the old state for existing places.
    for (const id of Object.keys(places)) inside[id] = !!previousInside[id];
    return { inside, events };
  }

  const exitMargin = Math.max(25, Math.min(accuracy, 100));

  for (const [id, place] of Object.entries(places)) {
    const d = haversineMeters(point, place);
    const wasInside = !!previousInside[id];
    const isInside = wasInside ? d <= place.radius + exitMargin : d <= place.radius;
    inside[id] = isInside;
    if (isInside && !wasInside) events.push({ placeId: id, type: 'enter' });
    if (!isInside && wasInside) events.push({ placeId: id, type: 'exit' });
  }
  return { inside, events };
}

/** Whether a geofence event should notify the parent, given the place settings. */
export function shouldNotify(place: Place, type: 'enter' | 'exit'): boolean {
  if (place.kind === 'unsafe' && type === 'enter') return true; // always warn about unsafe places
  return type === 'enter' ? place.notifyEnter : place.notifyExit;
}

export function describeGeofenceEvent(
  childName: string,
  place: Place,
  type: 'enter' | 'exit',
): { title: string; message: string } {
  if (place.kind === 'unsafe' && type === 'enter') {
    return {
      title: `⚠️ ${childName} entered ${place.name}`,
      message: `${childName} is at a place you marked as unsafe: ${place.name}.`,
    };
  }
  const verb = type === 'enter' ? 'arrived at' : 'left';
  return {
    title: `${childName} ${verb} ${place.name}`,
    message: `${childName} ${verb} ${place.name}.`,
  };
}
