import type { Bedtime, ChildRules } from './types';

/**
 * Rule evaluation. NOTE: the same logic is mirrored in Kotlin in
 * apps/child/modules/kidmo-device/android/.../RulesStore.kt, which is what
 * actually enforces it on the phone. Change both together.
 */

export const DEFAULT_RULES: ChildRules = {
  blockedApps: [],
  dailyLimits: {},
  totalDailyLimitMinutes: null,
  bedtime: { enabled: false, start: '21:30', end: '07:00' },
  alwaysAllowedApps: [],
  blockedDomains: [],
  webFilter: 'family',
};

export function parseHHMM(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Invalid time "${s}", expected HH:MM`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Invalid time "${s}"`);
  return h * 60 + min;
}

export function isValidHHMM(s: string): boolean {
  try {
    parseHHMM(s);
    return true;
  } catch {
    return false;
  }
}

/** True if `now` (local time) is inside the bedtime window. Handles windows across midnight. */
export function isInBedtime(bedtime: Bedtime, now: Date): boolean {
  if (!bedtime.enabled) return false;
  const start = parseHHMM(bedtime.start);
  const end = parseHHMM(bedtime.end);
  const cur = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

export type BlockReason = 'blocked' | 'app_limit' | 'total_limit' | 'bedtime';

export interface AppDecision {
  blocked: boolean;
  reason?: BlockReason;
}

/**
 * Decide whether `pkg` may be used right now.
 * @param usageMinutes today's minutes per package
 */
export function evaluateApp(
  rules: ChildRules,
  pkg: string,
  usageMinutes: Record<string, number>,
  now: Date,
): AppDecision {
  if (rules.blockedApps.includes(pkg)) return { blocked: true, reason: 'blocked' };
  if (rules.alwaysAllowedApps.includes(pkg)) return { blocked: false };
  if (isInBedtime(rules.bedtime, now)) return { blocked: true, reason: 'bedtime' };

  const limit = rules.dailyLimits[pkg];
  if (limit != null && (usageMinutes[pkg] ?? 0) >= limit) {
    return { blocked: true, reason: 'app_limit' };
  }
  if (rules.totalDailyLimitMinutes != null) {
    const total = Object.values(usageMinutes).reduce((a, b) => a + b, 0);
    if (total >= rules.totalDailyLimitMinutes) return { blocked: true, reason: 'total_limit' };
  }
  return { blocked: false };
}

/** Normalize user input like "https://www.TikTok.com/foo" -> "tiktok.com". */
export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '').replace(/\.$/, '');
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(s)) return null;
  return s;
}

/** Suffix match: "tiktok.com" blocks "tiktok.com" and "m.tiktok.com" but not "nottiktok.com". */
export function isDomainBlocked(domain: string, blocked: string[]): boolean {
  const d = domain.toLowerCase().replace(/\.$/, '');
  return blocked.some((b) => d === b || d.endsWith('.' + b));
}

/** Domains to block together when the parent blocks a known social app. */
export const APP_DOMAIN_PRESETS: Record<string, { label: string; domains: string[] }> = {
  'com.zhiliaoapp.musically': { label: 'TikTok', domains: ['tiktok.com', 'tiktokv.com', 'tiktokcdn.com'] },
  'com.instagram.android': { label: 'Instagram', domains: ['instagram.com', 'cdninstagram.com'] },
  'com.snapchat.android': { label: 'Snapchat', domains: ['snapchat.com', 'sc-cdn.net'] },
  'com.facebook.katana': { label: 'Facebook', domains: ['facebook.com', 'fbcdn.net'] },
  'com.twitter.android': { label: 'X (Twitter)', domains: ['x.com', 'twitter.com', 'twimg.com'] },
  'com.discord': { label: 'Discord', domains: ['discord.com', 'discord.gg', 'discordapp.com'] },
  'com.reddit.frontpage': { label: 'Reddit', domains: ['reddit.com', 'redd.it', 'redditmedia.com'] },
  'com.google.android.youtube': { label: 'YouTube', domains: ['youtube.com', 'youtu.be', 'googlevideo.com'] },
};

export function formatMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
