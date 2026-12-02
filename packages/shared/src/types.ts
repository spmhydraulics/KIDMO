/**
 * Firestore data model shared by the parent app, child app and Cloud Functions.
 * All timestamps are epoch milliseconds (number) so every SDK reads them the same way.
 */

export interface ParentProfile {
  email: string;
  displayName?: string;
  /** FCM device tokens of the parent's phones. */
  pushTokens: string[];
  createdAt: number;
}

export interface Bedtime {
  enabled: boolean;
  /** "HH:MM", 24h, child's local time */
  start: string;
  /** "HH:MM", may be earlier than start (crosses midnight) */
  end: string;
}

export interface ChildRules {
  /** Android package names that are always blocked. */
  blockedApps: string[];
  /** Per-app daily limit in minutes, keyed by package name. */
  dailyLimits: Record<string, number>;
  /** Limit for all apps together (minutes/day), or null for none. */
  totalDailyLimitMinutes: number | null;
  bedtime: Bedtime;
  /** Apps usable even at bedtime / after the total limit (e.g. phone, maps). */
  alwaysAllowedApps: string[];
  /** Extra blocked domains (suffix match, e.g. "tiktok.com"). */
  blockedDomains: string[];
  /** "family" = forward DNS to Cloudflare for Families (blocks adult + malware). */
  webFilter: 'family' | 'off';
}

export interface PermissionStatus {
  location: boolean;
  backgroundLocation: boolean;
  usageAccess: boolean;
  accessibility: boolean;
  vpn: boolean;
  batteryUnrestricted: boolean;
}

export interface ChildDeviceStatus {
  lastSeen: number;
  battery: number | null;
  appVersion: string;
  permissions: PermissionStatus;
  /** true when every protection is on; a false transition alerts the parent. */
  protectionOk: boolean;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface LastLocation extends LatLng {
  accuracy: number | null;
  ts: number;
}

export interface Child {
  parentUid: string;
  name: string;
  /** Firebase uid of the paired child phone, null until paired. */
  deviceUid: string | null;
  createdAt: number;
  rules: ChildRules;
  status?: ChildDeviceStatus;
  /** Written by Cloud Functions from phone locations. */
  lastLocation?: LastLocation;
  /** Written by Cloud Functions from the GPS tracker. */
  trackerLocation?: LastLocation & { battery: number | null; trackerId: string };
  /** Server-only: when the last "phone offline" alert was sent. */
  offlineAlertedAt?: number;
}

export type LocationSource = 'phone' | 'tracker';

export interface LocationPoint extends LatLng {
  accuracy: number | null;
  ts: number;
  source: LocationSource;
  battery?: number | null;
  speedKmh?: number | null;
}

export type PlaceKind = 'safe' | 'unsafe';

export interface Place extends LatLng {
  name: string;
  /** meters */
  radius: number;
  kind: PlaceKind;
  notifyEnter: boolean;
  notifyExit: boolean;
}

export type AlertType =
  | 'place_enter'
  | 'place_exit'
  | 'protection_off'
  | 'sos'
  | 'device_offline'
  | 'tracker_low_battery';

export interface Alert {
  type: AlertType;
  title: string;
  message: string;
  ts: number;
  read: boolean;
  placeId?: string;
  source?: LocationSource;
  location?: LatLng;
}

export interface AppUsage {
  label: string;
  minutes: number;
}

export interface DailyUsage {
  /** YYYY-MM-DD in the child's local time */
  date: string;
  apps: Record<string, AppUsage>;
  totalMinutes: number;
  updatedAt: number;
}

export interface InstalledApp {
  packageName: string;
  label: string;
  isSystem: boolean;
}

export interface InstalledAppsDoc {
  apps: InstalledApp[];
  updatedAt: number;
}

/**
 * A website the child's device looked up through the filter.
 * Domain only — HTTPS hides full URLs and search terms.
 */
export interface WebVisit {
  domain: string;
  /** DNS lookups seen for this domain (rough "how often"). */
  count: number;
  lastTs: number;
  blocked: boolean;
}

export interface WebHistoryDoc {
  /** Most recent first, capped. */
  sites: WebVisit[];
  updatedAt: number;
}

export interface Pairing {
  parentUid: string;
  childId: string;
  expiresAt: number;
  claimedBy: string | null;
}

export interface Tracker {
  parentUid: string;
  childId: string;
  name: string;
  createdAt: number;
}

/** Server-only: which places a source is currently inside. */
export interface GeoState {
  phone: Record<string, boolean>;
  tracker: Record<string, boolean>;
}
