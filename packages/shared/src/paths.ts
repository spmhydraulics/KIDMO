/** Firestore collection / document paths. Keep in sync with firebase/firestore.rules. */
export const paths = {
  parent: (uid: string) => `parents/${uid}`,
  children: 'children',
  child: (childId: string) => `children/${childId}`,
  locations: (childId: string) => `children/${childId}/locations`,
  usage: (childId: string) => `children/${childId}/usage`,
  usageDay: (childId: string, date: string) => `children/${childId}/usage/${date}`,
  alerts: (childId: string) => `children/${childId}/alerts`,
  places: (childId: string) => `children/${childId}/places`,
  installedApps: (childId: string) => `children/${childId}/meta/installedApps`,
  webHistory: (childId: string) => `children/${childId}/meta/webHistory`,
  geoState: (childId: string) => `children/${childId}/meta/geoState`,
  pairings: 'pairings',
  pairing: (code: string) => `pairings/${code}`,
  trackers: 'trackers',
  tracker: (uniqueId: string) => `trackers/${uniqueId}`,
} as const;

/** How long location history is kept. */
export const LOCATION_RETENTION_DAYS = 30;
/** Max website domains kept in the rolling web-history doc. */
export const WEB_HISTORY_LIMIT = 200;
/** How long a pairing code stays valid. */
export const PAIRING_TTL_MS = 15 * 60 * 1000;
/** Pairing code alphabet without look-alike characters (0/O, 1/I/L). */
export const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 6;

export function makePairingCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) {
    code += PAIRING_ALPHABET[Math.floor(random() * PAIRING_ALPHABET.length)];
  }
  return code;
}

export function normalizePairingCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** YYYY-MM-DD for a date in local time. */
export function localDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
