import { createContext, useContext, useMemo } from 'react';
import { useSessionQuery } from '../api/auth.js';

const AuthContext = createContext(null);

/**
 * Exposes the signed-in person to the whole tree. The session itself is a TanStack query, so
 * signing in, signing out and an expired cookie all update it through the query cache.
 */
export function AuthProvider({ children }) {
  const session = useSessionQuery();
  const value = useMemo(
    () => ({
      user: session.data ?? null,
      isCheckingSession: session.isPending,
      sessionError: session.error,
    }),
    [session.data, session.isPending, session.error],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (auth === null) {
    throw new Error('useAuth must be called inside an AuthProvider.');
  }
  return auth;
}
