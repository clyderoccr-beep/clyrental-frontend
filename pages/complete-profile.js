import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CheckCircle2, FileText, IdCard, Phone, Save, ShieldCheck, UserRound } from 'lucide-react';
import api, { isLoggedIn } from '../lib/api';
import { Spinner } from '../components/AppShell';

const initialForm = {
  full_name: '',
  phone: '',
  address: '',
  date_of_birth: '',
  driver_license_number: '',
  driver_license_state: '',
  driver_license_expiry: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  emergency_contact_relationship: '',
  employer_name: '',
  employer_phone: ''
};

function queryString(query) {
  return new URLSearchParams({
    vehicle: query.vehicle || '',
    start: query.start || '',
    end: query.end || '',
    total: query.total || '',
    deposit: query.deposit || '',
    redirect: query.redirect || ''
  }).toString();
}

function statusLabel(done) {
  return done ? 'Complete' : 'Required';
}

export default function CompleteProfile() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [message, setMessage] = useState('');

  async function load() {
    if (!router.isReady) return;
    if (!isLoggedIn()) return router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
    const { data } = await api.get('/users/me');
    setUser(data.user);
    setForm(Object.fromEntries(Object.keys(initialForm).map((field) => [field, data.user[field] || ''])));
    setLoading(false);
  }

  useEffect(() => { load().catch(() => router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`)); }, [router.isReady]);

  async function save(event) {
    event?.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const { data } = await api.patch('/users/me', form);
      setUser(data.user);
      setForm(Object.fromEntries(Object.keys(initialForm).map((field) => [field, data.user[field] || ''])));
      setMessage('Profile saved.');
      return data.user;
    } catch (error) {
      setMessage(error.response?.data?.error || error.message);
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function continueFlow() {
    const currentUser = await save();
    if (!currentUser) return;
    const nextQuery = queryString(router.query);
    if (!currentUser.email_verified || !currentUser.phone_verified || currentUser.verification_status !== 'verified') {
      router.push(`/verify?${nextQuery}`);
      return;
    }
    if (router.query.redirect) {
      router.push(String(router.query.redirect));
      return;
    }
    if (router.query.vehicle) {
      router.push(`/agree?${nextQuery}`);
      return;
    }
    router.push('/dashboard');
  }

  if (loading) return <section className="shell"><Spinner label="Checking profile..."/></section>;

  const contactReady = Boolean(user?.email_verified && user?.phone_verified);
  const profileReady = Boolean(user?.profile_complete);
  const identityReady = user?.verification_status === 'verified';
  const agreementReady = Boolean(user?.agreement_signed);

  return <section className="shell layout">
    <div className="panel">
      <span className="eyebrow">Complete profile</span>
      <h1>Finish Account Setup</h1>
      <p>ClyRental requires a verified Firebase account, verified phone, completed renter profile, Stripe Identity, and signed rental agreement before payment or booking.</p>
      <div className="metrics">
        <div className="metric"><span><Phone size={16}/> Phone</span><strong>{statusLabel(contactReady)}</strong></div>
        <div className="metric"><span><UserRound size={16}/> Profile</span><strong>{statusLabel(profileReady)}</strong></div>
        <div className="metric"><span><IdCard size={16}/> ID</span><strong>{identityReady ? 'Verified' : user?.verification_status || 'Required'}</strong></div>
        <div className="metric"><span><FileText size={16}/> Agreement</span><strong>{statusLabel(agreementReady)}</strong></div>
      </div>
      {user?.profile_missing?.length ? <p className="notice">Missing: {user.profile_missing.join(', ')}</p> : <p className="success"><CheckCircle2 size={18}/>Profile details are complete.</p>}
      {!contactReady && <p className="notice">Email and phone verification are required before ID verification.</p>}
      {contactReady && !identityReady && <p className="notice">Stripe Identity is required before the rental agreement can be signed.</p>}
      {identityReady && !agreementReady && <p className="notice">Sign the rental agreement before payment.</p>}
      {message && <p className={message.includes('saved') ? 'success' : 'notice'}>{message}</p>}
      <button className="button primary full" type="button" onClick={continueFlow} disabled={saving}><ShieldCheck size={18}/>{saving ? 'Saving...' : 'Continue Secure Flow'}</button>
    </div>

    <form className="panel" onSubmit={save}>
      <h2><UserRound size={22}/> Renter details</h2>
      <label className="field">Full Legal Name<input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} autoComplete="name"/></label>
      <label className="field">Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} autoComplete="tel"/></label>
      <label className="field">Address<input value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} autoComplete="street-address"/></label>
      <label className="field">Date of Birth<input type="date" value={form.date_of_birth} onChange={(event) => setForm({ ...form, date_of_birth: event.target.value })}/></label>
      <h2><IdCard size={22}/> Driver license</h2>
      <label className="field">License Number<input value={form.driver_license_number} onChange={(event) => setForm({ ...form, driver_license_number: event.target.value })}/></label>
      <div className="dateGrid">
        <label className="field">State<input value={form.driver_license_state} onChange={(event) => setForm({ ...form, driver_license_state: event.target.value })} maxLength="2"/></label>
        <label className="field">Expiry<input type="date" value={form.driver_license_expiry} onChange={(event) => setForm({ ...form, driver_license_expiry: event.target.value })}/></label>
      </div>
      <h2>Emergency contact</h2>
      <label className="field">Name<input value={form.emergency_contact_name} onChange={(event) => setForm({ ...form, emergency_contact_name: event.target.value })}/></label>
      <label className="field">Phone<input value={form.emergency_contact_phone} onChange={(event) => setForm({ ...form, emergency_contact_phone: event.target.value })} autoComplete="tel"/></label>
      <label className="field">Relationship<input value={form.emergency_contact_relationship} onChange={(event) => setForm({ ...form, emergency_contact_relationship: event.target.value })} placeholder="Parent, spouse, friend"/></label>
      <h2>Employer</h2>
      <label className="field">Employer Name<input value={form.employer_name} onChange={(event) => setForm({ ...form, employer_name: event.target.value })}/></label>
      <label className="field">Employer Phone<input value={form.employer_phone} onChange={(event) => setForm({ ...form, employer_phone: event.target.value })} autoComplete="tel"/></label>
      <button className="button secondary full" disabled={saving}><Save size={18}/>{saving ? 'Saving...' : 'Save Profile'}</button>
    </form>
  </section>;
}
