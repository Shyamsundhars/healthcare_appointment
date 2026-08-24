import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../../api/client';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const emptyHour = () => ({ dayOfWeek: 1, startTime: '09:00', endTime: '13:00' });

export default function CreateDoctor() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    specialization: '',
    bio: '',
    consultationFee: '',
    slotDurationMins: 15,
  });
  const [workingHours, setWorkingHours] = useState([emptyHour()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const updateHour = (i, key, value) => setWorkingHours((prev) => prev.map((h, idx) => (idx === i ? { ...h, [key]: value } : h)));
  const addHour = () => setWorkingHours((prev) => [...prev, emptyHour()]);
  const removeHour = (i) => setWorkingHours((prev) => prev.filter((_, idx) => idx !== i));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        ...form,
        consultationFee: form.consultationFee ? Number(form.consultationFee) : undefined,
        slotDurationMins: Number(form.slotDurationMins),
        workingHours: workingHours.map((h) => ({ ...h, dayOfWeek: Number(h.dayOfWeek) })),
      };
      const { data } = await client.post('/admin/doctors', payload);
      navigate(`/admin/doctors/${data.user.doctorProfile.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-3xl font-semibold text-ink">Add a doctor</h1>
      <p className="mt-1 text-muted">Creates a login for the doctor and sets their recurring availability.</p>

      <form onSubmit={submit} className="card mt-6 p-6">
        {error && <p className="mb-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Full name</label>
            <input className="input" required value={form.name} onChange={set('name')} />
          </div>
          <div>
            <label className="label">Email (login)</label>
            <input className="input" type="email" required value={form.email} onChange={set('email')} />
          </div>
          <div>
            <label className="label">Temporary password</label>
            <input className="input" type="text" required minLength={8} value={form.password} onChange={set('password')} />
          </div>
          <div>
            <label className="label">Phone (optional)</label>
            <input className="input" value={form.phone} onChange={set('phone')} />
          </div>
          <div>
            <label className="label">Specialisation</label>
            <input className="input" required value={form.specialization} onChange={set('specialization')} />
          </div>
          <div>
            <label className="label">Slot duration (minutes)</label>
            <input className="input" type="number" min={5} max={120} required value={form.slotDurationMins} onChange={set('slotDurationMins')} />
          </div>
          <div>
            <label className="label">Consultation fee (optional)</label>
            <input className="input" type="number" min={0} value={form.consultationFee} onChange={set('consultationFee')} />
          </div>
        </div>

        <div className="mt-4">
          <label className="label">Short bio (optional)</label>
          <textarea className="input" value={form.bio} onChange={set('bio')} />
        </div>

        <div className="mt-6">
          <label className="label">Working hours</label>
          <div className="space-y-2">
            {workingHours.map((h, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-line p-3 sm:grid-cols-4">
                <select className="input" value={h.dayOfWeek} onChange={(e) => updateHour(i, 'dayOfWeek', e.target.value)}>
                  {DAYS.map((d, idx) => (
                    <option key={d} value={idx}>
                      {d}
                    </option>
                  ))}
                </select>
                <input className="input" type="time" value={h.startTime} onChange={(e) => updateHour(i, 'startTime', e.target.value)} />
                <input className="input" type="time" value={h.endTime} onChange={(e) => updateHour(i, 'endTime', e.target.value)} />
                {workingHours.length > 1 && (
                  <button type="button" className="btn-ghost" onClick={() => removeHour(i)}>
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <button type="button" className="btn-ghost mt-2" onClick={addHour}>
            + Add another block
          </button>
        </div>

        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy ? 'Creating…' : 'Create doctor profile'}
        </button>
      </form>
    </div>
  );
}
