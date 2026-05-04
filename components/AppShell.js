import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { Car, CreditCard, Home, User, FileText, Download, Share2, X, Bell } from 'lucide-react';
import { firebaseIsConfigured, listenForForegroundNotifications, requestPushNotifications } from '../lib/notifications';

const navItems = [
  { href: '/', label: 'Home', Icon: Home },
  { href: '/dashboard', label: 'Rentals', desktop: 'My Rentals', Icon: FileText },
  { href: '/payments', label: 'Payments', Icon: CreditCard },
  { href: '/profile', label: 'Profile', Icon: User }
];

function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
}

export default function AppShell({ children }) {
  const router = useRouter();
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState('idle');
  const [toast, setToast] = useState('');

  useEffect(() => {
    setInstalled(Boolean(isStandalone()));

    const handlePrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowIosHelp(false);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  useEffect(() => {
    let unsubscribe = () => {};
    listenForForegroundNotifications((payload) => {
      setToast(payload.notification?.body || 'New ClyRental alert received.');
      setTimeout(() => setToast(''), 4500);
    }).then((cleanup) => { unsubscribe = cleanup || (() => {}); });
    return () => unsubscribe();
  }, []);

  async function installApp() {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
      return;
    }
    if (isIosDevice()) setShowIosHelp(true);
    else setShowIosHelp(true);
  }

  async function enableNotifications() {
    setNotificationStatus('loading');
    const result = await requestPushNotifications();
    if (result.ok) {
      setNotificationStatus('enabled');
      setToast('Push alerts enabled.');
    } else {
      setNotificationStatus('blocked');
      setToast(result.reason || 'Push alerts could not be enabled.');
    }
    setTimeout(() => setToast(''), 4500);
  }

  return <div className="appFrame">
    <header className="topNav">
      <Link className="brand" href="/" aria-label="ClyRental home"><span><Car size={22}/></span>ClyRental</Link>
      <nav className="desktopNav" aria-label="Primary navigation">
        {navItems.map(({ href, label, desktop, Icon }) => <Link className={router.pathname === href ? 'navLink active' : 'navLink'} href={href} key={href}><Icon size={17}/>{desktop || label}</Link>)}
      </nav>
      <div className="topActions">
        {firebaseIsConfigured() && <button className={notificationStatus === 'enabled' ? 'installButton enabled' : 'installButton'} onClick={enableNotifications} disabled={notificationStatus === 'loading' || notificationStatus === 'enabled'}><Bell size={17}/>{notificationStatus === 'enabled' ? 'Alerts On' : notificationStatus === 'loading' ? 'Enabling...' : 'Enable Alerts'}</button>}
        {!installed && <button className="installButton" onClick={installApp}><Download size={17}/>Install App</button>}
      </div>
    </header>

    <main className="pageTransition">{children}</main>

    <nav className="bottomNav" aria-label="Mobile navigation">
      {navItems.map(({ href, label, Icon }) => <Link className={router.pathname === href ? 'bottomItem active' : 'bottomItem'} href={href} key={href}><Icon size={21}/><span>{label}</span></Link>)}
    </nav>

    {showIosHelp && <div className="modalBackdrop" role="dialog" aria-modal="true" aria-label="Install ClyRental">
      <section className="installModal">
        <button className="iconButton close" onClick={() => setShowIosHelp(false)} aria-label="Close install instructions"><X size={20}/></button>
        <div className="modalIcon"><Share2 size={24}/></div>
        <h2>Install ClyRental</h2>
        <p>On iPhone, tap Share, then Add to Home Screen. On Android, use the browser menu or the Install App button.</p>
        <button className="button primary full" onClick={() => setShowIosHelp(false)}>Got It</button>
      </section>
    </div>}
    {toast && <div className="pushToast" role="status"><Bell size={18}/>{toast}</div>}
  </div>;
}

export function Spinner({ label = 'Loading...' }) {
  return <div className="loadingState" role="status"><span className="spinner"/><p>{label}</p></div>;
}

export function SuccessPulse({ children }) {
  return <div className="successPulse">{children}</div>;
}
