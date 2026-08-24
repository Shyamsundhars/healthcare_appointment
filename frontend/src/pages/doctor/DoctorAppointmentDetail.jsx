import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import client from '../../api/client';
import StatusBadge from '../../components/StatusBadge';
import UrgencyBadge from '../../components/UrgencyBadge';

const emptyMed = () => ({ medicine: '', dosage: '', frequency: '', durationDays: 5 });

export default function DoctorAppointmentDetail() {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const [appointment, setAppointment] = useState(null);
  const [doctorNotes, setDoctorNotes] = useState('');
  const [prescription, setPrescription] = useState([emptyMed()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => client.get(`/doctor/appointments/${appointmentId}`).then((res) => setAppointment(res.data.appointment));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId]);

  const updateMed = (i, key, value) => {
    setPrescription((prev) => prev.map((m, idx) => (idx === i ? { ...m, [key]: value } : m)));
  };
  const addMed = () => setPrescription((prev) => [...prev, emptyMed()]);
  const removeMed = (i) => setPrescription((prev) => prev.filter((_, idx) => idx !== i));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const cleanPrescription = prescription
        .filter((m) => m.medicine.trim())
        .map((m) => ({ ...m, durationDays: Number(m.durationDays) || 1 }));
      await client.post(`/doctor/appointments/${appointmentId}/visit-note`, { doctorNotes, prescription: cleanPrescription });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!window.confirm('Cancel this appointment?')) return;
    setBusy(true);
    try {
      await client.post(`/appointments/${appointmentId}/cancel`, { reason: 'Cancelled by doctor' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!appointment) return <div className="mx-auto max-w-2xl px-6 py-10 text-muted">Loading…</div>;

  const { patient, symptomSubmission, visitNote, status } = appointment;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <button className="mb-4 text-sm text-muted hover:text-ink" onClick={() => navigate(-1)}>
        ← Back
      </button>

      <div className="card p-6">
        <div className="mb-2 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{patient.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {patient.email} {patient.phone ? `· ${patient.phone}` : ''}
            </p>
            <p className="mt-2 text-muted">{new Date(appointment.slotStart).toLocaleString()}</p>
          </div>
          <StatusBadge status={status} />
        </div>
        {status === 'CONFIRMED' && (
          <button className="btn-danger mt-4" onClick={cancel} disabled={busy}>
            Cancel appointment
          </button>
        )}
      </div>

      {symptomSubmission && (
        <div className="card mt-4 p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Pre-visit summary (AI-generated)</h2>
            <UrgencyBadge level={symptomSubmission.urgencyLevel} />
          </div>
          <p className="text-sm font-medium text-ink">Chief complaint</p>
          <p className="mb-3 text-sm text-muted">{symptomSubmission.chiefComplaint}</p>
          <p className="text-sm font-medium text-ink">Reported symptoms</p>
          <p className="mb-3 text-sm text-muted">{symptomSubmission.symptomsText}</p>
          <p className="text-sm font-medium text-ink">Suggested questions</p>
          <ul className="list-inside list-disc text-sm text-muted">
            {(symptomSubmission.suggestedQuestions || []).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
          {symptomSubmission.llmStatus === 'FALLBACK' && (
            <p className="mt-3 text-xs text-amber-700">Generated with a fallback template (AI summary temporarily unavailable).</p>
          )}
        </div>
      )}

      {error && <p className="mt-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

      {status === 'COMPLETED' && visitNote ? (
        <div className="card mt-4 p-6">
          <h2 className="mb-3 text-lg font-semibold text-ink">Visit note (submitted)</h2>
          <p className="whitespace-pre-line text-sm text-muted">{visitNote.doctorNotes}</p>
          <p className="mt-4 text-sm font-medium text-ink">Patient-friendly summary sent</p>
          <p className="whitespace-pre-line text-sm text-muted">{visitNote.patientSummary}</p>
        </div>
      ) : status === 'CONFIRMED' ? (
        <form onSubmit={submit} className="card mt-4 p-6">
          <h2 className="mb-3 text-lg font-semibold text-ink">Post-visit note</h2>
          <label className="label">Clinical notes</label>
          <textarea
            className="input min-h-[120px]"
            required
            value={doctorNotes}
            onChange={(e) => setDoctorNotes(e.target.value)}
            placeholder="Diagnosis, examination findings, advice given…"
          />

          <div className="mt-4">
            <label className="label">Prescription</label>
            <div className="space-y-3">
              {prescription.map((m, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-line p-3 sm:grid-cols-5">
                  <input className="input sm:col-span-2" placeholder="Medicine" value={m.medicine} onChange={(e) => updateMed(i, 'medicine', e.target.value)} />
                  <input className="input" placeholder="Dosage (e.g. 500mg)" value={m.dosage} onChange={(e) => updateMed(i, 'dosage', e.target.value)} />
                  <input className="input" placeholder="Frequency (e.g. Twice daily)" value={m.frequency} onChange={(e) => updateMed(i, 'frequency', e.target.value)} />
                  <div className="flex items-center gap-2">
                    <input
                      className="input"
                      type="number"
                      min={1}
                      placeholder="Days"
                      value={m.durationDays}
                      onChange={(e) => updateMed(i, 'durationDays', e.target.value)}
                    />
                    {prescription.length > 1 && (
                      <button type="button" className="btn-ghost px-2" onClick={() => removeMed(i)}>
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="btn-ghost mt-2" onClick={addMed}>
              + Add medicine
            </button>
          </div>

          <button className="btn-primary mt-6 w-full" disabled={busy}>
            {busy ? 'Generating summary…' : 'Submit & generate patient summary'}
          </button>
        </form>
      ) : null}
    </div>
  );
}
