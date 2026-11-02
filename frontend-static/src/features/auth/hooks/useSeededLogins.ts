import { authApi } from '@/services/api';
import { useFetch } from '@/lib/data';

/** Powers the "pick a seeded user" convenience picker on the login screen. */
export function useSeededLogins() {
  return useFetch(['auth', 'seeded-logins'], () => authApi.listSeededLogins());
}
