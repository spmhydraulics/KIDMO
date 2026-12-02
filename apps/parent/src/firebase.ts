import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey) {
  console.warn('Firebase config missing: copy apps/parent/.env.example to .env');
}

const firstInit = getApps().length === 0;
export const app = firstInit ? initializeApp(firebaseConfig) : getApp();

// getReactNativePersistence is only exported from the React Native build of firebase/auth.
const getRNPersistence = (FirebaseAuth as any).getReactNativePersistence as (s: unknown) => FirebaseAuth.Persistence;

export const auth = firstInit
  ? FirebaseAuth.initializeAuth(app, { persistence: getRNPersistence(AsyncStorage) })
  : FirebaseAuth.getAuth(app);

export const db = getFirestore(app);
