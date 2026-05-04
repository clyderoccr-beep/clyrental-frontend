import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CheckCircle2, FileText, ShieldCheck } from 'lucide-react';
import api, { isLoggedIn } from '../lib/api';
import { Spinner } from '../components/AppShell';

function queryString(query, agreementId) {
  return new URLSearchParams({ vehicle: query.vehicle || '', start: query.start || '', end: query.end || '', total: query.total || '', deposit: query.deposit || '', agreement: agreementId || '' }).toString();
}

export default function Agree() {
  const router = useRouter();
  const [agreement, setAgreement] = useState(null);
  const [checked, setChecked] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!router.isReady) return;
      if (!isLoggedIn()) return router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
      const me = await api.get('/users/me');
      if (!me.data.user.identity_ready) return router.replace(`/complete-profile?${queryString(router.query)}`);
      setName(me.data.user.full_name || '');
      const response = await api.post('/agreements/preview', { vehicle_id: Number(router.query.vehicle), start_date: new Date(router.query.start).toISOString(), end_date: new Date(router.query.end).toISOString(), total_price: Number(router.query.total || 0), deposit: Number(router.query.deposit || 0), signature_data: me.data.user.full_name || '' });
      setAgreement(response.data.agreement);
      setLoading(false);
    }
    load().catch((error) => { setMessage(error.response?.data?.error || error.message); setLoading(false); });
  }, [router.isReady]);

  async function submit() {
    if (!checked || !name.trim()) return;
    const { data } = await api.post('/agreements', { agreement_accepted: checked, policy_acknowledged: true, signature_data: name.trim(), vehicle_id: Number(router.query.vehicle), start_date: new Date(router.query.start).toISOString(), end_date: new Date(router.query.end).toISOString(), total_price: Number(router.query.total || 0), deposit: Number(router.query.deposit || 0), device_info: navigator.userAgent });
    router.push(`/payment?${queryString(router.query, data.agreement.id)}`);
  }

  if (loading) return <section className="shell"><Spinner label="Loading agreement..."/></section>;

  return <section className="shell layout">
    <div className="panel">
      <span className="eyebrow">Required before payment</span>
      <h1>ClyRental Agreement</h1>
      <div className="agreementWarning"><ShieldCheck size={24}/><div><strong>You are agreeing to:</strong><span>GPS tracking · Automatic charges · No partial payments</span><small>You are legally agreeing to these terms before proceeding.</small></div></div>
      <div className="agreementViewer"><pre>{agreement?.text || message || 'Agreement unavailable.'}</pre></div>
    </div>
    <aside className="panel">
      <h2><FileText size={22}/> Accept Agreement</h2>
      <label className="field"><span><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)}/> I agree to all terms and conditions.</span></label>
      <label className="field">Type Full Name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Full legal name"/></label>
      <button className="button primary full" disabled={!checked || !name.trim()} onClick={submit}><CheckCircle2 size={18}/>Continue to Payment</button>
      {message && <p className="notice">{message}</p>}
    </aside>
  </section>;
}