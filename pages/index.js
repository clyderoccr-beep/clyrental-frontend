import Link from 'next/link';
import { ArrowRight, Clock, CreditCard, ShieldCheck } from 'lucide-react';
import api from '../lib/api';

export default function Home({ vehicles }) {
  return <section className="shell">
    <div className="hero">
      <div className="heroCopy">
        <span className="eyebrow">Rental app for your phone</span>
        <h1>Book, pay, and manage your rental in one place.</h1>
        <p>Choose a vehicle, reserve dates, complete Stripe payment, then track your timer, payment status, warnings, and uploads from the dashboard.</p>
        <div className="actions">
          <Link className="button primary" href="#vehicles">Book Now <ArrowRight size={18}/></Link>
          <Link className="button secondary" href="/dashboard">My Rentals</Link>
        </div>
      </div>
      <div className="heroMedia">
        <img alt="ClyRental vehicle lineup" src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80"/>
        <div className="heroStats">
          <div className="glassMetric"><span>Timer</span><strong>Live</strong></div>
          <div className="glassMetric"><span>Payments</span><strong>Stripe</strong></div>
          <div className="glassMetric"><span>Uploads</span><strong>Before/After</strong></div>
        </div>
      </div>
    </div>

    <div className="sectionTitle" id="vehicles">
      <div>
        <span className="eyebrow">Available vehicles</span>
        <h2>Choose your rental</h2>
      </div>
    </div>

    <section className="vehicleGrid">
      {vehicles.map((vehicle) => <Link className="vehicleCard" href={`/vehicle/${vehicle.id}`} key={vehicle.id}>
        <img className="vehicleImage" alt={vehicle.name} src={vehicle.images[0]}/>
        <div className="vehicleBody">
          <span className="statusPill">Available</span>
          <h2>{vehicle.name}</h2>
          <p>{vehicle.description}</p>
          <div className="vehicleHighlights">
            <span>Ready today</span>
            <span>Weekly billing only</span>
            <span>ID required</span>
            <span>Auto-charge required</span>
          </div>
          <div className="priceLine">${vehicle.price_weekly}/week <span>${vehicle.price_daily}/day</span></div>
          <div className="actions"><span className="button primary">Book Now <ArrowRight size={18}/></span></div>
        </div>
      </Link>)}
    </section>

    <section className="sectionTitle">
      <div className="metrics">
        <div className="metric"><ShieldCheck size={20}/><span>Protected</span><strong>Login required</strong></div>
        <div className="metric"><CreditCard size={20}/><span>Payments</span><strong>Stripe ready</strong></div>
        <div className="metric"><Clock size={20}/><span>Rental timer</span><strong>Always visible</strong></div>
        <div className="metric"><span>Automation</span><strong>Connected</strong></div>
      </div>
    </section>
  </section>;
}

export async function getServerSideProps() {
  try {
    return { props: { vehicles: (await api.get('/vehicles')).data } };
  } catch {
    return { props: { vehicles: [] } };
  }
}
