import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { AlertTriangle, Camera, CheckCircle2, Clock, CreditCard, FileText } from 'lucide-react';
import api, { API_BASE_URL } from '../lib/api';
import { Spinner, SuccessPulse } from '../components/AppShell';

const PHOTO_GROUPS = [
  { type: 'before', title: 'Before Photos', action: 'Take Before' },
  { type: 'after', title: 'After Photos', action: 'Take After' },
];
const PHOTO_ANGLES = [
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
  { value: 'interior', label: 'Interior' },
];
const GPS_LOG_INTERVAL_MS = 8000;

function formatRemaining(ms) {
  const total = Math.max(0, Math.floor((ms || 0) / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${days} Days ${hours} Hours ${minutes} Min Remaining`;
}

function fileUrl(path) {
  if (!path) return '';
  return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
}

function PhotoStrip({ title, photos }) {
  return <div className="photoGroup">
    <div className="photoGroupHead"><strong>{title}</strong><span>{photos.length}</span></div>
    {photos.length ? <div className="photoGrid">
      {photos.map((photo) => <a className="photoTile" href={fileUrl(photo.url)} target="_blank" rel="noreferrer" key={photo.id || photo.url}>
        <img src={fileUrl(photo.url)} alt={`${title} vehicle upload`} />
        <span>{photo.angle ? `${photo.angle} · ` : ''}{photo.mime_type || 'image/jpeg'}</span>
      </a>)}
    </div> : <p className="emptyPhotos">No {title.toLowerCase()} uploaded yet.</p>}
  </div>;
}

function latestPhotoUrl(photos, type, angle) {
  const photo = [...photos].reverse().find((item) => item.type === type && item.angle === angle);
  return photo ? fileUrl(photo.url) : '';
}

function CameraCaptureGroup({ bookingId, photos = [], onCapture, previews = {} }) {
  return <div className="cameraCaptureGrid">
    {PHOTO_GROUPS.map((group) => <div className="cameraCaptureGroup" key={group.type}>
      <strong>{group.title}</strong>
      <div className="cameraButtonGrid">
        {PHOTO_ANGLES.map((angle) => {
          const preview = previews[`${bookingId}-${group.type}-${angle.value}`] || latestPhotoUrl(photos, group.type, angle.value);
          return <label className={`cameraButton ${preview ? 'hasPreview' : ''}`} key={`${group.type}-${angle.value}`}>
          <input type="file" accept="image/*" capture="environment" onChange={(event) => onCapture(event, bookingId, group.type, angle.value)} hidden />
          {preview ? <span><img src={preview} alt={`${group.action} ${angle.label} preview`} /><em>{angle.label}</em></span> : <span><Camera size={18}/>{group.action} {angle.label}</span>}
        </label>;
        })}
      </div>
    </div>)}
  </div>;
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

function getGpsPosition() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude, speed: position.coords.speed ? Math.round(position.coords.speed * 2.23694) : 0 }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
  });
}

export default function Dashboard() {
  const router = useRouter();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [message, setMessage] = useState('');
  const [showAgreement, setShowAgreement] = useState(false);
  const [photoPreviews, setPhotoPreviews] = useState({});

  async function load() {
    try {
      const { data } = await api.get('/bookings/user');
      setBookings(data);
      setLoading(false);
    } catch {
      router.push('/login?redirect=/dashboard');
    }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => { const timer = setInterval(() => setTick((value) => value + 1), 1000); return () => clearInterval(timer); }, []);

  const active = useMemo(() => bookings.find((booking) => ['active', 'late', 'overdue', 'paid'].includes(booking.status)) || bookings[0], [bookings]);

  useEffect(() => {
    if (!active?.vehicle?.id) return undefined;
    let stopped = false;
    async function sendGpsUpdate() {
      const position = await getGpsPosition();
      if (!position || stopped) return;
      try {
        await api.post('/gps/update', { vehicle_id: active.vehicle.id, lat: position.lat, lng: position.lng, speed: position.speed });
      } catch {
        // GPS tracking should never block the renter dashboard.
      }
    }
    sendGpsUpdate();
    const interval = setInterval(sendGpsUpdate, GPS_LOG_INTERVAL_MS);
    return () => { stopped = true; clearInterval(interval); };
  }, [active?.vehicle?.id]);

  async function upload(event, bookingId, type, angle = 'other') {
    const file = event.target.files?.[0];
    if (!file) return;
    const previewKey = `${bookingId}-${type}-${angle}`;
    setPhotoPreviews((current) => ({ ...current, [previewKey]: URL.createObjectURL(file) }));
    setMessage('Saving photo and checking phone location...');
    const position = await getPhotoPosition();
    const form = new FormData();
    form.append('image', file);
    form.append('booking_id', bookingId);
    form.append('type', type);
    form.append('angle', angle);
    if (position) {
      form.append('lat', position.lat);
      form.append('lng', position.lng);
    }
    form.append('tag', angle);
    const { data } = await api.post('/upload-photo', form);
    if (data.url) setPhotoPreviews((current) => ({ ...current, [previewKey]: fileUrl(data.url) }));
    setMessage(`${type.toUpperCase()} ${angle} photo uploaded${position ? ' with GPS location' : ''} successfully.`);
    event.target.value = '';
    load();
  }

  async function downloadAgreement(agreementId) {
    const token = localStorage.getItem('clyrental_token');
    const response = await fetch(`${API_BASE_URL}/agreements/${agreementId}/pdf`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) return setMessage('Agreement PDF is not available yet.');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clyrental-agreement-${agreementId}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <section className="shell"><Spinner label="Loading rentals..."/></section>;

  return <section className="shell">
    {router.query.confirmed && <div className="success"><SuccessPulse><CheckCircle2 size={20}/>Booking Confirmed</SuccessPulse></div>}
    {message && <p className="success"><CheckCircle2 size={20}/>{message}</p>}

    <div className="dashboardHero atAGlance">
      <article className="activeRental glanceVehicle">
        <div>
          <span className="eyebrow">Active rental</span>
          <h1>{active?.vehicle?.name || 'No active rental'}</h1>
          <p>Status: <strong>{active?.status?.toUpperCase() || 'NONE'}</strong></p>
        </div>
      </article>
      <article className="panel glanceTimer">
        <span className="eyebrow">Timer</span>
        <div className="timerBig">{active ? formatRemaining(active.time_remaining - tick * 1000) : 'No Timer'}</div>
        <p><Clock size={16}/> Live rental countdown</p>
      </article>
      <aside className="panel glancePayment">
        <h2><CreditCard size={22}/> Payment</h2>
        <div className="metrics">
          <div className="metric"><span>Next Payment</span><strong>{active?.next_payment_due ? new Date(active.next_payment_due).toLocaleDateString() : '-'}</strong></div>
          <div className="metric"><span>Status</span><strong>{active?.payment_status || '-'}</strong></div>
        </div>
        {active?.alerts?.length ? active.alerts.map((alert, index) => <p className={alert.level === 'late' ? 'dangerNotice' : alert.level === 'high_risk' ? 'notice highRisk' : 'notice'} key={index}><AlertTriangle size={18}/> {alert.message}{active.late_fee ? ` Late fee applied: $${active.late_fee}` : ''}</p>) : <p className="success"><CheckCircle2 size={18}/>No payment warnings</p>}
      </aside>
    </div>

    <div className="dashboardGrid">
      <div>
        {bookings.length === 0 && <div className="panel"><h2>No rentals yet</h2><p>Book a vehicle from the home screen to start your first rental.</p></div>}
        {bookings.map((booking) => {
          const beforePhotos = booking.uploads.filter((item) => item.type === 'before');
          const afterPhotos = booking.uploads.filter((item) => item.type === 'after');
          return <article className="panel" key={booking.id}>
          <div className="upload">
            <h2><Camera size={20}/> Photos</h2>
            <p>Before keys: verify ID, confirm payment, capture exterior and interior. After return: upload matching photos and compare condition.</p>
            <CameraCaptureGroup bookingId={booking.id} photos={booking.uploads} onCapture={upload} previews={photoPreviews} />
            <div className="photoReview">
              <PhotoStrip title="Before Photos" photos={beforePhotos} />
              <PhotoStrip title="After Photos" photos={afterPhotos} />
            </div>
          </div>
        </article>;
        })}
      </div>
      <aside className="panel">
        <h2><FileText size={22}/> Agreement</h2>
        {active?.agreement ? <>
          <div className="metrics">
            <div className="metric"><span>Signed by</span><strong>{active.agreement.full_name || active.agreement.signature_data}</strong></div>
            <div className="metric"><span>Date</span><strong>{new Date(active.agreement.accepted_at).toLocaleDateString()}</strong></div>
          </div>
          <p>IP: {active.agreement.ip_address || '-'}<br/>Device: {active.agreement.device_info || '-'}</p>
          <button className="button secondary full" onClick={() => setShowAgreement((value) => !value)}><FileText size={18}/>View Agreement</button>
          {showAgreement && <div className="agreementViewer compact"><pre>{active.agreement.agreement_text}</pre></div>}
          <button className="button secondary full" onClick={() => downloadAgreement(active.agreement.id)}><FileText size={18}/>Download PDF</button>
        </> : <p>No signed agreement yet.</p>}
      </aside>
      <aside className="panel rentalDetailsPanel">
        <h2>Details</h2>
        <table className="table"><tbody><tr><td>Weekly only</td><td>Locked</td></tr><tr><td>No partial payments</td><td>Required</td></tr><tr><td>Saved card</td><td>Required</td></tr><tr><td>GPS policy</td><td>Disclosed</td></tr><tr><td>Photo evidence</td><td>Before + after</td></tr></tbody></table>
      </aside>
    </div>
  </section>;
}
