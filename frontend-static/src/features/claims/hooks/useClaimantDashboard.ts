import { dashboardApi } from '@/services/api';
import { useFetch } from '@/lib/data';

export function useClaimantDashboard() {
  return useFetch(['dashboard', 'claimant'], () => dashboardApi.getClaimantDashboard());
}
