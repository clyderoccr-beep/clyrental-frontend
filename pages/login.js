import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/router';
import { LogIn } from 'lucide-react';
import api from '../lib/api';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { firebaseIsConfigured, getFirebaseAuth } from '../lib/firebase';

export default function Login() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    try {
      setLoading(true);
      const credentials = Object.fromEntries(new FormData(event.currentTarget).entries());
      let data;
      if (firebaseIsConfigured()) {
        const credential = await signInWithEmailAndPassword(getFirebaseAuth(), credentials.email, credentials.password);
        const firebaseToken = await credential.user.getIdToken(true);
        const response = await api.post('/auth/sync', { firebase_uid: credential.user.uid, email: credential.user.email, phone: credential.user.phoneNumber }, { headers: { Authorization: `Bearer ${firebaseToken}` } });
        data = response.data;
      } else {
        const response = await api.post('/auth/login', credentials);
        data = response.data;
      }
      localStorage.setItem('clyrental_token', data.token);
      router.push(router.query.redirect || '/dashboard');
    } catch (error) {
      setLoading(false);
      setMessage(error.response?.data?.error || error.message);
    }
  }

  return <section className="shell">
    <div className="auth">
      <span className="eyebrow">Welcome back</span>
      <h1>Login</h1>
      <form onSubmit={submit}>
        <label className="field">Email<input name="email" type="email" required autoComplete="email"/></label>
        <label className="field">Password<input name="password" type="password" required autoComplete="current-password"/></label>
        <button className="button primary full" disabled={loading}><LogIn size={18}/>{loading ? 'Signing in...' : 'Login'}</button>
      </form>
      {message && <p className="notice">{message}</p>}
      <p>New customer? <Link href={`/register${router.query.redirect ? `?redirect=${encodeURIComponent(router.query.redirect)}` : ''}`}>Create an account</Link></p>
    </div>
  </section>;
}
