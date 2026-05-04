import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CheckCircle2, CreditCard, LockKeyhole } from 'lucide-react';
import { CardElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import api, { isLoggedIn } from '../lib/api';
import { Spinner, SuccessPulse } from '../components/AppShell';

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) : null;
const cardOptions = {
  hidePostalCode: true,
  style: {
    base: { fontSize: '16px', color: '#111827', '::placeholder': { color: '#6b7280' } },
    invalid: { color: '#b91c1c' }
  }
};

function PaymentForm() {
  const router = useRouter();
  const stripe = useStripe();
  const elements = useElements();
  const [vehicle, setVehicle] = useState(null);
  const [cardName, setCardName] = useState('');
  const [agreementId, setAgreementId] = useState(null);
  const [message, setMessage] = useState('');
  const [processing, setProcessing] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const total = Number(router.query.total || 0);
  const deposit = Number(router.query.deposit || total || 0);

  useEffect(() => {
    async function load() {
    if (!router.isReady) return;
    if (!isLoggedIn()) {
      router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
      return;
    }
    const me = await api.get('/users/me');
    if (!me.data.user.identity_ready) {
      router.replace(`/complete-profile?redirect=${encodeURIComponent(router.asPath)}`);
      return;
    }
    if (!router.query.booking && !router.query.agreement) return router.replace(`/agree?${new URLSearchParams({ vehicle: router.query.vehicle || '', start: router.query.start || '', end: router.query.end || '', total: router.query.total || '', deposit: router.query.deposit || '' }).toString()}`);
    setAgreementId(Number(router.query.agreement));
    if (router.query.vehicle) api.get(`/vehicles/${router.query.vehicle}`).then((response) => setVehicle(response.data)).catch(() => {});
    }
    load().catch((error) => setMessage(error.response?.data?.error || error.message));
  }, [router.isReady, router.query.vehicle, router.query.agreement]);

  async function pay() {
    try {
      if (!router.query.booking && (!router.query.vehicle || !router.query.start || !router.query.end)) return setMessage('Booking details are missing.');
      if (!agreementId) return setMessage('Signed agreement is required before payment.');
      if (!cardName.trim()) return setMessage('Enter the name on the card.');
      if (!stripePromise) return setMessage('Stripe publishable key is missing. Add NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to clyrental-frontend/.env.local.');
      if (!stripe || !elements) return setMessage('Stripe is still loading. Try again in a moment.');
      setProcessing(true);
      setMessage('');

      let bookingId = Number(router.query.booking || 0);
      if (!bookingId) {
        const booking = await api.post('/bookings', {
          vehicle_id: Number(router.query.vehicle),
          start_date: new Date(router.query.start).toISOString(),
          end_date: new Date(router.query.end).toISOString(),
          payment_frequency: 'weekly',
          saved_payment_method: 'stripe_card',
          agreement_id: agreementId
        });
        bookingId = booking.data.booking.id;
      }

      const intent = await api.post('/payments/create-intent', { booking_id: bookingId, amount: deposit, payment_method: 'stripe_card' });
      if (intent.data.devMode) {
        setConfirmed(true);
        setTimeout(() => router.push('/dashboard?confirmed=1'), 850);
        return;
      }
      const card = elements.getElement(CardElement);
      if (!card) throw new Error('Stripe card field is not ready.');
      const result = await stripe.confirmCardPayment(intent.data.clientSecret, { payment_method: { card, billing_details: { name: cardName.trim() } } });
      if (result.error) throw new Error(result.error.message || 'Stripe payment failed.');
      if (result.paymentIntent?.status !== 'succeeded') throw new Error(`Stripe payment is ${result.paymentIntent?.status || 'not complete'}.`);
      await api.post('/payments/confirm', { booking_id: bookingId, payment_intent_id: result.paymentIntent.id });
      setConfirmed(true);
      setTimeout(() => router.push('/dashboard?confirmed=1'), 850);
    } catch (error) {
      setProcessing(false);
      setMessage(error.response?.data?.error || error.message);
    }
  }

  if (processing) return <div className="processingOverlay">{confirmed ? <SuccessPulse><CheckCircle2 size={30}/>Booking Confirmed</SuccessPulse> : <Spinner label="Processing booking..."/>}</div>;

  return <section className="shell layout">
    <div className="panel">
      <span className="eyebrow">Stripe checkout</span>
      <h1>Payment</h1>
      <p>Confirm the rental agreement and pay the deposit. The saved card is used for future automated billing.</p>
      {vehicle && <div className="cardPanel">
        <h2>{vehicle.name}</h2>
        <p>{router.query.start} to {router.query.end}</p>
      </div>}
      <div className="metrics">
        <div className="metric"><span>Total rental</span><strong>${total || deposit}</strong></div>
        <div className="metric"><span>Due today</span><strong>${deposit}</strong></div>
      </div>
      <p className="success"><CheckCircle2 size={18}/>Agreement accepted. Continue with saved-card payment.</p>
    </div>

    <aside className="panel">
      <span className="eyebrow">Secure card</span>
      <h2><CreditCard size={22}/> Card details</h2>
      <label className="field">Name on card<input value={cardName} onChange={(event) => setCardName(event.target.value)} autoComplete="cc-name"/></label>
      <div className="field"><span>Card information</span><div className="stripeCardElement">{stripePromise ? <CardElement options={cardOptions}/> : 'Stripe publishable key required'}</div></div>
      <button className="button primary full" onClick={pay} disabled={processing}><LockKeyhole size={18}/>Pay ${deposit || 0}</button>
      <p className="notice">A saved card is required. Future weekly charges run automatically.</p>
      {message && <p className="notice">{message}</p>}
    </aside>
  </section>;
}

export default function Payment() {
  return <Elements stripe={stripePromise}><PaymentForm /></Elements>;
}
