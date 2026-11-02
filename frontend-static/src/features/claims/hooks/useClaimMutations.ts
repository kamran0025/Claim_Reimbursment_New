import { claimsApi } from '@/services/api';
import type {
  ClaimItemInput,
  CreateClaimInput,
  ReceiptInput,
  UpdateClaimInput,
} from '@/services/api/claimsService';
import { useAction } from '@/lib/data';
import { invalidateClaims } from './useClaims';

export function useCreateClaim() {
  return useAction((input: CreateClaimInput) => claimsApi.createClaim(input), invalidateClaims);
}

export function useUpdateClaim(claimId: string) {
  return useAction((input: UpdateClaimInput) => claimsApi.updateClaim(claimId, input), invalidateClaims);
}

export function useAddItem(claimId: string) {
  return useAction((input: ClaimItemInput) => claimsApi.addItem(claimId, input), invalidateClaims);
}

export function useUpdateItem(claimId: string) {
  return useAction(
    ({ itemId, input }: { itemId: string; input: ClaimItemInput }) => claimsApi.updateItem(claimId, itemId, input),
    invalidateClaims,
  );
}

export function useDeleteItem(claimId: string) {
  return useAction((itemId: string) => claimsApi.deleteItem(claimId, itemId), invalidateClaims);
}

export function useAddReceipt(claimId: string) {
  return useAction((input: ReceiptInput) => claimsApi.addReceipt(claimId, input), invalidateClaims);
}

export function useDeleteReceipt(claimId: string) {
  return useAction((receiptId: string) => claimsApi.deleteReceipt(claimId, receiptId), invalidateClaims);
}

export function useSubmitClaim(claimId: string) {
  return useAction(() => claimsApi.submitClaim(claimId), invalidateClaims);
}

export function useResubmitClaim(claimId: string) {
  return useAction(() => claimsApi.resubmitClaim(claimId), invalidateClaims);
}

export function useCancelClaim(claimId: string) {
  return useAction(() => claimsApi.cancelClaim(claimId), invalidateClaims);
}
