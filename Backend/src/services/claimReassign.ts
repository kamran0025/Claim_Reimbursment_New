import { ClaimMessageType, Role } from "../../generated/prisma/client.ts";
import { prisma } from "../lib/prisma.ts";
import type { ReassignClaimsInput } from "../validation/claimValidation.ts";
import { startReviewClock } from "./approvalReminder.ts";
import { recordAudit } from "./auditLogService.ts";
import type { ScopeUser } from "./claimScope.ts";
import { assertReassignable } from "./claimStateMachine.ts";
import { ApiError, ErrorCode } from "./error.ts";

export const APPROVER_CHANGED_NOTICE = 'The approver for this claim has been changed.';

/**
 * POST /claims/reassign: move one or more claims to another approver, all-or-nothing.
 * - The target must be an active approver.
 * - Finance may move any claim; an approver only the claims assigned to them.
 * - Each claim must still be awaiting its approver's decision.
 */
export async function reassignClaims(user: ScopeUser, input: ReassignClaimsInput) {
  const { toApproverId, reason } = input;
  const ids = [...new Set(input.claimIds)];

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: toApproverId }, select: { role: true, isActive: true } });
    if (target?.role !== Role.APPROVER || !target.isActive) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Claims can only be handed to an active approver.', { field: 'toApproverId' });
    }

    const claims = await tx.claim.findMany({ where: { id: { in: ids } } });
    if (claims.length !== ids.length) {
      throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'One or more claims were not found.');
    }

    for (const claim of claims) {
      // Role check (Finance, or the claim's own approver) + status check.
      assertReassignable(claim, user);
      if (claim.assignedApproverId === toApproverId) {
        throw new ApiError(ErrorCode.VALIDATION_ERROR, 'This claim is already assigned to that approver.', { field: 'toApproverId', claimId: claim.id });
      }

      // Only update if nobody changed the claim since we read it.
      const { count } = await tx.claim.updateMany({
        where: { id: claim.id, status: claim.status, assignedApproverId: claim.assignedApproverId, approverApprovedById: null },
        data: { assignedApproverId: toApproverId, ...startReviewClock() },
      });
      if (count === 0) {
        throw new ApiError(ErrorCode.CLAIM_NOT_REASSIGNABLE, 'This claim changed while it was being reassigned. Refresh and try again.', { claimId: claim.id });
      }

      await tx.claimMessage.create({
        data: { claimId: claim.id, senderId: null, type: ClaimMessageType.APPROVER_CHANGED, message: APPROVER_CHANGED_NOTICE },
      });
      await recordAudit(tx, {
        claimId: claim.id,
        actorId: user.id,
        action: 'CLAIM_REASSIGNED',
        oldStatus: claim.status,
        newStatus: claim.status,
        metadata: { fromApproverId: claim.assignedApproverId, toApproverId, ...(reason ? { reason } : {}) },
      });
    }

    return { reassignedCount: claims.length, claimIds: ids, toApproverId };
  });
}
