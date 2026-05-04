import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { CreditCard, ReceiptText } from 'lucide-react';
import api from '../lib/api';
import { Spinner } from '../components/AppShell';

export default function Payments() {
  const router = useRouter();
  const [payments, setPayments] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const [paymentResponse, bookingResponse] = await Promise.all([api.get('/payments/user'), api.get('/bookings/user')]);
      setPayments(paymentResponse.data);
      setBookings(bookingResponse.data);
      setLoading(false);
    } catch {
      router.push('/login?redirect=/payments');
    }
  }

  useEffect(() => { load(); }, []);

  const lateBooking = bookings.find((booking) => booking.payment_status === 'failed' || booking.status === 'late');

  if (loading) return <section className="shell"><Spinner label="Loading payments..."/></section>;

  return <section className="shell">
    <div className="sectionTitle">
      <div><span className="eyebrow">Payment center</span><h1>Payments</h1></div>
      {lateBooking && <button className="button primary" onClick={() => router.push(`/payment?booking=${lateBooking.id}&deposit=${lateBooking.amount_due + (lateBooking.late_fee || 0)}`)}><CreditCard size={18}/>Pay Now</button>}
    </div>

    {lateBooking && <p className="dangerNotice">Payment overdue. Late fee applied: ${lateBooking.late_fee || 0}</p>}

    <section className="panel">
      <h2><ReceiptText size={22}/> Payment history</h2>
      {payments.length === 0 ? <p>No payments yet.</p> : <table className="table">
        <thead><tr><th>Date</th><th>Vehicle</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead>
        <tbody>{payments.map((payment) => <tr key={payment.id}>
          <td>{new Date(payment.created_at).toLocaleDateString()}</td>
          <td>{payment.booking?.vehicle?.name || '-'}</td>
          <td>{payment.type}</td>
          <td>${payment.amount}</td>
          <td><span className={`paymentStatus ${payment.status}`}>{payment.status}</span></td>
        </tr>)}</tbody>
      </table>}
    </section>
  </section>;
}
