import { getToken, isSupported, onMessage } from 'firebase/messaging';
import api from './api';
import { firebaseIsConfigured, getFirebaseMessaging } from './firebase';

export { firebaseIsConfigured } from './firebase';

export async function requestPushNotifications() {
  if (typeof window === 'undefined') return { ok: false, reason: 'Browser required' };
  if (!firebaseIsConfigured()) return { ok: false, reason: 'Firebase is not configured yet' };
  if (!process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return { ok: false, reason: 'Firebase Cloud Messaging is not configured yet' };
  if (!('Notification' in window)) return { ok: false, reason: 'Notifications are not supported on this browser' };
  if (!('serviceWorker' in navigator)) return { ok: false, reason: 'Service workers are not supported on this browser' };

  const supported = await isSupported();
  if (!supported) return { ok: false, reason: 'Firebase messaging is not supported on this browser' };

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'Notification permission was not allowed' };

  const registration = await navigator.serviceWorker.ready;
  const messaging = await getFirebaseMessaging();
  if (!messaging) return { ok: false, reason: 'Firebase messaging is not ready' };
  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration
  });

  if (!token) return { ok: false, reason: 'Firebase did not return a device token' };
  await api.post('/notifications/register', { fcm_token: token, device_token: token, platform: /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios-pwa' : 'web' });
  return { ok: true, token };
}

export async function listenForForegroundNotifications(onNotification) {
  if (typeof window === 'undefined' || !firebaseIsConfigured()) return () => {};
  if (!process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return () => {};
  const supported = await isSupported();
  if (!supported || Notification.permission !== 'granted') return () => {};
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => onNotification(payload));
}
