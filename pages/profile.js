import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { AlertTriangle, Bell, Camera, Clock, CreditCard, FileText, LogOut, Save, Settings, ShieldCheck, Upload } from 'lucide-react';
import api, { API_BASE_URL } from '../lib/api';
import { Spinner } from '../components/AppShell';
import { firebaseIsConfigured, requestPushNotifications } from '../lib/notifications';

const PHOTO_ANGLES = [
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
  { value: 'interior', label: 'Interior' },
];

function fileUrl(path) {
  if (!path) return '';
  return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
}

function formatShortDate(date) {
  if (!date) return '-';
  return new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatTimer(ms) {
  if (ms <= 0) return 'OVERDUE';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${days} Days ${hours} Hours ${minutes} Min`;
}

function urgencyClass(ms) {
  if (ms <= 0) return 'danger';
  if (ms < 24 * 3600000) return 'warn';
  return 'ok';
}

function paymentStatus(booking) {
  if (!booking) return { label: 'No rental', className: 'ok' };
  if (booking.status === 'overdue' || booking.status === 'late' || booking.payment_status === 'failed') return { label: 'Overdue', className: 'danger' };
  if (booking.payment_due_in !== null && booking.payment_due_in <= 24 * 3600000) return { label: 'Due Soon', className: 'warn' };
  return { label: 'Paid', className: 'ok' };
}

function photoComplete(uploads = [], type, angle) {
  return uploads.some((item) => item.type === type && item.angle === angle);
}

function getPhotoPosition() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ full_name: '', phone: '' });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [pushMessage, setPushMessage] = useState('');
  const [showAgreement, setShowAgreement] = useState(false);
  const [tick, setTick] = useState(Date.now());

  async function load() {
    try {
      const [me, rentals] = await Promise.all([api.get('/users/me'), api.get('/bookings/user')]);
      setUser(me.data.user);
      setBookings(rentals.data || []);
      setForm({ full_name: me.data.user.full_name || '', phone: me.data.user.phone || '' });
      setLoading(false);
    } catch {
      router.push('/login?redirect=/profile');
    }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => { const interval = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(interval); }, []);

  const active = useMemo(() => bookings.find((booking) => ['active', 'late', 'overdue', 'paid'].includes(booking.status)) || bookings[0] || null, [bookings]);
  const remainingMs = active ? new Date(active.end_date).getTime() - tick : 0;
  const timerState = urgencyClass(remainingMs);
  const payState = paymentStatus(active);
  const amountDue = Number(active?.weekly_payment || active?.deposit || active?.total_price || 0);
  const needsPayment = payState.className !== 'ok';
  const beforeComplete = PHOTO_ANGLES.filter((angle) => photoComplete(active?.uploads, 'before', angle.value)).length;
  const hasAgreement = Boolean(active?.agreement);

  async function save(event) {
    event.preventDefault();
    const { data } = await api.patch('/users/me', form);
    setUser(data.user);
    setMessage('Profile updated.');
  }

  function logout() {
    localStorage.removeItem('clyrental_token');
    router.push('/login');
  }

  async function enablePush() {
    const result = await requestPushNotifications();
    setPushMessage(result.ok ? 'Push alerts enabled for payment reminders and rental warnings.' : result.reason);
  }

  async function uploadPhoto(event, type, angle) {
    const file = event.target.files?.[0];
    if (!file || !active) return;
    setMessage('Saving photo...');
    const position = await getPhotoPosition();
    const formData = new FormData();
    formData.append('image', file);
    formData.append('booking_id', active.id);
    formData.append('type', type);
    formData.append('angle', angle);
    formData.append('tag', angle);
    if (position) {
      formData.append('lat', position.lat);
      formData.append('lng', position.lng);
    }
    await api.post('/upload-photo', formData);
    setMessage(`${type === 'before' ? 'Before' : 'After'} ${angle} photo uploaded.`);
    event.target.value = '';
    load();
  }

  function payNow() {
    if (!active) return;
    const params = new URLSearchParams({ booking: String(active.id), agreement: String(active.agreement?.id || ''), deposit: String(amountDue || 0) });
    router.push(`/payment?${params.toString()}`);
  }

  if (loading) return <section className="shell"><Spinner label="Loading rental control center..."/></section>;

  return <section className="shell rentalControlCenter">
    <div className="controlHeader"><div><span className="eyebrow">My rental control center</span><h1>Rental Status</h1></div><button className="button secondary" onClick={logout}><LogOut size={18}/>Logout</button></div>
    {message && <p className="success"><ShieldCheck size={18}/>{message}</p>}

    <section className="rentalStatusCard">
      <div className="rentalStatusTop"><span>Active Rental</span><strong className={`statusDot ${payState.className}`}>{payState.label}</strong></div>
      <h2>{active?.vehicle?.name || 'No active rental'}</h2>
      <div className={`controlTimer ${timerState}`}>{active ? formatTimer(remainingMs) : 'No Timer'}</div>
      <div className="rentalStatusFooter"><span><Clock size={18}/> Remaining</span><span><CreditCard size={18}/> Next Payment: {formatShortDate(active?.next_payment_due)}</span></div>
    </section>

    <section className="controlGrid two">
      <article className="panel paymentControlCard">
        <h2><CreditCard size={22}/> Payment Status</h2>
        <div className="metrics"><div className="metric"><span>Next Payment</span><strong>{formatShortDate(active?.next_payment_due)}</strong></div><div className="metric"><span>Amount</span><strong>${amountDue || 0}</strong></div></div>
        <p className={`controlStatus ${payState.className}`}>{payState.label}</p>
        {needsPayment && <button className="button primary full" onClick={payNow}>Pay Now</button>}
      </article>

      <article className="panel actionRequired">
        <h2><AlertTriangle size={22}/> Action Required</h2>
        <ul>
          <li className={beforeComplete === PHOTO_ANGLES.length ? 'done' : ''}>Upload before photos</li>
          <li className="done">Keep payment method active</li>
          <li className={payState.className === 'warn' ? 'warn' : payState.className === 'danger' ? 'danger' : 'done'}>{payState.className === 'ok' ? 'Payments current' : payState.className === 'warn' ? 'Payment due within 24 hours' : 'Payment overdue'}</li>
        </ul>
      </article>
    </section>

    <section className="panel photoControl">
      <h2><Camera size={22}/> Before Vehicle Check</h2>
      <div className="photoChecklist">
        {PHOTO_ANGLES.map((angle) => {
          const complete = photoComplete(active?.uploads, 'before', angle.value);
          return <label className={`photoCheckButton ${complete ? 'complete' : ''}`} key={angle.value}>
            <input type="file" accept="image/*" capture="environment" hidden disabled={!active} onChange={(event) => uploadPhoto(event, 'before', angle.value)} />
            <span>{angle.label}</span><strong>{complete ? '✓' : <Upload size={18}/>}</strong>
          </label>;
        })}
      </div>
      <h2><Camera size={22}/> After Vehicle Check</h2>
      <div className="photoChecklist">
        {PHOTO_ANGLES.map((angle) => {
          const complete = photoComplete(active?.uploads, 'after', angle.value);
          return <label className={`photoCheckButton ${complete ? 'complete' : ''}`} key={angle.value}>
            <input type="file" accept="image/*" capture="environment" hidden disabled={!active} onChange={(event) => uploadPhoto(event, 'after', angle.value)} />
            <span>{angle.label}</span><strong>{complete ? '✓' : <Upload size={18}/>}</strong>
          </label>;
        })}
      </div>
    </section>

    <section className="controlGrid two">
      <article className="panel agreementControl">
        <h2><FileText size={22}/> Agreement {hasAgreement ? 'Signed' : 'Missing'}</h2>
        {hasAgreement ? <>
          <div className="metrics"><div className="metric"><span>Name</span><strong>{active.agreement.full_name || active.agreement.signature_data}</strong></div><div className="metric"><span>Date</span><strong>{formatShortDate(active.agreement.accepted_at)}</strong></div></div>
          <button className="button secondary full" onClick={() => setShowAgreement((value) => !value)}>View Agreement</button>
          {showAgreement && <div className="agreementViewer compact"><pre>{active.agreement.agreement_text}</pre></div>}
        </> : <p>No signed agreement yet.</p>}
      </article>

      <article className="panel rulesReminder">
        <h2><AlertTriangle size={22}/> Important</h2>
        <ul><li>Weekly payments only</li><li>No partial payments</li><li>GPS monitoring active</li></ul>
      </article>
    </section>

    <section className="panel accountSettings">
      <h2><Settings size={22}/> Account Settings</h2>
      <div className="profileGrid compactProfile">
        <form onSubmit={save}>
          <label className="field">Name<input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required/></label>
          <label className="field">Email<input value={user.email} disabled/></label>
          <label className="field">Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required/></label>
          <button className="button secondary"><Save size={18}/>Update Info</button>
        </form>
        <aside>
          <h3><Bell size={18}/> Push Alerts</h3>
          <p>Payment reminders, failed-payment warnings, late-fee alerts, and rental-ending notices.</p>
          {firebaseIsConfigured() ? <button className="button primary" type="button" onClick={enablePush}>Enable Alerts</button> : <p className="notice">Firebase is not configured yet.</p>}
          {pushMessage && <p className={pushMessage.includes('enabled') ? 'success' : 'notice'}>{pushMessage}</p>}
        </aside>
      </div>
    </section>
  </section>;
}
