import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getMessaging, isSupported } from 'firebase/messaging';

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

export function firebaseIsConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && !String(firebaseConfig.apiKey).includes('replace_me'));
}

export function getFirebaseApp() {
  if (!firebaseIsConfigured()) return null;
  return getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
}

export function getFirebaseAuth() {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export async function getCurrentFirebaseToken(forceRefresh = false) {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return '';
  return auth.currentUser.getIdToken(forceRefresh);
}

export async function getFirebaseMessaging() {
  const app = getFirebaseApp();
  if (!app) return null;
  const supported = await isSupported();
  return supported ? getMessaging(app) : null;
}
