import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'kidmo.pairing';

export interface StoredPairing {
  childId: string;
  childName: string;
}

export async function getPairing(): Promise<StoredPairing | null> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as StoredPairing) : null;
}

export function savePairing(p: StoredPairing) {
  return AsyncStorage.setItem(KEY, JSON.stringify(p));
}

export function clearPairing() {
  return AsyncStorage.removeItem(KEY);
}

export async function getNumber(key: string): Promise<number | null> {
  const v = await AsyncStorage.getItem(key);
  return v == null ? null : Number(v);
}

export function setNumber(key: string, value: number) {
  return AsyncStorage.setItem(key, String(value));
}

export async function getString(key: string) {
  return AsyncStorage.getItem(key);
}

export function setString(key: string, value: string) {
  return AsyncStorage.setItem(key, value);
}
