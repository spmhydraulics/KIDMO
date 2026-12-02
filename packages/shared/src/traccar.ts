/**
 * Parsing of Traccar "position forwarding" JSON (traccar.xml: forward.enable/forward.url/forward.json).
 * Body shape: { "position": {...}, "device": {...} }
 * https://www.traccar.org/forward/
 */

export interface TraccarFix {
  uniqueId: string;
  deviceName: string | null;
  lat: number;
  lng: number;
  ts: number;
  accuracy: number | null;
  /** percent 0-100 if the tracker reports it */
  battery: number | null;
  speedKmh: number | null;
  valid: boolean;
}

const KNOTS_TO_KMH = 1.852;

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

export function parseTraccarForward(body: unknown): TraccarFix | null {
  if (!body || typeof body !== 'object') return null;
  const { position, device } = body as { position?: any; device?: any };
  if (!position || !device) return null;

  const uniqueId = typeof device.uniqueId === 'string' ? device.uniqueId.trim() : null;
  const lat = num(position.latitude);
  const lng = num(position.longitude);
  if (!uniqueId || lat == null || lng == null) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;

  const timeStr = position.fixTime ?? position.deviceTime ?? position.serverTime;
  const parsed = timeStr ? Date.parse(timeStr) : NaN;
  const ts = Number.isFinite(parsed) ? parsed : Date.now();

  const attrs = position.attributes ?? {};
  const battery = num(attrs.batteryLevel);
  const speed = num(position.speed);
  const accuracy = num(position.accuracy);

  return {
    uniqueId,
    deviceName: typeof device.name === 'string' ? device.name : null,
    lat,
    lng,
    ts,
    accuracy: accuracy && accuracy > 0 ? accuracy : null,
    battery: battery != null ? Math.max(0, Math.min(100, battery)) : null,
    speedKmh: speed != null ? Math.round(speed * KNOTS_TO_KMH * 10) / 10 : null,
    valid: position.valid !== false,
  };
}
