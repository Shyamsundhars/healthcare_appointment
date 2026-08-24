import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';
import PulseDivider from '../../components/PulseDivider';

export default function AdminDashboard() {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client
      .get('/admin/doctors')
      .then((res) => setDoctors(res.data.doctors))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <PulseDivider className="mb-4 text-primary-400" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-ink">Clinic admin</h1>
          <p className="mt-1 text-muted">Manage doctor profiles, schedules, and leave.</p>
        </div>
        <Link to="/admin/doctors/new" className="btn-primary">
          + Add doctor
        </Link>
      </div>

      <div className="mt-8 space-y-3">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : doctors.length === 0 ? (
          <div className="card p-6 text-muted">No doctors yet. Add your first one to get started.</div>
        ) : (
          doctors.map((d) => (
            <Link key={d.id} to={`/admin/doctors/${d.id}`} className="card flex items-center justify-between p-4 transition hover:border-primary-300">
              <div>
                <p className="font-medium text-ink">Dr. {d.user.name}</p>
                <p className="text-sm text-muted">
                  {d.specialization} · {d.slotDurationMins}-minute slots
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${d.isActive ? 'bg-urgency-lowBg text-urgency-low' : 'bg-line text-muted'}`}>
                {d.isActive ? 'Active' : 'Inactive'}
              </span>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
