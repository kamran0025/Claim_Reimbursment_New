import {
  ClaimStatus,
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
