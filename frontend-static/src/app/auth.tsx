import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@/types/models';
import { authApi } from '@/services/api';
import { PageSpinner } from '@/components/ui/Spinner';

let currentUser: User | null = null;
const listeners = new Set<() => void>();

function setUser(user: User | null) {
  currentUser = user;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function login(email: string, password: string) {
  const loggedInUser = await authApi.login(email, password);
  setUser(loggedInUser);
  return loggedInUser;
}

async function logout() {
  await authApi.logout();
  setUser(null);
}

export function useAuth() {
  const user = useSyncExternalStore(subscribe, () => currentUser);
  return { user, isAuthenticated: !!user, login, logout };
}

/** Holds rendering until the session check against `/me` has finished. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState(true);

  // The httpOnly `access_token` cookie (if any) rides along with this
  // request automatically — there's no client-side session to restore.
  useEffect(() => {
    authApi
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setBootstrapping(false));
  }, []);

  if (bootstrapping) {
    return <PageSpinner label="Loading your session…" />;
  }

  return children;
}
