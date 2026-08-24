import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const HOME_BY_ROLE = { PATIENT: '/patient', DOCTOR: '/doctor', ADMIN: '/admin' };

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="border-b border-line bg-card/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link to={user ? HOME_BY_ROLE[user.role] : '/'} className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-600 font-display text-sm font-semibold text-white">
            C
          </span>
          <span className="font-display text-lg font-semibold tracking-tight text-ink">City Clinic</span>
        </Link>

        {user ? (
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-muted sm:inline">
              {user.name} · <span className="capitalize">{user.role.toLowerCase()}</span>
            </span>
            <button
              className="btn-ghost"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link to="/login" className="btn-ghost">
              Log in
            </Link>
            <Link to="/register" className="btn-primary">
              Book as a patient
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
