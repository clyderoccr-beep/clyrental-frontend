import { useState } from 'react';
import { useRouter } from 'next/router';
import { UserPlus } from 'lucide-react';
import api from '../lib/api';
import { createUserWithEmailAndPassword, sendEmailVerification } from 'firebase/auth';
import { firebaseIsConfigured, getFirebaseAuth } from '../lib/firebase';

export default function Register() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    try {
      setLoading(true);
      const form = new FormData(event.currentTarget);
      const profile = Object.fromEntries(form.entries());
      let data;
      if (firebaseIsConfigured()) {
        const credential = await createUserWithEmailAndPassword(getFirebaseAuth(), profile.email, profile.password);
        await sendEmailVerification(credential.user).catch(() => null);
        const firebaseToken = await credential.user.getIdToken(true);
        const response = await api.post('/auth/sync', { ...profile, firebase_uid: credential.user.uid }, { headers: { Authorization: `Bearer ${firebaseToken}` } });
        data = response.data;
      } else {
        const response = await api.post('/auth/register', form);
        data = response.data;
      }
      localStorage.setItem('clyrental_token', data.token);
      router.push(`/verify?redirect=${encodeURIComponent(router.query.redirect || '/dashboard')}`);
    } catch (error) {
      setLoading(false);
      setMessage(error.response?.data?.error || error.message);
    }
  }

  return <section className="shell">
    <div className="auth">
      <span className="eyebrow">Create profile</span>
      <h1>Sign Up</h1>
      <form onSubmit={submit}>
        <label className="field">Full Legal Name<input name="full_name" required autoComplete="name"/></label>
        <label className="field">Email<input name="email" type="email" required autoComplete="email"/></label>
        <label className="field">Phone<input name="phone" required autoComplete="tel"/></label>
        <label className="field">Date of Birth<input name="date_of_birth" type="date" required/></label>
        <label className="field">Address<input name="address" required autoComplete="street-address"/></label>
        <div className="dateGrid">
          <label className="field">Driver License Number<input name="driver_license_number" required autoComplete="off"/></label>
          <label className="field">License State<input name="driver_license_state" required maxLength="2" placeholder="GA"/></label>
        </div>
        <label className="field">License Expiry<input name="driver_license_expiry" type="date" required/></label>
        <h2>Emergency Contact</h2>
        <label className="field">Contact Name<input name="emergency_contact_name" required/></label>
        <label className="field">Contact Phone<input name="emergency_contact_phone" required autoComplete="tel"/></label>
        <label className="field">Relationship<input name="emergency_contact_relationship" required placeholder="Parent, spouse, friend"/></label>
        <h2>Employer</h2>
        <label className="field">Employer Name<input name="employer_name"/></label>
        <label className="field">Employer Phone<input name="employer_phone" autoComplete="tel"/></label>
        <label className="field">Password<input name="password" type="password" required autoComplete="new-password" minLength="8"/></label>
        <p className="notice">Next: verify email and phone, then complete Stripe Identity. This information auto-fills the rental agreement PDF.</p>
        <button className="button primary full" disabled={loading}><UserPlus size={18}/>{loading ? 'Creating account...' : 'Create Account'}</button>
      </form>
      {message && <p className="notice">{message}</p>}
    </div>
  </section>;
}
