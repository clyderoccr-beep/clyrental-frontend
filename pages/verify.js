import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Camera, CheckCircle2, FileImage, ShieldCheck, Upload } from 'lucide-react';
import api, { isLoggedIn } from '../lib/api';
import { Spinner } from '../components/AppShell';
import { RecaptchaVerifier, linkWithPhoneNumber, sendEmailVerification } from 'firebase/auth';
import { firebaseIsConfigured, getFirebaseAuth } from '../lib/firebase';

function queryString(query) {
  return new URLSearchParams({ vehicle: query.vehicle || '', start: query.start || '', end: query.end || '', total: query.total || '', deposit: query.deposit || '' }).toString();
}

export default function Verify() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('not_submitted');
  const [user, setUser] = useState(null);
  const [files, setFiles] = useState({ license_front: null, license_back: null, selfie: null });
  const [codes, setCodes] = useState({ email: '', phone: '' });
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [devCodes, setDevCodes] = useState({});

  const nextUrl = router.query.redirect || `/agree?${queryString(router.query)}`;

  async function load() {
    if (!router.isReady) return;
    if (!isLoggedIn()) return router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
    const { data } = await api.get('/verifications/me');
    setUser(data.user);
    setPhoneNumber(data.user.phone || '');
    setStatus(data.user.verification_status || data.verification?.status || 'not_submitted');
    setLoading(false);
  }

  useEffect(() => { load().catch(() => router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`)); }, [router.isReady]);

  async function submit(event) {
    event.preventDefault();
    if (!user?.email_verified || !user?.phone_verified) return setMessage('Verify email and phone before uploading ID and selfie.');
    if (!files.license_front || !files.license_back || !files.selfie) return setMessage('Upload license front, license back, and selfie before submitting.');
    const form = new FormData();
    form.append('license_front', files.license_front);
    form.append('license_back', files.license_back);
    form.append('selfie', files.selfie);
    form.append('device_info', navigator.userAgent);
    const { data } = await api.post('/verifications', form);
    setStatus(data.verification.status);
    setUser(data.user);
    setMessage('Backup evidence submitted. Stripe Identity is still required before booking.');
  }

  async function sendCode(channel) {
    if (firebaseIsConfigured()) {
      const auth = getFirebaseAuth();
      if (!auth?.currentUser) return setMessage('Login again before verifying with Firebase.');
      if (channel === 'email') {
        await sendEmailVerification(auth.currentUser);
        return setMessage('Firebase verification email sent. Open it, then tap Verify Email.');
      }
      if (!window.clyrentalPhoneVerifier) window.clyrentalPhoneVerifier = new RecaptchaVerifier(auth, 'firebase-phone-recaptcha', { size: 'invisible' });
      if (!phoneNumber) return setMessage('Enter a phone number before sending the Firebase SMS code.');
      window.clyrentalPhoneConfirmation = await linkWithPhoneNumber(auth.currentUser, phoneNumber, window.clyrentalPhoneVerifier);
      return setMessage('Firebase SMS code sent.');
    }
    const { data } = await api.post('/auth/verification/send', { channel });
    setUser(data.user);
    if (data.code?.dev_code) setDevCodes((current) => ({ ...current, [channel]: data.code.dev_code }));
    setMessage(`${channel === 'email' ? 'Email' : 'Phone'} verification code sent.`);
  }

  async function confirmCode(channel) {
    if (firebaseIsConfigured()) {
      const auth = getFirebaseAuth();
      if (!auth?.currentUser) return setMessage('Login again before verifying with Firebase.');
      if (channel === 'phone') {
        if (!window.clyrentalPhoneConfirmation) return setMessage('Send the Firebase SMS code first.');
        await window.clyrentalPhoneConfirmation.confirm(codes.phone);
      }
      await auth.currentUser.reload();
      const firebaseToken = await auth.currentUser.getIdToken(true);
      const { data } = await api.post('/auth/sync', { email: auth.currentUser.email, phone: auth.currentUser.phoneNumber || phoneNumber || user.phone }, { headers: { Authorization: `Bearer ${firebaseToken}` } });
      localStorage.setItem('clyrental_token', data.token);
      setUser(data.user);
      if (channel === 'email' && !data.user.email_verified) return setMessage('Open the Firebase verification email first, then tap Verify Email again.');
      setMessage(`${channel === 'email' ? 'Email' : 'Phone'} verified with Firebase.`);
      return;
    }
    const { data } = await api.post('/auth/verification/confirm', { channel, code: codes[channel] });
    setUser(data.user);
    setMessage(`${channel === 'email' ? 'Email' : 'Phone'} verified.`);
  }

  async function startStripeIdentity() {
    try {
      const { data } = await api.post('/verify/start', {});
      if (data.url) window.location.href = data.url;
      else setMessage('Stripe Identity did not return a redirect URL.');
    } catch (error) {
      setMessage(error.response?.data?.error || error.message);
      load();
    }
  }

  if (loading) return <section className="shell"><Spinner label="Checking verification..."/></section>;

  return <section className="shell layout">
    <div className="panel">
      <span className="eyebrow">Identity check</span>
      <h1>Verify ID</h1>
      <p>Verify email and phone, then complete Stripe Identity. Stripe scans your ID, checks the selfie match, and returns the verification result.</p>
      <div className="notice"><ShieldCheck size={18}/> Only users with verified email, verified phone, and successful Stripe Identity can book.</div>
      <div className="metrics">
        <div className="metric"><span>Email</span><strong>{user?.email_verified ? 'Verified' : 'Required'}</strong></div>
        <div className="metric"><span>Phone</span><strong>{user?.phone_verified ? 'Verified' : 'Required'}</strong></div>
        <div className="metric"><span>Stripe Identity</span><strong>{status}</strong></div>
        <div className="metric"><span>Booking Access</span><strong>{user?.identity_ready ? 'Ready' : 'Locked'}</strong></div>
      </div>
      {user?.duplicate_flags?.length ? <p className="dangerNotice">Duplicate risk flags: {user.duplicate_flags.join(', ')}</p> : null}
      {status === 'verified' && <p className="success"><CheckCircle2 size={18}/>Stripe Identity verified. You can continue to the agreement.</p>}
      {status === 'pending' && <p className="notice">Stripe Identity verification is pending.</p>}
      {status === 'failed' && <p className="dangerNotice">Stripe Identity verification failed. Contact ClyRental.</p>}
      {status === 'not_submitted' && <p className="notice">Complete contact verification, then start Stripe Identity.</p>}
      {message && <p className={message.includes('submitted') ? 'success' : 'notice'}>{message}</p>}
      {user?.identity_ready && <button className="button primary" onClick={() => router.push(nextUrl)}>Continue to Agreement</button>}
    </div>

    <form className="panel verifySteps" onSubmit={submit}>
      <h2>1. Confirm contact</h2>
      <div id="firebase-phone-recaptcha" />
      <label className="field">Phone Number<input value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} disabled={user?.phone_verified} autoComplete="tel" placeholder="+15555555555"/></label>
      <label className="field">Email Code<input value={codes.email} onChange={(event) => setCodes({ ...codes, email: event.target.value })} disabled={user?.email_verified} inputMode="numeric" placeholder="6-digit code"/></label>
      <div className="actions"><button className="button secondary" type="button" disabled={user?.email_verified} onClick={() => sendCode('email')}>Send Email Code</button><button className="button primary" type="button" disabled={user?.email_verified || (!firebaseIsConfigured() && !codes.email)} onClick={() => confirmCode('email')}>Verify Email</button></div>
      {devCodes.email && <p className="notice">Dev email code: {devCodes.email}</p>}
      <label className="field">SMS Code<input value={codes.phone} onChange={(event) => setCodes({ ...codes, phone: event.target.value })} disabled={user?.phone_verified} inputMode="numeric" placeholder="6-digit code"/></label>
      <div className="actions"><button className="button secondary" type="button" disabled={user?.phone_verified} onClick={() => sendCode('phone')}>Send SMS Code</button><button className="button primary" type="button" disabled={user?.phone_verified || !codes.phone} onClick={() => confirmCode('phone')}>Verify Phone</button></div>
      {devCodes.phone && <p className="notice">Dev SMS code: {devCodes.phone}</p>}

      <h2>2. Stripe Identity</h2>
      <button className="button primary full" type="button" disabled={!user?.email_verified || !user?.phone_verified || status === 'verified'} onClick={startStripeIdentity}>Verify Identity with Stripe</button>
      <p className="notice">Stripe Identity scans your driver's license, detects fake IDs, and matches your selfie to the document.</p>

      <h2>Backup admin evidence</h2>
      <label className="fileButton verifyUpload"><input type="file" accept="image/*,.pdf" onChange={(event) => setFiles({ ...files, license_front: event.target.files?.[0] || null })}/><span><FileImage size={18}/>{files.license_front ? files.license_front.name : 'Upload Driver License Front'}</span></label>
      <label className="fileButton verifyUpload"><input type="file" accept="image/*,.pdf" onChange={(event) => setFiles({ ...files, license_back: event.target.files?.[0] || null })}/><span><FileImage size={18}/>{files.license_back ? files.license_back.name : 'Upload Driver License Back'}</span></label>
      <label className="fileButton verifyUpload"><input type="file" accept="image/*" capture="user" onChange={(event) => setFiles({ ...files, selfie: event.target.files?.[0] || null })}/><span><Camera size={18}/>{files.selfie ? files.selfie.name : 'Open Camera / Upload Selfie'}</span></label>
      <button className="button secondary full" disabled={!user?.email_verified || !user?.phone_verified}><Upload size={18}/>Submit Backup Evidence</button>
    </form>
  </section>;
}