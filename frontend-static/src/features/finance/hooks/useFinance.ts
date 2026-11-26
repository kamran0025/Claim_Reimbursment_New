import { dashboardApi, financeApi, usersApi } from '@/services/api';
import type { ExportFilters } from '@/services/api/financeService';
import { useAction, useFetch } from '@/lib/data';

export function useFinanceDashboard() {
  return useFetch(['dashboard', 'finance'], () => dashboardApi.getFinanceDashboard());
}

export function useEmployees() {
  return useFetch(['employees'], () => usersApi.listEmployees());
}

export function useExportClaims() {
  return useAction((filters: ExportFilters) => financeApi.exportClaims(filters));
}

/** Finance only: email reviewers about every claim still awaiting a decision, right now. */
export function useSendReminderEmails() {
  return useAction(() => financeApi.runApprovalReminders({ ignoreSchedule: true }));
}
