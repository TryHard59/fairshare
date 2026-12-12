import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { PageSpinner } from './Spinner.jsx';

/**
 * Renders the protected routes only for a signed-in person. Anyone else is sent to the
 * sign-in page with the location they asked for, so they land back on it afterwards.
 */
export function RequireAuth() {
  const { user, isCheckingSession, sessionError } = useAuth();
  const location = useLocation();

  if (isCheckingSession) {
    return <PageSpinner label="Checking your session" />;
  }
  if (sessionError) {
    throw sessionError;
  }
  if (user === null) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
