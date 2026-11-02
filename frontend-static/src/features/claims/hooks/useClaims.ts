import { claimsApi, usersApi } from '@/services/api';
import type { ClaimFilters } from '@/services/api/claimsService';
import type { PageParams } from '@/types/api';
import { invalidate, useFetch } from '@/lib/data';

/** Active approvers, for the "assign an approver" dropdown shown at submit/resubmit time. */
export function useActiveApprovers() {
  return useFetch(['users', 'active-approvers'], () => usersApi.listActiveApprovers());
}

export function useClaims(filters?: ClaimFilters, page?: PageParams) {
  return useFetch(['claims', 'list', filters ?? {}, page ?? {}], () => claimsApi.listClaims(filters, page));
}

export function useClaim(claimId: string | undefined) {
  return useFetch(['claims', 'detail', claimId], () => claimsApi.getClaim(claimId!), { enabled: !!claimId });
}

/**
 * Claim detail, claim lists, dashboards, and the audit trail all read from
 * the same store, so every write that touches a claim refreshes all of
 * them — the audit trail in particular must never show stale/incomplete
 * history after an action.
 */
export function invalidateClaims() {
  invalidate(['claims'], ['dashboard'], ['audit']);
}
