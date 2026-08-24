import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import PulseDivider from '../../components/PulseDivider';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', gender: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      navigate('/patient');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-16">
      <PulseDivider className="mb-6 text-primary-400" />
      <h1 className="mb-1 text-center text-3xl font-semibold text-ink">Create your account</h1>
      <p className="mb-8 text-center text-muted">Book appointments and track your care in one place.</p>

      <form onSubmit={onSubmit} className="card w-full p-6">
        {error && <p className="mb-4 rounded-lg bg-urgency-highBg px-3 py-2 text-sm text-urgency-high">{error}</p>}

        <div className="mb-4">
          <label className="label">Full name</label>
          <input className="input" required value={form.name} onChange={set('name')} />
        </div>
        <div className="mb-4">
          <label className="label">Email</label>
          <input className="input" type="email" required value={form.email} onChange={set('email')} />
        </div>
        <div className="mb-4">
          <label className="label">Password</label>
          <input className="input" type="password" required minLength={8} value={form.password} onChange={set('password')} />
        </div>
        <div className="mb-4">
          <label className="label">Phone (optional)</label>
          <input className="input" value={form.phone} onChange={set('phone')} />
        </div>
        <div className="mb-6">
          <label className="label">Gender (optional)</label>
          <select className="input" value={form.gender} onChange={set('gender')}>
            <option value="">Prefer not to say</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="other">Other</option>
          </select>
        </div>

        <button className="btn-primary w-full" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-primary-700 hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
