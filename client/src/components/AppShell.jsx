import { Link, Outlet } from 'react-router';
import { useLogout } from '../api/auth.js';
import { useAuth } from '../context/AuthContext.jsx';
import { HOME_PATH } from '../lib/destinations.js';
import { Button } from './Button.jsx';

export function AppShell() {
  const { user } = useAuth();
  const logout = useLogout();

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-4">
          <Link
            to={HOME_PATH}
            className="text-lg font-semibold tracking-tight text-stone-900 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            FairShare
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-stone-600 sm:inline">{user.name}</span>
            <Button
              variant="quiet"
              onClick={() => logout.mutate()}
              isPending={logout.isPending}
              pendingLabel="Signing out"
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}
