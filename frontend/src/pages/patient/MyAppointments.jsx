import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import StatusBadge from '../../components/StatusBadge';

export default function MyAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  const load = () => {
    setLoading(true);
    client
      .get('/appointments/mine', { params: filter ? { status: filter } : {} })
      .then((res) => setAppointments(res.data.appointments))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filter]);

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-3xl font-semibold text-ink">My appointments</h1>

      <div className="mt-6 flex gap-2">
        {['', 'CONFIRMED', 'HELD', 'COMPLETED', 'CANCELLED'].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              filter === s ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-800 hover:bg-primary-100'
            }`}
          >
            {s || 'All'}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : appointments.length === 0 ? (
          <div className="card p-6 text-muted">
            No appointments here yet.{' '}
            <Link to="/patient/doctors" className="font-medium text-primary-700 hover:underline">
              Book one
            </Link>
            .
          </div>
        ) : (
          appointments.map((a) => (
            <Link key={a.id} to={`/patient/appointments/${a.id}`} className="card flex items-center justify-between p-4 transition hover:border-primary-300">
              <div>
                <p className="font-medium text-ink">Dr. {a.doctor.name}</p>
                <p className="text-sm text-muted">{a.doctor.doctorProfile?.specialization}</p>
                <p className="mt-1 text-sm text-muted">{new Date(a.slotStart).toLocaleString()}</p>
              </div>
              <StatusBadge status={a.status} />
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
