import { ClaimStatus, type Claim, type Prisma } from "../../generated/prisma/client.ts";
import { ApiError, ErrorCode } from "./error.ts";

export function isEditableStatus(status: ClaimStatus): boolean {
  return status === ClaimStatus.DRAFT || status === ClaimStatus.REJECTED || status === ClaimStatus.PENDING_APPROVAL;
}

export function requiresFinanceApproval(total: Prisma.Decimal | number, threshold: number): boolean {
  return Number(total) > threshold;
}

export function assertEditable(claim: Pick<Claim, 'status'>): void {
  if (!isEditableStatus(claim.status)) {
    throw new ApiError(
      ErrorCode.CLAIM_NOT_EDITABLE,
      `Claim cannot be edited while in status ${claim.status}. Only DRAFT, REJECTED or PENDING_APPROVAL claims are editable.`,
    );
  }
}