import * as Battery from 'expo-battery';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { addDoc, collection, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import {
  DEFAULT_RULES,
  WEB_HISTORY_LIMIT,
  localDateKey,
  paths,
  type Alert,
  type Child,
  type ChildDeviceStatus,
  type DailyUsage,
  type InstalledAppsDoc,
  type LocationPoint,
  type PermissionStatus,
  type WebHistoryDoc,
} from '@kidmo/shared';
import KidmoDevice from '../modules/kidmo-device';
import { db, ensureSignedIn } from './firebase';
import { LOCATION_TASK } from './location';
import { clearPairing, getNumber, getPairing, getString, setNumber, setString } from './storage';

const LAST_USAGE_DAY = 'kidmo.lastUsageDay';
const LAST_APPS_UPLOAD = 'kidmo.lastAppsUpload';
const LAST_LOCATION = 'kidmo.lastLocation';

/** Returns the paired childId, or null. */
export async function currentChildId(): Promise<string | null> {
  const pairing = await getPairing();
  if (!pairing) return null;
  return pairing.childId;
}

function isPermissionDenied(e: unknown) {
  return (e as { code?: string })?.code === 'permission-denied';
}

/** Called when Firestore says we no longer have access (parent unpaired / deleted the child). */
export async function handleUnpaired() {
  await clearPairing();
  KidmoDevice.setRules(JSON.stringify({ ...DEFAULT_RULES, webFilter: 'off' }));
  KidmoDevice.stopVpn();
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  }
}

export async function getPermissionStatus(): Promise<PermissionStatus> {
  const [fg, bg, started] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false),
  ]);
  return {
    location: fg.granted && started,
    backgroundLocation: bg.granted,
    usageAccess: KidmoDevice.hasUsageAccess(),
    accessibility: KidmoDevice.isAccessibilityEnabled(),
    vpn: KidmoDevice.isVpnRunning(),
    batteryUnrestricted: KidmoDevice.isIgnoringBatteryOptimizations(),
  };
}

export async function reportStatus(childId: string) {
  const permissions = await getPermissionStatus();
  const level = await Battery.getBatteryLevelAsync().catch(() => -1);
  const status: ChildDeviceStatus = {
    lastSeen: Date.now(),
    battery: level >= 0 ? Math.round(level * 100) : null,
    appVersion: Constants.expoConfig?.version ?? '0',
    permissions,
    protectionOk: Object.values(permissions).every(Boolean),
  };
  await updateDoc(doc(db, paths.child(childId)), { status });
}

/** Pulls the latest rules and hands them to the native blocker. Returns the child doc. */
export async function syncRules(childId: string): Promise<Child | null> {
  const snap = await getDoc(doc(db, paths.child(childId)));
  if (!snap.exists()) return null;
  const child = snap.data() as Child;
  applyRules(child);
  return child;
}

export function applyRules(child: Child) {
  KidmoDevice.setRules(JSON.stringify(child.rules ?? DEFAULT_RULES));
}

function dayBounds(dateKey: string): [number, number] {
  const [y, m, d] = dateKey.split('-').map(Number);
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()];
}

async function uploadUsageDay(childId: string, dateKey: string) {
  const [start, end] = dayBounds(dateKey);
  const entries = KidmoDevice.getUsage(start, Math.min(end, Date.now()));
  const apps: DailyUsage['apps'] = {};
  let total = 0;
  for (const e of entries) {
    if (e.minutes < 0.5) continue;
    // Dotted map keys are fine with setDoc (dots only mean nesting in update() field paths).
    apps[e.packageName] = { label: e.label, minutes: Math.round(e.minutes) };
    total += e.minutes;
  }
  const usage: DailyUsage = { date: dateKey, apps, totalMinutes: Math.round(total), updatedAt: Date.now() };
  await setDoc(doc(db, paths.usageDay(childId, dateKey)), usage);
}

/** Uploads today's usage, and finishes off the previous day if we haven't yet. */
export async function uploadUsage(childId: string) {
  if (!KidmoDevice.hasUsageAccess()) return;
  const today = localDateKey();
  const last = await getString(LAST_USAGE_DAY);
  if (last && last !== today) await uploadUsageDay(childId, last);
  await uploadUsageDay(childId, today);
  await setString(LAST_USAGE_DAY, today);
}

/** Installed app list for the parent's Blocking screen, at most twice a day. */
export async function uploadInstalledApps(childId: string, force = false) {
  const last = (await getNumber(LAST_APPS_UPLOAD)) ?? 0;
  if (!force && Date.now() - last < 12 * 3_600_000) return;
  const apps = KidmoDevice.getInstalledApps();
  if (!apps.length) return;
  const data: InstalledAppsDoc = { apps, updatedAt: Date.now() };
  await setDoc(doc(db, paths.installedApps(childId)), data);
  await setNumber(LAST_APPS_UPLOAD, Date.now());
}

/** Uploads the rolling list of visited website domains for the parent's web history. */
export async function uploadWebHistory(childId: string) {
  const domains = KidmoDevice.getRecentDomains();
  if (!domains.length) return;
  const sites = domains.slice(0, WEB_HISTORY_LIMIT).map((d) => ({
    domain: d.domain,
    count: d.count,
    lastTs: d.lastTs,
    blocked: d.blocked,
  }));
  const data: WebHistoryDoc = { sites, updatedAt: Date.now() };
  await setDoc(doc(db, paths.webHistory(childId)), data);
}

/** Writes a location unless it's a near-duplicate of the last one (saves battery and writes). */
export async function uploadLocation(childId: string, loc: Location.LocationObject) {
  const point: LocationPoint = {
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    accuracy: loc.coords.accuracy ?? null,
    ts: loc.timestamp,
    source: 'phone',
    speedKmh: loc.coords.speed != null && loc.coords.speed >= 0 ? Math.round(loc.coords.speed * 3.6) : null,
  };
  const prevRaw = await getString(LAST_LOCATION);
  if (prevRaw) {
    const prev = JSON.parse(prevRaw) as LocationPoint;
    const moved = Math.hypot((prev.lat - point.lat) * 111_000, (prev.lng - point.lng) * 111_000 * Math.cos((point.lat * Math.PI) / 180));
    if (moved < 30 && point.ts - prev.ts < 10 * 60_000) return;
  }
  await addDoc(collection(db, paths.locations(childId)), point);
  await setString(LAST_LOCATION, JSON.stringify(point));
}

export async function sendSos(childId: string, childName: string) {
  let location: Alert['location'];
  try {
    const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    location = { lat: l.coords.latitude, lng: l.coords.longitude };
  } catch {
    // Send without location rather than not at all.
  }
  const alert: Alert = {
    type: 'sos',
    title: `🆘 ${childName} needs help`,
    message: location ? `${childName} pressed SOS. Tap to see where.` : `${childName} pressed SOS (location unavailable).`,
    ts: Date.now(),
    read: false,
    ...(location ? { location } : {}),
  };
  await addDoc(collection(db, paths.alerts(childId)), alert);
}

/** Everything the periodic background task does. Safe to call any time. */
export async function runFullSync() {
  const childId = await currentChildId();
  if (!childId) return;
  await ensureSignedIn();
  try {
    await syncRules(childId);
    await Promise.allSettled([uploadUsage(childId), uploadInstalledApps(childId), uploadWebHistory(childId)]);
    await reportStatus(childId);
  } catch (e) {
    if (isPermissionDenied(e)) await handleUnpaired();
    else throw e;
  }
}

export { isPermissionDenied };
