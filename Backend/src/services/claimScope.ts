import type { Claim } from "../../generated/prisma/browser.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import { ClaimStatus, Role } from "../../generated/prisma/enums.ts";
import { ApiError, ErrorCode } from "./error.ts";

export interface ScopeUser {
  id: string;
  role: Role;
}

export function getClaimScopeFilter(user: ScopeUser): Prisma.ClaimWhereInput {
  if (user.role === Role.FINANCE) return { status: { not: ClaimStatus.DRAFT } };
  if (user.role === Role.CLAIMANT) return { claimantId: user.id };
  if (user.role === Role.APPROVER) return { assignedApproverId: user.id };
  return { id: '__none__' };
}


export function claimInScope(
  user: ScopeUser,
  claim: Pick<Claim, "status" | "claimantId" | "assignedApproverId">,
): boolean {
  if (user.role === Role.FINANCE) return claim.status !== ClaimStatus.DRAFT;
  if (user.role === Role.CLAIMANT) return claim.claimantId === user.id;
  if (user.role === Role.APPROVER) return claim.assignedApproverId === user.id;
  return false;
}

export const assertClaimAccess = (
  user: ScopeUser,
  claim: Pick<Claim, "status" | "claimantId" | "assignedApproverId">,
): void => {
  if (claimInScope(user, claim)) return;
  if (user.role === Role.APPROVER) {
    throw new ApiError(
      ErrorCode.CLAIM_NOT_ASSIGNED,
      "This claim is not assigned to you.",
    );
  }
  throw new ApiError(
    ErrorCode.CLAIM_NOT_OWNED,
    "You do not have access to this claim.",
  );
};


export function assertOwner(user: { id: string }, claim: Pick<Claim, 'claimantId'>): void {
  if (claim.claimantId !== user.id) {
    throw new ApiError(ErrorCode.CLAIM_NOT_OWNED, 'You can only modify your own claims.');
  }
}

export function assertClaimInScope(user: ScopeUser, claim: Pick<Claim, 'status' | 'claimantId' | 'assignedApproverId'>): void {
  if (claimInScope(user, claim)) return;
  if (user.role === Role.APPROVER) {
    throw new ApiError(ErrorCode.CLAIM_NOT_ASSIGNED, 'This claim is not assigned to you.');
  }
  throw new ApiError(ErrorCode.CLAIM_NOT_OWNED, 'You do not have access to this claim.');
}
