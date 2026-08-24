import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import StatusBadge from '../../components/StatusBadge';
import UrgencyBadge from '../../components/UrgencyBadge';

export default function DoctorAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    setLoading(true);
    client
      .get('/doctor/appointments', { params: filter ? { status: filter } : {} })
      .then((res) => setAppointments(res.data.appointments))
      .finally(() => setLoading(false));
  }, [filter]);

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-3xl font-semibold text-ink">All appointments</h1>

      <div className="mt-6 flex gap-2">
        {['', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map((s) => (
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
          <p className="text-muted">Nothing here.</p>
        ) : (
          appointments.map((a) => (
            <Link key={a.id} to={`/doctor/appointments/${a.id}`} className="card flex items-center justify-between p-4 transition hover:border-primary-300">
              <div>
                <p className="font-medium text-ink">{a.patient.name}</p>
                <p className="text-sm text-muted">{new Date(a.slotStart).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <UrgencyBadge level={a.symptomSubmission?.urgencyLevel} />
                <StatusBadge status={a.status} />
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
