import type { CreateClaimInput } from "../validation/claimValidation.ts";
import { ClaimStatus, Role } from "../../generated/prisma/enums.ts";
import type { ScopeUser } from "./claimScope.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { prisma } from "../lib/prisma.ts";
import { recordAudit } from "./auditLogService.ts";

export const createClaim = async (user: ScopeUser, input: CreateClaimInput) => {
    if(user.role !== Role.CLAIMANT) {
        throw new ApiError(ErrorCode.FORBIDDEN_ROLE, 'This action requires the CLAIMANT role.');
        
    }
    const claim = await prisma.$transaction(async (tx) => {
        const created = await tx.claim.create({
            data: {
                claimantId: user.id,
                title: input.title,
                status: ClaimStatus.DRAFT,
                submissionCycle: 1,
            }
        })
        await recordAudit(tx, {
            claimId: created.id,
            actorId: user.id,
            action: 'CLAIM_CREATED',
            oldStatus: null,
            newStatus: ClaimStatus.DRAFT,
            metadata: {
                title: created.title,
            }
        })
        return created;
    })
}