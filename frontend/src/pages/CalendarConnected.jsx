import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const HOME_BY_ROLE = { PATIENT: '/patient', DOCTOR: '/doctor', ADMIN: '/admin' };

const COPY = {
  success: { title: 'Calendar connected', body: 'Future appointments will be added to your Google Calendar automatically.' },
  denied: { title: 'Connection cancelled', body: "You didn't grant calendar access, so nothing was connected. You can try again anytime." },
  error: { title: 'Something went wrong', body: "We couldn't connect your Google Calendar. Please try again." },
};

export default function CalendarConnected() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const status = params.get('status') || 'error';
  const [copy] = useState(COPY[status] || COPY.error);

  useEffect(() => {}, []);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <div className="card w-full p-8">
        <h1 className="text-2xl font-semibold text-ink">{copy.title}</h1>
        <p className="mt-2 text-muted">{copy.body}</p>
        <Link to={user ? HOME_BY_ROLE[user.role] : '/login'} className="btn-primary mt-6 inline-flex">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
