import "dotenv/config";
import type {
  ClaimItemInput,
  CreateClaimInput,
  ClaimMessageInput,
} from "../validation/claimValidation.ts";
import { ClaimMessageType, ClaimStatus, Role } from "../../generated/prisma/enums.ts";
import { assertClaimInScope, assertOwner, type ScopeUser } from "./claimScope.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { prisma } from "../lib/prisma.ts";
import { recordAudit } from "./auditLogService.ts";
import {
  buildClaimDetail,
  findClaimForUpdate,
  loadClaimForMutation,
} from "./claimQuery.ts";
import type { Claim, Prisma } from "../../generated/prisma/client.ts";
import {
  assertCancellable,
  assertDecidable,
  assertEditable,
  assertRespondable,
  assertSubmittable,
  isAtFinanceStage,
  requiresFinanceApproval,
} from "./claimStateMachine.ts";
import { isOverLimit, requireItemCategory } from "./expenseCategory.ts";
import { recalculateClaimTotal } from "./claimTotalService.ts";
import { storage } from "./storage/index.ts";
import { resolveApprover } from "./approverAssignment.ts";
import { startReviewClock } from "./approvalReminder.ts";
import { serializeMessage } from "./serializers.ts";

function validateItemInput(input: ClaimItemInput): void {
  const parsed = Date.parse(input.expenseDate);
  if (!input.expenseDate || Number.isNaN(parsed)) {
    throw new ApiError(
      ErrorCode.VALIDATION_ERROR,
      "A valid expense date is required.",
      { field: "expenseDate" },
    );
  }
  if (parsed > Date.now() + 24 * 60 * 60 * 1000) {
    throw new ApiError(
      ErrorCode.VALIDATION_ERROR,
      "Expense date cannot be in the future.",
      { field: "expenseDate" },
    );
  }
  if (!input.description.trim()) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, "Description is required.", {
      field: "description",
    });
  }
  if (!(input.amount > 0)) {
    throw new ApiError(
      ErrorCode.VALIDATION_ERROR,
      "Amount must be greater than zero.",
      { field: "amount" },
    );
  }
}

async function requireClaimForOwner(
  tx: Prisma.TransactionClient,
  user: ScopeUser,
  claimId: string,
): Promise<Claim> {
  const claim = await findClaimForUpdate(tx, claimId);
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, "Claim not found.");
  assertOwner(user, claim);
  return claim;
}

export const createClaim = async (user: ScopeUser, input: CreateClaimInput) => {
  if (user.role !== Role.CLAIMANT) {
    throw new ApiError(
      ErrorCode.FORBIDDEN_ROLE,
      "This action requires the CLAIMANT role.",
    );
  }
  const claim = await prisma.$transaction(async (tx) => {
    const created = await tx.claim.create({
      data: {
        claimantId: user.id,
        title: input.title,
        status: ClaimStatus.DRAFT,
        submissionCycle: 1,
      },
    });
    await recordAudit(tx, {
      claimId: created.id,
      actorId: user.id,
      action: "CLAIM_CREATED",
      oldStatus: null,
      newStatus: ClaimStatus.DRAFT,
      metadata: {
        title: created.title,
      },
    });
    return created;
  });
  return buildClaimDetail(await loadClaimForMutation(claim.id));
};

export async function updateClaim(
  user: ScopeUser,
  claimId: string,
  input: CreateClaimInput,
) {
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertEditable(claim);
    if (input.title != null) {
      await tx.claim.update({
        where: { id: claimId },
        data: { title: input.title },
      });
    }
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: "CLAIM_UPDATED",
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: input,
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function addItem(
  user: ScopeUser,
  claimId: string,
  input: ClaimItemInput,
) {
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
      action: "ITEM_ADDED",
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: {
        itemId: item.id,
        amount: input.amount,
        overLimit: isOverLimit(input.amount, category.maxAmount),
      },
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function updateItem(
  user: ScopeUser,
  claimId: string,
  itemId: string,
  input: ClaimItemInput,
) {
  validateItemInput(input);
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertEditable(claim);
    const existing = await tx.claimItem.findFirst({
      where: { id: itemId, claimId },
    });
    if (!existing)
      throw new ApiError(ErrorCode.ITEM_NOT_FOUND, "Line item not found.");
    const category = await requireItemCategory(tx, input.categoryId);
    await tx.claimItem.update({
      where: { id: itemId },
      data: {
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
      action: "ITEM_UPDATED",
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: {
        itemId,
        overLimit: isOverLimit(input.amount, category.maxAmount),
      },
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function deleteItem(
  user: ScopeUser,
  claimId: string,
  itemId: string,
) {
  const orphanedStoragePaths = await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertEditable(claim);
    const existing = await tx.claimItem.findFirst({
      where: { id: itemId, claimId },
    });
    if (!existing)
      throw new ApiError(ErrorCode.ITEM_NOT_FOUND, "Line item not found.");
    // A claim in the approver's queue must keep something to review.
    if (
      claim.status === ClaimStatus.PENDING_APPROVAL &&
      (await tx.claimItem.count({ where: { claimId } })) === 1
    ) {
      throw new ApiError(
        ErrorCode.CLAIM_EMPTY_ITEMS,
        "A submitted claim must keep at least one line item.",
      );
    }

    // Any receipt attached to this item goes with it.
    const attachedReceipts = await tx.receipt.findMany({
      where: { claimId, claimItemId: itemId },
    });
    if (attachedReceipts.length > 0) {
      await tx.receipt.deleteMany({
        where: { id: { in: attachedReceipts.map((r) => r.id) } },
      });
    }
    await tx.claimItem.delete({ where: { id: itemId } });
    await recalculateClaimTotal(tx, claimId);
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: "ITEM_DELETED",
      oldStatus: claim.status,
      newStatus: claim.status,
      metadata: { itemId },
    });
    return attachedReceipts.map((r) => r.storagePath);
  });

  await Promise.all(orphanedStoragePaths.map((p) => storage.delete(p)));
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

async function runSubmission(
  user: ScopeUser,
  claimId: string,
  isResubmit: boolean,
) {
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertSubmittable(claim);

    const items = await tx.claimItem.findMany({ where: { claimId } });
    if (items.length === 0) {
      throw new ApiError(
        ErrorCode.CLAIM_EMPTY_ITEMS,
        "Add at least one line item before submitting.",
      );
    }
    if (items.some((i) => !(Number(i.amount) > 0))) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        "All line items must have a positive amount.",
      );
    }

    const total = await recalculateClaimTotal(tx, claimId);
    const assignedApproverId = await resolveApprover(tx, claim, isResubmit);

    const nextCycle = isResubmit
      ? claim.submissionCycle + 1
      : claim.submissionCycle;
    await tx.claim.update({
      where: { id: claimId },
      data: {
        status: ClaimStatus.PENDING_APPROVAL,
        assignedApproverId,
        decidedById: null,
        decidedAt: null,
        approverApprovedById: null,
        approverApprovedAt: null,
        submissionCycle: nextCycle,
        submittedAt: new Date(),
        ...startReviewClock(),
        rejectionReason: null,
      },
    });

    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: isResubmit ? "CLAIM_RESUBMITTED" : "CLAIM_SUBMITTED",
      oldStatus: claim.status,
      newStatus: ClaimStatus.PENDING_APPROVAL,
      metadata: {
        total: Number(total),
        submissionCycle: nextCycle,
        assignedApproverId,
      },
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export function submitClaim(user: ScopeUser, claimId: string) {
  return runSubmission(user, claimId, false);
}

export function resubmitClaim(user: ScopeUser, claimId: string) {
  return runSubmission(user, claimId, true);
}

export async function cancelClaim(user: ScopeUser, claimId: string) {
  await prisma.$transaction(async (tx) => {
    const claim = await requireClaimForOwner(tx, user, claimId);
    assertCancellable(claim);
    await tx.claim.update({
      where: { id: claimId },
      data: { status: ClaimStatus.CANCELLED },
    });
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: "CLAIM_CANCELLED",
      oldStatus: claim.status,
      newStatus: ClaimStatus.CANCELLED,
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function approveClaim(
  user: { id: string; role: Role },
  claimId: string,
) {
  await prisma.$transaction(async (tx) => {
    const claim = await findClaimForUpdate(tx, claimId);
    if (!claim)
      throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, "Claim not found.");
    assertDecidable(claim, user);

    const escalate =
      user.role !== Role.FINANCE &&
      !isAtFinanceStage(claim) &&
      requiresFinanceApproval(
        claim.total,
        Number(process.env.FINANCE_APPROVAL_THRESHOLD),
      );

    if (escalate) {
      await tx.claim.update({
        where: { id: claimId },
        data: {
          status: ClaimStatus.PENDING_FINANCE_APPROVAL,
          approverApprovedById: user.id,
          approverApprovedAt: new Date(),
          ...startReviewClock(),
        },
      });
      await recordAudit(tx, {
        claimId,
        actorId: user.id,
        action: "CLAIM_ESCALATED",
        oldStatus: claim.status,
        newStatus: ClaimStatus.PENDING_FINANCE_APPROVAL,
        metadata: {
          total: Number(claim.total),
          threshold: Number(process.env.FINANCE_APPROVAL_THRESHOLD),
        },
      });
      return;
    }

    await tx.claim.update({
      where: { id: claimId },
      data: {
        status: ClaimStatus.APPROVED,
        decidedById: user.id,
        decidedAt: new Date(),
      },
    });
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: "CLAIM_APPROVED",
      oldStatus: claim.status,
      newStatus: ClaimStatus.APPROVED,
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function rejectClaim(user: { id: string; role: Role }, claimId: string, reason: string) {
  if (!reason.trim()) {
    throw new ApiError(ErrorCode.REJECTION_REASON_REQUIRED, 'A rejection reason is required.', { field: 'reason' });
  }
  await prisma.$transaction(async (tx) => {
    const claim = await findClaimForUpdate(tx, claimId);
    if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
    assertDecidable(claim, user);

    const now = new Date();
    await tx.claim.update({
      where: { id: claimId },
      data: {
        status: ClaimStatus.REJECTED,
        decidedById: user.id,
        decidedAt: now,
        rejectionReason: reason.trim(),
      },
    });
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: 'CLAIM_REJECTED',
      oldStatus: claim.status,
      newStatus: ClaimStatus.REJECTED,
      metadata: { reason: reason.trim() },
    });
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

/**
 * Posts a chat message on a claim. The sender decides what it means:
 * - the claimant → a RESPONSE (status unchanged; restarts the reviewer's clock
 *   if they were waiting on it);
 * - the approver/Finance able to decide the claim → an INFO_REQUEST, which
 *   moves the claim to INFO_REQUESTED.
 * The claim stays INFO_REQUESTED until a reviewer approves or rejects it.
 */
export async function postClaimMessage(user: ScopeUser, claimId: string, input: ClaimMessageInput) {
  const message = input.message.trim();
  if (!message) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'A message is required.', { field: 'message' });
  }
  await prisma.$transaction(async (tx) => {
    const claim = await findClaimForUpdate(tx, claimId);
    if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');

    const isClaimant = claim.claimantId === user.id;
    if (isClaimant) {
      assertRespondable(claim);
    } else if (user.role === Role.APPROVER || user.role === Role.FINANCE) {
      assertDecidable(claim, user);
    } else {
      throw new ApiError(ErrorCode.CLAIM_NOT_OWNED, 'You can only send messages on your own claims.');
    }

    let attachedReceiptId: string | null = null;
    if (input.attachedReceiptId) {
      const receipt = await tx.receipt.findFirst({ where: { id: input.attachedReceiptId, claimId } });
      if (!receipt) throw new ApiError(ErrorCode.RECEIPT_NOT_FOUND, 'Receipt not found.');
      attachedReceiptId = receipt.id;
    }

    if (isClaimant) {
      // The reply puts the ball back in the reviewer's court, so restart their review clock.
      if (claim.status === ClaimStatus.INFO_REQUESTED) {
        await tx.claim.update({ where: { id: claimId }, data: startReviewClock() });
      }
      await tx.claimMessage.create({
        data: { claimId, senderId: user.id, type: ClaimMessageType.RESPONSE, message, attachedReceiptId },
      });
      await recordAudit(tx, {
        claimId,
        actorId: user.id,
        action: 'CLAIM_INFO_RESPONDED',
        oldStatus: claim.status,
        newStatus: claim.status,
      });
    } else {
      await tx.claim.update({ where: { id: claimId }, data: { status: ClaimStatus.INFO_REQUESTED } });
      await tx.claimMessage.create({
        data: { claimId, senderId: user.id, type: ClaimMessageType.INFO_REQUEST, message, attachedReceiptId },
      });
      await recordAudit(tx, {
        claimId,
        actorId: user.id,
        action: 'CLAIM_INFO_REQUESTED',
        oldStatus: claim.status,
        newStatus: ClaimStatus.INFO_REQUESTED,
        metadata: { message },
      });
    }
  });
  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export async function listMessagesForClaim(user: ScopeUser, claimId: string) {
  const claim = await prisma.claim.findUnique({ where: { id: claimId } });
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  assertClaimInScope(user, claim);

  const messages = await prisma.claimMessage.findMany({
    where: { claimId },
    include: { sender: true, attachedReceipt: true },
    orderBy: { createdAt: 'asc' },
  });
  return messages.map(serializeMessage);
}
