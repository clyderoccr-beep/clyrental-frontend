import '../styles/globals.css';
import '../styles/notifications.css';
import '../styles/agreement.css';
import '../styles/uploads.css';
import '../styles/stripe.css';
import Head from 'next/head';
import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import AppShell from '../components/AppShell';
import api from '../lib/api';
import { firebaseIsConfigured, getFirebaseAuth } from '../lib/firebase';
import { requestPushNotifications } from '../lib/notifications';

export default function App({ Component, pageProps }) {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const registerServiceWorker = () => navigator.serviceWorker.register('/sw.js').catch(() => {});

      if (document.readyState === 'complete') {
        registerServiceWorker();
      } else {
        window.addEventListener('load', registerServiceWorker, { once: true });
      }
    }
  }, []);

  useEffect(() => {
    if (!firebaseIsConfigured()) return undefined;
    const auth = getFirebaseAuth();
    if (!auth) return undefined;
    return onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      try {
        await user.reload();
        const token = await user.getIdToken(true);
        const { data } = await api.post('/auth/sync', { email: user.email, phone: user.phoneNumber }, { headers: { Authorization: `Bearer ${token}` } });
        if (data.token) localStorage.setItem('clyrental_token', data.token);
        requestPushNotifications().catch(() => {});
      } catch {
        localStorage.removeItem('clyrental_token');
      }
    });
  }, []);

  return <>
    <Head>
      <title>ClyRental</title>
      <meta name="application-name" content="ClyRental" />
      <meta name="description" content="Install ClyRental to book vehicles, pay, and manage your rental from your phone." />
      <meta name="theme-color" content="#000000" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content="ClyRental" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    </Head>
    <AppShell>
      <Component {...pageProps} />
    </AppShell>
  </>;
}
