import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import PulseDivider from '../../components/PulseDivider';
import UrgencyBadge from '../../components/UrgencyBadge';
import { useAuth } from '../../context/AuthContext';

function isToday(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

const URGENCY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export default function DoctorDashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .get('/doctor/appointments', { params: { status: 'CONFIRMED' } })
      .then((res) => setAppointments(res.data.appointments))
      .finally(() => setLoading(false));
  }, []);

  const today = appointments
    .filter((a) => isToday(a.slotStart))
    .sort((a, b) => {
      const ua = URGENCY_RANK[a.symptomSubmission?.urgencyLevel] ?? 3;
      const ub = URGENCY_RANK[b.symptomSubmission?.urgencyLevel] ?? 3;
      if (ua !== ub) return ua - ub;
      return new Date(a.slotStart) - new Date(b.slotStart);
    });

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <PulseDivider className="mb-4 text-primary-400" />
      <h1 className="text-3xl font-semibold text-ink">Dr. {user?.name?.split(' ').slice(-1)[0]}'s queue</h1>
      <p className="mt-1 text-muted">Today's confirmed visits, most urgent first.</p>

      <div className="mt-8 space-y-3">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : today.length === 0 ? (
          <div className="card p-6 text-muted">No visits scheduled for today.</div>
        ) : (
          today.map((a) => (
            <Link key={a.id} to={`/doctor/appointments/${a.id}`} className="card flex items-center justify-between p-4 transition hover:border-primary-300">
              <div>
                <p className="font-medium text-ink">{a.patient.name}</p>
                <p className="text-sm text-muted">{new Date(a.slotStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                {a.symptomSubmission?.chiefComplaint && <p className="mt-1 text-sm text-muted">{a.symptomSubmission.chiefComplaint}</p>}
              </div>
              <UrgencyBadge level={a.symptomSubmission?.urgencyLevel} />
            </Link>
          ))
        )}
      </div>

      <div className="mt-8">
        <Link to="/doctor/appointments" className="text-sm font-medium text-primary-700 hover:underline">
          View all appointments →
        </Link>
      </div>
    </div>
  );
}
