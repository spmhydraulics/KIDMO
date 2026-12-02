import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import {
  LOCATION_RETENTION_DAYS,
  normalizePairingCode,
  parseTraccarForward,
  paths,
  type Alert,
  type Child,
  type GeoState,
  type LocationPoint,
  type Pairing,
  type ParentProfile,
  type Place,
  type Tracker,
} from '../../../packages/shared/src';
import { geofenceAlerts, lowBatteryAlert, needsOfflineAlert, protectionAlert, OFFLINE_AFTER_MS } from './logic';

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 });

/** Shared secret that Traccar must send (query ?key=... or header x-kidmo-key). */
const TRACCAR_SECRET = defineSecret('TRACCAR_SECRET');

// ---------------------------------------------------------------------------
// Pairing: child phone (anonymous auth) claims a code created by the parent.
// ---------------------------------------------------------------------------
export const claimPairing = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const code = normalizePairingCode(String(req.data?.code ?? ''));
  if (code.length !== 6) throw new HttpsError('invalid-argument', 'Enter the 6-character code.');

  return db.runTransaction(async (tx) => {
    const pairingRef = db.doc(paths.pairing(code));
    const snap = await tx.get(pairingRef);
    const pairing = snap.data() as Pairing | undefined;
    if (!pairing) throw new HttpsError('not-found', 'Code not found. Check it on the parent phone.');
    if (pairing.expiresAt < Date.now()) throw new HttpsError('deadline-exceeded', 'Code expired. Create a new one.');
    if (pairing.claimedBy && pairing.claimedBy !== uid) {
      throw new HttpsError('already-exists', 'Code already used.');
    }
    const childRef = db.doc(paths.child(pairing.childId));
    const childSnap = await tx.get(childRef);
    if (!childSnap.exists) throw new HttpsError('not-found', 'Child profile was deleted.');

    tx.update(pairingRef, { claimedBy: uid });
    tx.update(childRef, { deviceUid: uid, status: FieldValue.delete() });
    return { childId: pairing.childId, childName: (childSnap.data() as Child).name };
  });
});

// ---------------------------------------------------------------------------
// Locations (phone + tracker): update latest position and evaluate geofences.
// ---------------------------------------------------------------------------
export const onLocationCreated = onDocumentCreated('children/{childId}/locations/{locId}', async (event) => {
  const point = event.data?.data() as LocationPoint | undefined;
  if (!point) return;
  const { childId } = event.params;
  const childRef = db.doc(paths.child(childId));

  const [childSnap, placesSnap] = await Promise.all([childRef.get(), db.collection(paths.places(childId)).get()]);
  const child = childSnap.data() as Child | undefined;
  if (!child) return;

  // Latest position (phone: lastLocation; tracker positions are written by the webhook).
  if (point.source === 'phone' && (!child.lastLocation || child.lastLocation.ts < point.ts)) {
    await childRef.update({
      lastLocation: { lat: point.lat, lng: point.lng, accuracy: point.accuracy ?? null, ts: point.ts },
    });
  }

  if (placesSnap.empty) return;
  const places: Record<string, Place> = {};
  placesSnap.forEach((d) => (places[d.id] = d.data() as Place));

  const geoRef = db.doc(paths.geoState(childId));
  const alerts = await db.runTransaction(async (tx) => {
    const geo = ((await tx.get(geoRef)).data() as GeoState | undefined) ?? { phone: {}, tracker: {} };
    const result = geofenceAlerts(child.name, geo, places, point);
    tx.set(geoRef, result.geoState);
    return result.alerts;
  });
  await Promise.all(alerts.map((a) => db.collection(paths.alerts(childId)).add(a)));
});

// ---------------------------------------------------------------------------
// Alerts -> push notification to every parent phone.
// ---------------------------------------------------------------------------
export const onAlertCreated = onDocumentCreated('children/{childId}/alerts/{alertId}', async (event) => {
  const alert = event.data?.data() as Alert | undefined;
  if (!alert) return;
  const { childId, alertId } = event.params;
  const child = (await db.doc(paths.child(childId)).get()).data() as Child | undefined;
  if (!child) return;
  const parentRef = db.doc(paths.parent(child.parentUid));
  const parent = (await parentRef.get()).data() as ParentProfile | undefined;
  const tokens = parent?.pushTokens ?? [];
  if (!tokens.length) return;

  const urgent = alert.type === 'sos' || alert.type === 'protection_off' || alert.title.startsWith('⚠️');
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title: alert.title, body: alert.message },
    data: { childId, alertId, type: alert.type },
    android: { priority: 'high', notification: { channelId: urgent ? 'urgent' : 'alerts' } },
  });

  const dead = res.responses
    .map((r, i) => (!r.success && /registration-token-not-registered|invalid-argument/.test(r.error?.code ?? '') ? tokens[i] : null))
    .filter((t): t is string => !!t);
  if (dead.length) await parentRef.update({ pushTokens: FieldValue.arrayRemove(...dead) });
});

// ---------------------------------------------------------------------------
// Child status changes -> alert when protection gets disabled.
// ---------------------------------------------------------------------------
export const onChildUpdated = onDocumentUpdated('children/{childId}', async (event) => {
  const before = event.data?.before.data() as Child | undefined;
  const after = event.data?.after.data() as Child | undefined;
  if (!before || !after || before.deviceUid !== after.deviceUid) return;
  const alert = protectionAlert(after.name, before.status, after.status);
  if (alert) await db.collection(paths.alerts(event.params.childId)).add(alert);
});

// ---------------------------------------------------------------------------
// GPS tracker: Traccar position forwarding webhook.
// ---------------------------------------------------------------------------
export const traccarWebhook = onRequest({ secrets: [TRACCAR_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('POST only');
    return;
  }
  const key = (req.query.key as string | undefined) ?? req.header('x-kidmo-key');
  if (!key || key !== TRACCAR_SECRET.value()) {
    res.status(401).send('bad key');
    return;
  }
  const fix = parseTraccarForward(req.body);
  if (!fix) {
    res.status(400).send('unrecognized payload');
    return;
  }
  // Always answer 200 for valid-but-ignored data so Traccar doesn't retry forever.
  if (!fix.valid) {
    res.status(200).send('ignored: invalid fix');
    return;
  }

  const tracker = (await db.doc(paths.tracker(fix.uniqueId)).get()).data() as Tracker | undefined;
  if (!tracker) {
    logger.info('Position from unlinked tracker', { uniqueId: fix.uniqueId });
    res.status(200).send('ignored: tracker not linked');
    return;
  }
  const childRef = db.doc(paths.child(tracker.childId));
  const child = (await childRef.get()).data() as Child | undefined;
  if (!child) {
    res.status(200).send('ignored: child missing');
    return;
  }

  const point: LocationPoint = {
    lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, ts: fix.ts, source: 'tracker',
    battery: fix.battery, speedKmh: fix.speedKmh,
  };
  const writes: Promise<unknown>[] = [db.collection(paths.locations(tracker.childId)).add(point)];

  if (!child.trackerLocation || child.trackerLocation.ts < fix.ts) {
    writes.push(childRef.update({
      trackerLocation: {
        lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy, ts: fix.ts, battery: fix.battery, trackerId: fix.uniqueId,
      },
    }));
    const low = lowBatteryAlert(child.name, child.trackerLocation?.battery, fix.battery, fix.ts);
    if (low) writes.push(db.collection(paths.alerts(tracker.childId)).add(low));
  }
  await Promise.all(writes);
  res.status(200).send('ok');
});

// ---------------------------------------------------------------------------
// Housekeeping.
// ---------------------------------------------------------------------------
export const cleanupOldLocations = onSchedule('every day 03:00', async () => {
  const cutoff = Date.now() - LOCATION_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  let deleted = 0;
  for (;;) {
    const snap = await db.collectionGroup('locations').where('ts', '<', cutoff).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.size;
  }
  logger.info(`Deleted ${deleted} old locations`);
});

export const checkOfflineDevices = onSchedule('every 1 hours', async () => {
  const now = Date.now();
  const snap = await db.collection(paths.children).where('status.lastSeen', '<', now - OFFLINE_AFTER_MS).get();
  for (const doc of snap.docs) {
    const child = doc.data() as Child;
    if (!child.deviceUid || !needsOfflineAlert(child.status?.lastSeen, child.offlineAlertedAt, now)) continue;
    const hours = Math.round((now - (child.status?.lastSeen ?? now)) / 3_600_000);
    const alert: Alert = {
      type: 'device_offline',
      title: `${child.name}'s phone is not reporting`,
      message: `No update for ${hours} hours. The phone may be off, out of battery, or the app was stopped.`,
      ts: now,
      read: false,
    };
    await Promise.all([doc.ref.collection('alerts').add(alert), doc.ref.update({ offlineAlertedAt: now })]);
  }
});
