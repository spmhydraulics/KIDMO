import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  evaluateApp,
  evaluateGeofences,
  haversineMeters,
  isDomainBlocked,
  isInBedtime,
  makePairingCode,
  normalizeDomain,
  normalizePairingCode,
  parseTraccarForward,
  shouldNotify,
  type ChildRules,
  type Place,
} from './index';

const at = (h: number, m = 0) => new Date(2026, 11, 2, h, m);

describe('haversineMeters', () => {
  it('is ~111 km per degree of latitude', () => {
    const d = haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeGreaterThan(111_000);
    expect(d).toBeLessThan(111_400);
  });
  it('is 0 for the same point', () => {
    expect(haversineMeters({ lat: 28.6, lng: 77.2 }, { lat: 28.6, lng: 77.2 })).toBe(0);
  });
});

describe('evaluateGeofences', () => {
  const school: Place = {
    name: 'School', lat: 28.6, lng: 77.2, radius: 100, kind: 'safe', notifyEnter: true, notifyExit: true,
  };
  const places = { school };
  // ~0.001 deg lat = ~111 m
  const inside = { lat: 28.6003, lng: 77.2, accuracy: 10 };
  const edge = { lat: 28.6010, lng: 77.2, accuracy: 10 }; // ~111 m: outside radius, within exit margin
  const far = { lat: 28.61, lng: 77.2, accuracy: 10 };

  it('enters when inside radius', () => {
    const r = evaluateGeofences({}, places, inside);
    expect(r.events).toEqual([{ placeId: 'school', type: 'enter' }]);
    expect(r.inside.school).toBe(true);
  });
  it('does not exit inside the hysteresis margin', () => {
    const r = evaluateGeofences({ school: true }, places, edge);
    expect(r.events).toEqual([]);
    expect(r.inside.school).toBe(true);
  });
  it('does not enter at the edge', () => {
    expect(evaluateGeofences({}, places, edge).events).toEqual([]);
  });
  it('exits when far away', () => {
    expect(evaluateGeofences({ school: true }, places, far).events).toEqual([
      { placeId: 'school', type: 'exit' },
    ]);
  });
  it('ignores inaccurate fixes', () => {
    const r = evaluateGeofences({ school: true }, places, { ...far, accuracy: 900 });
    expect(r.events).toEqual([]);
    expect(r.inside.school).toBe(true);
  });
  it('always notifies entering unsafe places', () => {
    expect(shouldNotify({ ...school, kind: 'unsafe', notifyEnter: false }, 'enter')).toBe(true);
    expect(shouldNotify({ ...school, notifyExit: false }, 'exit')).toBe(false);
  });
});

describe('rules', () => {
  const rules: ChildRules = {
    ...DEFAULT_RULES,
    blockedApps: ['com.bad'],
    dailyLimits: { 'com.game': 30 },
    totalDailyLimitMinutes: 120,
    bedtime: { enabled: true, start: '21:30', end: '07:00' },
    alwaysAllowedApps: ['com.maps'],
  };

  it('handles bedtime across midnight', () => {
    expect(isInBedtime(rules.bedtime, at(22))).toBe(true);
    expect(isInBedtime(rules.bedtime, at(3))).toBe(true);
    expect(isInBedtime(rules.bedtime, at(7))).toBe(false);
    expect(isInBedtime(rules.bedtime, at(12))).toBe(false);
    expect(isInBedtime({ enabled: true, start: '13:00', end: '15:00' }, at(14))).toBe(true);
  });

  it('evaluates in priority order', () => {
    expect(evaluateApp(rules, 'com.bad', {}, at(12))).toEqual({ blocked: true, reason: 'blocked' });
    expect(evaluateApp(rules, 'com.maps', { x: 500 }, at(23))).toEqual({ blocked: false });
    expect(evaluateApp(rules, 'com.game', {}, at(23)).reason).toBe('bedtime');
    expect(evaluateApp(rules, 'com.game', { 'com.game': 30 }, at(12)).reason).toBe('app_limit');
    expect(evaluateApp(rules, 'com.game', { 'com.game': 29 }, at(12)).blocked).toBe(false);
    expect(evaluateApp(rules, 'com.other', { a: 60, b: 60 }, at(12)).reason).toBe('total_limit');
  });

  it('matches domains by suffix', () => {
    expect(isDomainBlocked('m.tiktok.com', ['tiktok.com'])).toBe(true);
    expect(isDomainBlocked('tiktok.com.', ['tiktok.com'])).toBe(true);
    expect(isDomainBlocked('nottiktok.com', ['tiktok.com'])).toBe(false);
  });

  it('normalizes domains', () => {
    expect(normalizeDomain('https://www.TikTok.com/foo?x=1')).toBe('tiktok.com');
    expect(normalizeDomain('not a domain')).toBeNull();
  });
});

describe('pairing codes', () => {
  it('generates 6 unambiguous characters', () => {
    const c = makePairingCode();
    expect(c).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
  it('normalizes input', () => {
    expect(normalizePairingCode(' ab-c 12x ')).toBe('ABC12X');
  });
});

describe('parseTraccarForward', () => {
  it('parses a forwarded position', () => {
    const fix = parseTraccarForward({
      position: {
        latitude: 28.61, longitude: 77.21, fixTime: '2026-12-02T10:00:00.000+00:00',
        speed: 10, accuracy: 0, valid: true, attributes: { batteryLevel: 42 },
      },
      device: { uniqueId: '864512345678901', name: 'Backpack' },
    });
    expect(fix).toMatchObject({
      uniqueId: '864512345678901', lat: 28.61, lng: 77.21, battery: 42, speedKmh: 18.5, accuracy: null,
      ts: Date.parse('2026-12-02T10:00:00Z'),
    });
  });
  it('rejects junk and null island', () => {
    expect(parseTraccarForward({})).toBeNull();
    expect(parseTraccarForward({ position: { latitude: 0, longitude: 0 }, device: { uniqueId: '1' } })).toBeNull();
  });
});
