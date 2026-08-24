import { Link } from 'react-router-dom';
import PulseDivider from '../components/PulseDivider';

export default function Home() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-20 text-center">
      <PulseDivider className="mx-auto mb-6 text-primary-400" />
      <h1 className="text-4xl font-semibold leading-tight text-ink sm:text-5xl">Care that keeps you in the loop</h1>
      <p className="mx-auto mt-4 max-w-xl text-lg text-muted">
        Book with the right doctor, share your symptoms ahead of time, and get a plain-language summary after every visit — with
        reminders that land in your inbox and your calendar.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/register" className="btn-primary">
          Book an appointment
        </Link>
        <Link to="/login" className="btn-secondary">
          Log in
        </Link>
      </div>
    </div>
  );
}
