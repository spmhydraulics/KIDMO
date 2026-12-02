import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_RULES,
  PAIRING_TTL_MS,
  makePairingCode,
  paths,
  type Child,
  type ChildRules,
  type Pairing,
  type Place,
  type Tracker,
} from '@kidmo/shared';
import { db } from './firebase';

export async function createChild(parentUid: string, name: string): Promise<string> {
  const child: Child = {
    parentUid,
    name: name.trim(),
    deviceUid: null,
    createdAt: Date.now(),
    rules: DEFAULT_RULES,
  };
  const ref = await addDoc(collection(db, paths.children), child);
  return ref.id;
}

/** Creates a fresh pairing code for a child. Retries on the (rare) code collision. */
export async function createPairing(parentUid: string, childId: string): Promise<{ code: string; expiresAt: number }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makePairingCode();
    const pairing: Pairing = { parentUid, childId, expiresAt: Date.now() + PAIRING_TTL_MS, claimedBy: null };
    try {
      await setDoc(doc(db, paths.pairing(code)), pairing);
      return { code, expiresAt: pairing.expiresAt };
    } catch (e: any) {
      // An existing code makes this an "update", which the rules deny.
      if (e?.code !== 'permission-denied' || attempt === 4) throw e;
    }
  }
  throw new Error('Could not create pairing code');
}

export function updateRules(childId: string, patch: Partial<ChildRules>) {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) fields[`rules.${k}`] = v;
  return updateDoc(doc(db, paths.child(childId)), fields);
}

export function renameChild(childId: string, name: string) {
  return updateDoc(doc(db, paths.child(childId)), { name: name.trim() });
}

export function unpairDevice(childId: string) {
  return updateDoc(doc(db, paths.child(childId)), { deviceUid: null });
}

/** Deletes the child profile and the data we can reach from the client. */
export async function deleteChild(parentUid: string, childId: string) {
  const sub = ['places', 'alerts', 'usage', 'locations'] as const;
  for (const name of sub) {
    const snap = await getDocs(collection(db, paths.child(childId), name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }
  const trackers = await getDocs(
    query(collection(db, paths.trackers), where('parentUid', '==', parentUid), where('childId', '==', childId)),
  );
  await Promise.all(trackers.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, paths.child(childId)));
}

export function addPlace(childId: string, place: Place) {
  return addDoc(collection(db, paths.places(childId)), place);
}

export function deletePlace(childId: string, placeId: string) {
  return deleteDoc(doc(db, paths.places(childId), placeId));
}

export function markAlertRead(childId: string, alertId: string) {
  return updateDoc(doc(db, paths.alerts(childId), alertId), { read: true });
}

export async function linkTracker(parentUid: string, childId: string, uniqueId: string, name: string) {
  const id = uniqueId.trim();
  if (!/^[0-9A-Za-z-]{4,32}$/.test(id)) throw new Error('Enter the tracker ID (usually the 15-digit IMEI).');
  const tracker: Tracker = { parentUid, childId, name: name.trim() || 'GPS tracker', createdAt: Date.now() };
  await setDoc(doc(db, paths.tracker(id)), tracker);
}

export function unlinkTracker(uniqueId: string) {
  return deleteDoc(doc(db, paths.tracker(uniqueId)));
}
