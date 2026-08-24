import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import client from '../../api/client';
import UrgencyBadge from '../../components/UrgencyBadge';

function useCountdown(expiresAt) {
  const [remaining, setRemaining] = useState(null);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const tick = () => setRemaining(Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return remaining;
}

export default function SymptomForm() {
  const { appointmentId } = useParams();
  const navigate = useNavigate();
  const [appointment, setAppointment] = useState(null);
  const [symptomsText, setSymptomsText] = useState('');
  const [summary, setSummary] = useState(null);
  const [step, setStep] = useState('form'); // 'form' | 'review'
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadedOnce = useRef(false);

  useEffect(() => {
    client.get(`/appointments/${appointmentId}`).then((res) => {
      setAppointment(res.data.appointment);
      loadedOnce.current = true;
    });
  }, [appointmentId]);

  const remaining = useCountdown(appointment?.status === 'HELD' ? appointment.holdExpiresAt : null);
  const expired = remaining === 0;

  const submitSymptoms = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await client.post(`/appointments/${appointmentId}/symptoms`, { symptomsText });
      setSummary(data.symptomSubmission);
      setStep('review');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setError('');
    setBusy(true);
    try {
      await client.post(`/appointments/${appointmentId}/confirm`);
      navigate(`/patient/appointments/${appointmentId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!appointment) return <div className="mx-auto max-w-2xl px-6 py-10 text-muted">Loading…</div>;

  if (expired) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10">
        <div className="card p-6">
          <h1 className="text-xl font-semibold text-ink">Your hold expired</h1>
          <p className="mt-2 text-muted">This slot was only reserved for a short time and is now released. Please pick a new time.</p>
          <Link to="/patient/doctors" className="btn-primary mt-4 inline-flex">
            Find a new slot
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Tell us what's going on</h1>
          <p className="mt-1 text-sm text-muted">
            Dr. {appointment.doctor.name} · {new Date(appointment.slotStart).toLocaleString()}
          </p>
        </div>
        {remaining != null && (
          <span className="whitespace-nowrap rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
            Slot held: {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
          </span>
        )}
      </div>

      {error && <p className="mb-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

      {step === 'form' && (
        <form onSubmit={submitSymptoms} className="card p-6">
          <label className="label">Describe your symptoms</label>
          <textarea
            className="input min-h-[140px]"
            required
            minLength={3}
            placeholder="e.g. Fever and sore throat for 3 days, worse at night, mild cough…"
            value={symptomsText}
            onChange={(e) => setSymptomsText(e.target.value)}
          />
          <p className="mt-2 text-xs text-muted">
            We'll use this to prepare a short summary for your doctor, including suggested questions — it does not replace an in-person
            diagnosis.
          </p>
          <button className="btn-primary mt-4 w-full" disabled={busy}>
            {busy ? 'Analysing…' : 'Continue'}
          </button>
        </form>
      )}

      {step === 'review' && summary && (
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Here's what we'll share with the doctor</h2>
            <UrgencyBadge level={summary.urgencyLevel} />
          </div>
          <p className="text-sm font-medium text-ink">Chief complaint</p>
          <p className="mb-4 text-sm text-muted">{summary.chiefComplaint}</p>
          <p className="text-sm font-medium text-ink">Suggested questions for your doctor</p>
          <ul className="mb-4 list-inside list-disc text-sm text-muted">
            {(summary.suggestedQuestions || []).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
          <div className="flex gap-3">
            <button className="btn-ghost" onClick={() => setStep('form')} disabled={busy}>
              Edit symptoms
            </button>
            <button className="btn-primary flex-1" onClick={confirm} disabled={busy}>
              {busy ? 'Confirming…' : 'Confirm appointment'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
