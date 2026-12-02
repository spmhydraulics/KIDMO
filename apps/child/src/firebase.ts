import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const firstInit = getApps().length === 0;
export const app = firstInit ? initializeApp(firebaseConfig) : getApp();

const getRNPersistence = (FirebaseAuth as any).getReactNativePersistence as (s: unknown) => FirebaseAuth.Persistence;

export const auth = firstInit
  ? FirebaseAuth.initializeAuth(app, { persistence: getRNPersistence(AsyncStorage) })
  : FirebaseAuth.getAuth(app);

export const db = getFirestore(app);
export const functions = getFunctions(app, process.env.EXPO_PUBLIC_FUNCTIONS_REGION || 'asia-south1');

/** Waits for the persisted session (needed in headless background tasks), signing in anonymously if none. */
export async function ensureSignedIn(): Promise<FirebaseAuth.User> {
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  const cred = await FirebaseAuth.signInAnonymously(auth);
  return cred.user;
}
