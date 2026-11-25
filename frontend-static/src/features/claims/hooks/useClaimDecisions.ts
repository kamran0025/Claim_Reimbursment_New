import { claimsApi, dashboardApi } from '@/services/api';
import type { BulkReassignClaimsInput, ReassignClaimInput, SendClaimMessageInput } from '@/services/api/claimsService';
import { useAction, useFetch } from '@/lib/data';
import { invalidateClaims } from './useClaims';

export function useApproveClaim(claimId: string) {
  return useAction(() => claimsApi.approveClaim(claimId), invalidateClaims);
}

export function useRejectClaim(claimId: string) {
  return useAction((reason: string) => claimsApi.rejectClaim(claimId, reason), invalidateClaims);
}

/** Info request (approver/Finance) or response (claimant) — the server tells them apart. */
export function useSendClaimMessage(claimId: string) {
  return useAction((input: SendClaimMessageInput) => claimsApi.sendClaimMessage(claimId, input), invalidateClaims);
}

export function useReassignClaim(claimId: string) {
  return useAction((input: ReassignClaimInput) => claimsApi.reassignClaims({ ...input, claimIds: [claimId] }), invalidateClaims);
}

export function useBulkReassignClaims() {
  return useAction((input: BulkReassignClaimsInput) => claimsApi.reassignClaims(input), invalidateClaims);
}

export function useApproverDashboard() {
  return useFetch(['dashboard', 'approver'], () => dashboardApi.getApproverDashboard());
}
