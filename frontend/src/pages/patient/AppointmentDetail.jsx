import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import client from '../../api/client';
import StatusBadge from '../../components/StatusBadge';
import UrgencyBadge from '../../components/UrgencyBadge';

export default function AppointmentDetail() {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const [appointment, setAppointment] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rescheduleSlots, setRescheduleSlots] = useState(null);

  const load = () => client.get(`/appointments/${appointmentId}`).then((res) => setAppointment(res.data.appointment));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  const cancel = async () => {
    if (!window.confirm('Cancel this appointment?')) return;
    setBusy(true);
    setError('');
    try {
      await client.post(`/appointments/${appointmentId}/cancel`, { reason: 'Cancelled by patient' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openReschedule = async () => {
    setError('');
    const { data } = await client.get(`/doctors/${appointment.doctor.doctorProfile.id}/availability`);
    setRescheduleSlots(data.slots);
  };

  const reschedule = async (newSlotStart) => {
    setBusy(true);
    setError('');
    try {
      await client.post(`/appointments/${appointmentId}/reschedule`, { newSlotStart });
      setRescheduleSlots(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!appointment) return <div className="mx-auto max-w-2xl px-6 py-10 text-muted">Loading…</div>;

  const { symptomSubmission, visitNote, doctor, status } = appointment;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <button className="mb-4 text-sm text-muted hover:text-ink" onClick={() => navigate(-1)}>
        ← Back
      </button>

      <div className="card p-6">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Dr. {doctor.name}</h1>
            <p className="text-sm text-primary-700">{doctor.doctorProfile?.specialization}</p>
            <p className="mt-2 text-muted">{new Date(appointment.slotStart).toLocaleString()}</p>
          </div>
          <StatusBadge status={status} />
        </div>

        {error && <p className="mb-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

        {(status === 'CONFIRMED' || status === 'HELD') && (
          <div className="mt-4 flex gap-3 border-t border-line pt-4">
            {status === 'CONFIRMED' && (
              <button className="btn-secondary" onClick={openReschedule} disabled={busy}>
                Reschedule
              </button>
            )}
            <button className="btn-danger" onClick={cancel} disabled={busy}>
              Cancel appointment
            </button>
          </div>
        )}

        {rescheduleSlots && (
          <div className="mt-4 rounded-lg border border-line p-4">
            <p className="mb-3 text-sm font-medium text-ink">Pick a new time</p>
            <div className="flex flex-wrap gap-2">
              {rescheduleSlots.slice(0, 24).map((s) => (
                <button key={s.slotStart} className="btn-secondary" onClick={() => reschedule(s.slotStart)} disabled={busy}>
                  {new Date(s.slotStart).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {symptomSubmission && (
        <div className="card mt-4 p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Your pre-visit summary</h2>
            <UrgencyBadge level={symptomSubmission.urgencyLevel} />
          </div>
          <p className="text-sm text-muted">{symptomSubmission.symptomsText}</p>
        </div>
      )}

      {visitNote && (
        <div className="card mt-4 p-6">
          <h2 className="mb-3 text-lg font-semibold text-ink">Visit summary</h2>
          <div className="whitespace-pre-line text-sm text-muted">{visitNote.patientSummary}</div>
          {visitNote.followUpSteps && (
            <p className="mt-4 rounded-lg bg-primary-50 p-3 text-sm text-primary-800">
              <strong>Follow-up:</strong> {visitNote.followUpSteps}
            </p>
          )}
          {Array.isArray(visitNote.prescriptionStructured) && visitNote.prescriptionStructured.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-medium text-ink">Medication</p>
              <ul className="space-y-1 text-sm text-muted">
                {visitNote.prescriptionStructured.map((p, i) => (
                  <li key={i}>
                    {p.medicine} — {p.dosage}, {p.frequency}, for {p.durationDays} day(s)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
