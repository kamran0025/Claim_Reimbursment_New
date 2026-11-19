import type { ClaimItemInput, CreateClaimInput } from "../validation/claimValidation.ts";
import { ClaimStatus, Role } from "../../generated/prisma/enums.ts";
import { assertOwner, type ScopeUser } from "./claimScope.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { prisma } from "../lib/prisma.ts";
import { recordAudit } from "./auditLogService.ts";
import { buildClaimDetail, findClaimForUpdate, loadClaimForMutation } from "./claimQuery.ts";
import type { Claim, Prisma } from "../../generated/prisma/client.ts";
import { assertEditable } from "./claimStateMachine.ts";
import { isOverLimit, requireItemCategory } from "./expenseCategory.ts";
import { recalculateClaimTotal } from "./claimTotalService.ts";

function validateItemInput(input: ClaimItemInput): void {
  const parsed = Date.parse(input.expenseDate);
  if (!input.expenseDate || Number.isNaN(parsed)) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'A valid expense date is required.', { field: 'expenseDate' });
  }
  if (parsed > Date.now() + 24 * 60 * 60 * 1000) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Expense date cannot be in the future.', { field: 'expenseDate' });
  }
  if (!input.description.trim()) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Description is required.', { field: 'description' });
  }
  if (!(input.amount > 0)) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Amount must be greater than zero.', { field: 'amount' });
  }
}

async function requireClaimForOwner(tx: Prisma.TransactionClient, user: ScopeUser, claimId: string): Promise<Claim> {
  const claim = await findClaimForUpdate(tx, claimId);
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  assertOwner(user, claim); 
  return claim;
}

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
    return buildClaimDetail(await loadClaimForMutation(claim.id));
}

export async function updateClaim(user: ScopeUser, claimId: string, input: CreateClaimInput) {
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertEditable(claim);
    if (input.title != null) {
      await tx.claim.update({ where: { id: claimId }, data: { title: input.title } });
    }
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: 'CLAIM_UPDATED',
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: input,
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function addItem(user: ScopeUser, claimId: string, input: ClaimItemInput) {
  validateItemInput(input);
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertEditable(claim);
    const category = await requireItemCategory(tx, input.categoryId);
    const item = await tx.claimItem.create({
      data: {
        claimId,
        expenseDate: new Date(input.expenseDate),
        categoryId: input.categoryId,
        categoryLimit: category.maxAmount,
        description: input.description.trim(),
        amount: input.amount,
        merchant: input.merchant?.trim() || null,
      },
    });
    await recalculateClaimTotal(tx, claimId);
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: 'ITEM_ADDED',
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: { itemId: item.id, amount: input.amount, overLimit: isOverLimit(input.amount, category.maxAmount) },
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}