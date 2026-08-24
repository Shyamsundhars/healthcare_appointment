import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import client from '../../api/client';

export default function DoctorSearch() {
  const [doctors, setDoctors] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [specialization, setSpecialization] = useState('');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.get('/doctors/specializations').then((res) => setSpecializations(res.data.specializations));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = {};
    if (specialization) params.specialization = specialization;
    if (q) params.q = q;
    client
      .get('/doctors', { params })
      .then((res) => setDoctors(res.data.doctors))
      .finally(() => setLoading(false));
  }, [specialization, q]);

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-semibold text-ink">Find a doctor</h1>
      <p className="mt-1 text-muted">Search by name or filter by specialisation.</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <input
          className="input max-w-xs"
          placeholder="Search by name or specialisation…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="input max-w-xs" value={specialization} onChange={(e) => setSpecialization(e.target.value)}>
          <option value="">All specialisations</option>
          {specializations.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {loading ? (
          <p className="text-muted">Loading…</p>
        ) : doctors.length === 0 ? (
          <p className="text-muted">No doctors match your search.</p>
        ) : (
          doctors.map((d) => (
            <Link key={d.id} to={`/patient/doctors/${d.id}`} className="card p-5 transition hover:border-primary-300">
              <p className="font-display text-lg font-semibold text-ink">Dr. {d.user.name}</p>
              <p className="text-sm text-primary-700">{d.specialization}</p>
              {d.bio && <p className="mt-2 line-clamp-2 text-sm text-muted">{d.bio}</p>}
              {d.consultationFee != null && <p className="mt-2 text-sm text-muted">Consultation: ₹{d.consultationFee}</p>}
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
