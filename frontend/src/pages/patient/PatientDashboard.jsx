import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import PulseDivider from '../../components/PulseDivider';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';

export default function PatientDashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [calendarConnected, setCalendarConnected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([client.get('/appointments/mine'), client.get('/calendar/google/status')])
      .then(([apptsRes, calRes]) => {
        setAppointments(apptsRes.data.appointments);
        setCalendarConnected(calRes.data.connected);
      })
      .finally(() => setLoading(false));
  }, []);

  const upcoming = appointments.filter((a) => ['HELD', 'CONFIRMED'].includes(a.status)).slice(0, 3);

  const connectCalendar = async () => {
    const { data } = await client.get('/calendar/google/connect');
    window.location.href = data.url;
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <PulseDivider className="mb-4 text-primary-400" />
      <h1 className="text-3xl font-semibold text-ink">Hi {user?.name?.split(' ')[0]}</h1>
      <p className="mt-1 text-muted">Here's what's coming up in your care.</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Link to="/patient/doctors" className="card p-5 transition hover:border-primary-300">
          <p className="font-display text-lg font-semibold text-ink">Find a doctor</p>
          <p className="mt-1 text-sm text-muted">Search by specialisation and book a slot.</p>
        </Link>
        <Link to="/patient/appointments" className="card p-5 transition hover:border-primary-300">
          <p className="font-display text-lg font-semibold text-ink">My appointments</p>
          <p className="mt-1 text-sm text-muted">View, reschedule, or cancel bookings.</p>
        </Link>
        <button onClick={connectCalendar} disabled={calendarConnected} className="card p-5 text-left transition hover:border-primary-300 disabled:hover:border-line">
          <p className="font-display text-lg font-semibold text-ink">
            {calendarConnected === null ? 'Google Calendar' : calendarConnected ? 'Calendar connected ✓' : 'Connect Google Calendar'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {calendarConnected ? 'Your bookings sync automatically.' : 'Get appointments added to your calendar automatically.'}
          </p>
        </button>
      </div>

      <div className="mt-10">
        <h2 className="mb-3 text-xl font-semibold text-ink">Upcoming</h2>
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : upcoming.length === 0 ? (
          <div className="card p-6 text-muted">
            No upcoming appointments yet.{' '}
            <Link to="/patient/doctors" className="font-medium text-primary-700 hover:underline">
              Book one now
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-3">
            {upcoming.map((a) => (
              <Link key={a.id} to={`/patient/appointments/${a.id}`} className="card flex items-center justify-between p-4 transition hover:border-primary-300">
                <div>
                  <p className="font-medium text-ink">Dr. {a.doctor.name}</p>
                  <p className="text-sm text-muted">{a.doctor.doctorProfile?.specialization}</p>
                  <p className="mt-1 text-sm text-muted">{new Date(a.slotStart).toLocaleString()}</p>
                </div>
                <StatusBadge status={a.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
