import { describe, expect, it } from 'vitest';
import { geofenceAlerts, lowBatteryAlert, needsOfflineAlert, OFFLINE_AFTER_MS, protectionAlert } from './logic';
import type { ChildDeviceStatus, Place } from '../../../packages/shared/src';

const park: Place = { name: 'Old Mall', lat: 28.6, lng: 77.2, radius: 150, kind: 'unsafe', notifyEnter: false, notifyExit: false };
const school: Place = { name: 'School', lat: 28.7, lng: 77.2, radius: 150, kind: 'safe', notifyEnter: true, notifyExit: false };

describe('geofenceAlerts', () => {
  it('alerts on entering an unsafe place and tracks state per source', () => {
    const r = geofenceAlerts('Riya', { phone: {}, tracker: {} }, { park, school }, {
      lat: 28.6, lng: 77.2, accuracy: 10, ts: 1, source: 'tracker',
    });
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({ type: 'place_enter', placeId: 'park', source: 'tracker' });
    expect(r.alerts[0].title).toContain("Riya's tracker");
    expect(r.geoState.tracker.park).toBe(true);
    expect(r.geoState.phone).toEqual({});
  });

  it('respects notifyExit=false', () => {
    const r = geofenceAlerts('Riya', { phone: { school: true }, tracker: {} }, { school }, {
      lat: 28.8, lng: 77.2, accuracy: 10, ts: 1, source: 'phone',
    });
    expect(r.alerts).toEqual([]);
    expect(r.geoState.phone.school).toBe(false);
  });
});

describe('protectionAlert', () => {
  const perms = { location: true, backgroundLocation: true, usageAccess: true, accessibility: true, vpn: true, batteryUnrestricted: true };
  const ok: ChildDeviceStatus = { lastSeen: 1, battery: 80, appVersion: '1', permissions: perms, protectionOk: true };
  const off: ChildDeviceStatus = { ...ok, protectionOk: false, permissions: { ...perms, vpn: false } };

  it('fires only on true -> false', () => {
    expect(protectionAlert('Riya', ok, off)?.message).toContain('web filter');
    expect(protectionAlert('Riya', off, off)).toBeNull();
    expect(protectionAlert('Riya', undefined, off)).toBeNull();
    expect(protectionAlert('Riya', off, ok)).toBeNull();
  });
});

describe('lowBatteryAlert / needsOfflineAlert', () => {
  it('alerts once when crossing the threshold', () => {
    expect(lowBatteryAlert('Riya', 40, 10, 1)).not.toBeNull();
    expect(lowBatteryAlert('Riya', 10, 8, 1)).toBeNull();
    expect(lowBatteryAlert('Riya', 40, null, 1)).toBeNull();
  });
  it('alerts once per offline period', () => {
    const now = 10 * OFFLINE_AFTER_MS;
    const lastSeen = now - OFFLINE_AFTER_MS - 1;
    expect(needsOfflineAlert(lastSeen, undefined, now)).toBe(true);
    expect(needsOfflineAlert(lastSeen, now - 1000, now)).toBe(false);
    expect(needsOfflineAlert(now - 1000, undefined, now)).toBe(false);
  });
});
