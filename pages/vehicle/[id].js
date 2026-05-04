import { useState } from 'react';
import { useRouter } from 'next/router';
import { CalendarDays, ChevronRight } from 'lucide-react';
import api, { isLoggedIn } from '../../lib/api';

export default function VehicleDetails({ vehicle }) {
  const router = useRouter();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const images = vehicle.images.length > 1 ? vehicle.images : [vehicle.images[0], vehicle.images[0], vehicle.images[0]];

  async function calculate() {
    if (!startDate || !endDate) {
      setMessage('Select start and end dates first.');
      return null;
    }
    const { data } = await api.post('/bookings/preview', { vehicle_id: vehicle.id, start_date: new Date(startDate).toISOString(), end_date: new Date(endDate).toISOString() });
    setPreview(data);
    setMessage('');
    return data;
  }

  async function bookNow() {
    try {
      const quote = preview || await calculate();
      if (!quote) return;
      const query = `vehicle=${vehicle.id}&start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}&total=${quote.total_price}&deposit=${quote.deposit}`;
      const target = `/verify?${query}`;
      if (!isLoggedIn()) router.push(`/login?redirect=${encodeURIComponent(target)}`);
      else router.push(target);
    } catch (error) {
      setMessage(error.response?.data?.error || error.message);
    }
  }

  return <section className="shell layout">
    <div className="gallery">
      <div className="slider" aria-label="Swipe vehicle images">
        {images.map((image, index) => <img className="slide" key={`${image}-${index}`} alt={`${vehicle.name} image ${index + 1}`} src={image}/>)}
      </div>
      <div className="thumbs">{images.slice(0, 3).map((image, index) => <img key={`${image}-thumb-${index}`} alt={`${vehicle.name} thumbnail ${index + 1}`} src={image}/>)}</div>
    </div>

    <aside className="panel">
      <span className="statusPill">Available</span>
      <h1>{vehicle.name}</h1>
      <p>{vehicle.description}</p>
      <div className="vehicleHighlights">
        <span>Ready today</span>
        <span>Weekly billing only</span>
        <span>ID required</span>
        <span>Auto-charge required</span>
        <span>No partial payments</span>
        <span>GPS monitored</span>
      </div>
      <div className="metrics">
        <div className="metric"><span>Weekly price</span><strong>${vehicle.price_weekly}</strong></div>
        <div className="metric"><span>Auto-charge</span><strong>Required</strong></div>
      </div>
      <p className="notice">Rentals use weekly automatic billing only. A saved card and signed agreement are required before booking.</p>
      <div className="dateGrid">
        <label className="field">Start<input type="datetime-local" value={startDate} onChange={(event) => setStartDate(event.target.value)}/></label>
        <label className="field">End<input type="datetime-local" value={endDate} onChange={(event) => setEndDate(event.target.value)}/></label>
      </div>
      <button className="button secondary full" onClick={calculate}><CalendarDays size={18}/>Preview Price</button>
      {preview && <div className="metrics">
        <div className="metric"><span>Total</span><strong>${preview.total_price}</strong></div>
        <div className="metric"><span>Deposit today</span><strong>${preview.deposit}</strong></div>
      </div>}
      {message && <p className="notice">{message}</p>}
      <div className="stickyBook"><button className="button primary full" onClick={bookNow}>Book Now <ChevronRight size={18}/></button></div>
    </aside>
  </section>;
}

export async function getServerSideProps({ params }) {
  const { data } = await api.get(`/vehicles/${params.id}`);
  return { props: { vehicle: data } };
}
