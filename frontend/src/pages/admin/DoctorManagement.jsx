import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import client from '../../api/client';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function DoctorManagement() {
  const { doctorId } = useParams();
  const [doctor, setDoctor] = useState(null);
  const [leaveDate, setLeaveDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => client.get(`/admin/doctors/${doctorId}`).then((res) => setDoctor(res.data.doctor));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId]);

  const addLeave = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const { data } = await client.post(`/admin/doctors/${doctorId}/leaves`, { date: leaveDate, reason: leaveReason });
      setLeaveDate('');
      setLeaveReason('');
      if (data.cancelledAppointmentIds?.length) {
        setNotice(`${data.cancelledAppointmentIds.length} existing appointment(s) on that date were cancelled and the affected patients were notified by email.`);
      }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeLeave = async (leaveId) => {
    setBusy(true);
    try {
      await client.delete(`/admin/doctors/${doctorId}/leaves/${leaveId}`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!window.confirm('Deactivate this doctor? They will no longer appear in patient search.')) return;
    setBusy(true);
    try {
      await client.post(`/admin/doctors/${doctorId}/deactivate`);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!doctor) return <div className="mx-auto max-w-2xl px-6 py-10 text-muted">Loading…</div>;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="card p-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Dr. {doctor.user.name}</h1>
            <p className="text-sm text-primary-700">{doctor.specialization}</p>
            <p className="mt-1 text-sm text-muted">{doctor.user.email}</p>
          </div>
          {doctor.isActive && (
            <button className="btn-ghost text-urgency-high" onClick={deactivate} disabled={busy}>
              Deactivate
            </button>
          )}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-ink">Working hours</p>
          <ul className="space-y-1 text-sm text-muted">
            {doctor.workingHours.map((h) => (
              <li key={h.id}>
                {DAYS[h.dayOfWeek]}: {h.startTime}–{h.endTime}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card mt-4 p-6">
        <h2 className="mb-3 text-lg font-semibold text-ink">Leave days</h2>
        {error && <p className="mb-3 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}

        <form onSubmit={addLeave} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label">Date</label>
            <input className="input" type="date" required value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
          </div>
          <div className="flex-1">
            <label className="label">Reason (optional)</label>
            <input className="input" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Conference, personal leave…" />
          </div>
          <button className="btn-primary" disabled={busy}>
            Mark unavailable
          </button>
        </form>

        <ul className="mt-4 divide-y divide-line">
          {doctor.leaves?.length ? (
            doctor.leaves.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  {new Date(l.date).toLocaleDateString()} {l.reason && <span className="text-muted">· {l.reason}</span>}
                </span>
                <button className="text-xs text-muted hover:text-urgency-high" onClick={() => removeLeave(l.id)} disabled={busy}>
                  Remove
                </button>
              </li>
            ))
          ) : (
            <p className="py-2 text-sm text-muted">No leave days recorded.</p>
          )}
        </ul>
      </div>
    </div>
  );
}
