import {
  ClaimStatus,
  Role,
  type Claim,
  type Prisma,
} from "../../generated/prisma/client.ts";
import { ApiError, ErrorCode } from "./error.ts";

export function isEditableStatus(status: ClaimStatus): boolean {
  return (
    status === ClaimStatus.DRAFT ||
    status === ClaimStatus.REJECTED ||
    status === ClaimStatus.PENDING_APPROVAL
  );
}

export function requiresFinanceApproval(
  total: Prisma.Decimal | number,
  threshold: number,
): boolean {
  return Number(total) > threshold;
}

export function assertEditable(claim: Pick<Claim, "status">): void {
  if (!isEditableStatus(claim.status)) {
    throw new ApiError(
      ErrorCode.CLAIM_NOT_EDITABLE,
      `Claim cannot be edited while in status ${claim.status}. Only DRAFT, REJECTED or PENDING_APPROVAL claims are editable.`,
    );
  }
}

export function assertSubmittable(claim: Pick<Claim, "status">): void {
  if (
    claim.status !== ClaimStatus.DRAFT &&
    claim.status !== ClaimStatus.REJECTED
  ) {
    throw new ApiError(
      ErrorCode.CLAIM_INVALID_TRANSITION,
      `Claim in status ${claim.status} cannot be submitted. Only DRAFT or REJECTED claims can be (re)submitted.`,
    );
  }
}

export function isAtFinanceStage(claim: Pick<Claim, 'status' | 'approverApprovedById'>): boolean {
  if (claim.status === ClaimStatus.PENDING_FINANCE_APPROVAL) return true;
  return claim.status === ClaimStatus.INFO_REQUESTED && claim.approverApprovedById != null;
}

export function isInReview(status: ClaimStatus): boolean {
  return (
    status === ClaimStatus.PENDING_APPROVAL ||
    status === ClaimStatus.PENDING_FINANCE_APPROVAL ||
    status === ClaimStatus.INFO_REQUESTED
  );
}

/** "Before a decision is made" per plan-backend.md §5 — nobody has decided the current cycle yet. */
export function isCancellable(claim: Pick<Claim, 'status' | 'decidedById'>): boolean {
  if (claim.status === ClaimStatus.DRAFT) return true;
  if (claim.status === ClaimStatus.PENDING_APPROVAL) return claim.decidedById == null;
  return false;
}

export function assertCancellable(claim: Pick<Claim, 'status' | 'decidedById'>): void {
  if (!isCancellable(claim)) {
    throw new ApiError(
      ErrorCode.CLAIM_NOT_CANCELLABLE,
      `Claim cannot be cancelled once a decision is underway (status: ${claim.status}).`,
    );
  }
}

/**
 * The claim is still with its approver — submitted, undecided, and not yet
 * signed off to Finance — so its approver may be changed (delegation).
 */
export function isReassignable(claim: Pick<Claim, 'status' | 'approverApprovedById'>): boolean {
  return (
    (claim.status === ClaimStatus.PENDING_APPROVAL || claim.status === ClaimStatus.INFO_REQUESTED) &&
    claim.approverApprovedById == null
  );
}

/** Who may change a claim's approver: its current assigned approver, or any Finance user. */
export function assertReassignable(
  claim: Pick<Claim, 'status' | 'assignedApproverId' | 'approverApprovedById'>,
  user: { id: string; role: Role },
): void {
  if (user.role !== Role.FINANCE && claim.assignedApproverId !== user.id) {
    throw new ApiError(ErrorCode.CLAIM_NOT_ASSIGNED, 'This claim is not assigned to you.');
  }
  if (!isReassignable(claim)) {
    throw new ApiError(
      ErrorCode.CLAIM_NOT_REASSIGNABLE,
      `The approver can only be changed while the claim is awaiting the approver's decision (status: ${claim.status}).`,
    );
  }
}

export function assertDecidable(
  claim: Pick<Claim, 'status' | 'assignedApproverId' | 'approverApprovedById'>,
  user: { id: string; role: Role },
): void {
  if (!isInReview(claim.status)) {
    throw new ApiError(ErrorCode.CLAIM_NOT_PENDING_APPROVAL, `Claim is not awaiting a decision (status: ${claim.status}).`);
  }
  if (user.role === Role.FINANCE) return;
  if (isAtFinanceStage(claim)) {
    throw new ApiError(ErrorCode.FINANCE_APPROVAL_REQUIRED, 'This claim is awaiting final approval from Finance.');
  }
  if (claim.assignedApproverId !== user.id) {
    throw new ApiError(ErrorCode.CLAIM_NOT_ASSIGNED, 'This claim is not assigned to you.');
  }
}

/** Whether the claimant may still message on the claim. Ownership is checked by the caller. */
export function assertRespondable(claim: Pick<Claim, 'status'>): void {
  if (!isInReview(claim.status)) {
    throw new ApiError(ErrorCode.CLAIM_NOT_INFO_REQUESTED, `Claim is not awaiting a response (status: ${claim.status}).`);
  }
}