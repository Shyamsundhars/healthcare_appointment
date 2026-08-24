import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import client from '../../api/client';

function groupByDay(slots) {
  const map = new Map();
  for (const s of slots) {
    const day = new Date(s.slotStart).toDateString();
    if (!map.has(day)) map.set(day, []);
    map.get(day).push(s);
  }
  return Array.from(map.entries());
}

export default function DoctorAvailability() {
  const { doctorId } = useParams();
  const navigate = useNavigate();
  const [doctor, setDoctor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([client.get(`/doctors/${doctorId}`), client.get(`/doctors/${doctorId}/availability`)])
      .then(([docRes, slotRes]) => {
        setDoctor(docRes.data.doctor);
        setSlots(slotRes.data.slots);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [doctorId]);

  const grouped = useMemo(() => groupByDay(slots), [slots]);

  const selectSlot = async (slotStart) => {
    setError('');
    setBooking(slotStart);
    try {
      const { data } = await client.post('/appointments/hold', { doctorId, slotStart });
      navigate(`/patient/appointments/${data.appointment.id}/symptoms`);
    } catch (err) {
      setError(err.message);
      // Slot conflict (409) — refresh availability so the taken slot disappears.
      client.get(`/doctors/${doctorId}/availability`).then((res) => setSlots(res.data.slots));
    } finally {
      setBooking(null);
    }
  };

  if (loading) return <div className="mx-auto max-w-4xl px-6 py-10 text-muted">Loading…</div>;

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      {doctor && (
        <div className="mb-8">
          <h1 className="text-3xl font-semibold text-ink">Dr. {doctor.user.name}</h1>
          <p className="mt-1 text-primary-700">{doctor.specialization}</p>
          {doctor.bio && <p className="mt-2 max-w-2xl text-muted">{doctor.bio}</p>}
        </div>
      )}

      {error && <p className="mb-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

      <h2 className="mb-3 text-lg font-semibold text-ink">Choose a time</h2>
      {grouped.length === 0 ? (
        <div className="card p-6 text-muted">No open slots in the next two weeks. Please check back later.</div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([day, daySlots]) => (
            <div key={day} className="card p-5">
              <p className="mb-3 font-medium text-ink">{day}</p>
              <div className="flex flex-wrap gap-2">
                {daySlots.map((s) => (
                  <button
                    key={s.slotStart}
                    className="btn-secondary"
                    disabled={booking === s.slotStart}
                    onClick={() => selectSlot(s.slotStart)}
                  >
                    {new Date(s.slotStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-muted">
        Selecting a time reserves it for {import.meta.env.VITE_SLOT_HOLD_MINUTES || 10} minutes while you fill in your symptoms.
      </p>
    </div>
  );
}
