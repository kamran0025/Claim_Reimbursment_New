import 'dotenv/config'
import { ApiError, ErrorCode } from './error.ts';
import { isAllowedReceiptMimeType } from './receiptRules.ts';
import { prisma } from '../lib/prisma.ts';
import { assertClaimInScope, assertOwner, type ScopeUser } from './claimScope.ts';
import { ClaimStatus, Role, type Claim } from '../../generated/prisma/client.ts';
import { assertDecidable, assertEditable } from './claimStateMachine.ts';
import { storage } from './storage/index.ts';
import { recordAudit } from './auditLogService.ts';
import { buildClaimDetail, findClaimForUpdate, loadClaimForMutation } from './claimQuery.ts';
import logger from '../utils/logger.ts';

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const maxreceiptsSizeBytes = Number(process.env.MAX_RECEIPT_SIZE_BYTES)

function validateReceiptFile(file: UploadedFile): void {
  if (!isAllowedReceiptMimeType(file.mimetype)) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Only JPEG, PNG, WEBP images or PDF files are allowed.', { field: 'file' });
  }
  if (file.size <= 0 || file.size > maxreceiptsSizeBytes) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, `File must be ${Math.floor(maxreceiptsSizeBytes / (1024 * 1024))}MB or smaller.`, {
      field: 'file',
    });
  }
}

function assertReceiptChangeAllowed(claim: Pick<Claim, 'status'>, claimItemId: string | null) {
  if (claim.status === ClaimStatus.INFO_REQUESTED) {
    if (claimItemId) {
      throw new ApiError(ErrorCode.CLAIM_NOT_EDITABLE, 'Existing line items cannot be changed while responding to an info request.');
    }
  } else {
    assertEditable(claim);
  }
}

/**
 * Who may upload a receipt to a claim:
 * - the claimant, subject to the usual edit rules;
 * - the approver/Finance currently able to decide the claim, but only as a
 *   standalone attachment (no line item) to send in the info-request chat.
 */
function assertCanUploadReceipt(
  user: ScopeUser,
  claim: Pick<Claim, 'status' | 'claimantId' | 'assignedApproverId' | 'approverApprovedById'>,
  claimItemId: string | null,
) {
  if (claim.claimantId === user.id) {
    assertReceiptChangeAllowed(claim, claimItemId);
    return;
  }
  if (user.role === Role.APPROVER || user.role === Role.FINANCE) {
    assertDecidable(claim, user);
    if (claimItemId) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Reviewers can only upload attachments, not line-item receipts.', { field: 'claimItemId' });
    }
    return;
  }
  assertOwner(user, claim);
}

async function recheckUnderLock(tx: Parameters<typeof findClaimForUpdate>[0], claimId: string, claimItemId: string | null) {
  const locked = await findClaimForUpdate(tx, claimId);
  if (!locked) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  assertReceiptChangeAllowed(locked, claimItemId);
  return locked;
}

export async function addReceipt(user: ScopeUser, claimId: string, file: UploadedFile, claimItemId: string | null) {
  validateReceiptFile(file);

  const claim = await prisma.claim.findUnique({ where: { id: claimId } });
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  // Checked before storing the file (cheap rejection), and again under the lock below.
  assertCanUploadReceipt(user, claim, claimItemId);

  if (claimItemId) {
    const item = await prisma.claimItem.findFirst({ where: { id: claimItemId, claimId } });
    if (!item) throw new ApiError(ErrorCode.ITEM_NOT_FOUND, 'Line item not found.');
  }

  // The file is stored before its DB row exists; if the row can't be written,
  // remove the file again so it isn't left orphaned in storage.
  const stored = await storage.save(file.buffer, file.originalname);
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await findClaimForUpdate(tx, claimId);
      if (!locked) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
      assertCanUploadReceipt(user, locked, claimItemId);
      const receipt = await tx.receipt.create({
        data: {
          claimId,
          claimItemId,
          fileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          storagePath: stored.storagePath,
          uploadedById: user.id,
        },
      });
      await recordAudit(tx, {
        claimId,
        actorId: user.id,
        action: 'RECEIPT_UPLOADED',
        oldStatus: locked.status,
        newStatus: locked.status,
        metadata: { fileName: receipt.fileName, claimItemId },
      });
    });
  } catch (err) {
    await storage.delete(stored.storagePath).catch((cleanupErr: unknown) => {
      logger.error(`Orphaned receipt file ${stored.storagePath} - ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`);
    });
    throw err;
  }

  return buildClaimDetail(await loadClaimForMutation(claimId));
}

export interface DownloadableReceipt {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}

export async function getReceiptForDownload(user: ScopeUser, claimId: string, receiptId: string): Promise<DownloadableReceipt> {
  const claim = await prisma.claim.findUnique({ where: { id: claimId } });
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  assertClaimInScope(user, claim);

  const receipt = await prisma.receipt.findFirst({ where: { id: receiptId, claimId } });
  if (!receipt) throw new ApiError(ErrorCode.RECEIPT_NOT_FOUND, 'Receipt not found.');

  const buffer = await storage.read(receipt.storagePath);
  return { buffer, mimeType: receipt.mimeType, fileName: receipt.fileName };
}

export async function deleteReceipt(user: ScopeUser, claimId: string, receiptId: string) {
  const claim = await prisma.claim.findUnique({ where: { id: claimId } });
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  assertOwner(user, claim);

  const receipt = await prisma.receipt.findFirst({ where: { id: receiptId, claimId } });
  if (!receipt) throw new ApiError(ErrorCode.RECEIPT_NOT_FOUND, 'Receipt not found.');
  if (receipt.uploadedById !== user.id) {
    throw new ApiError(ErrorCode.CLAIM_NOT_OWNED, 'You can only delete receipts you uploaded.');
  }

  assertReceiptChangeAllowed(claim, receipt.claimItemId);

  await prisma.$transaction(async (tx) => {
    const locked = await recheckUnderLock(tx, claimId, receipt.claimItemId);
    await tx.receipt.delete({ where: { id: receiptId } });
    await recordAudit(tx, {
      claimId,
      actorId: user.id,
      action: 'RECEIPT_DELETED',
      oldStatus: locked.status,
      newStatus: locked.status,
      metadata: { receiptId },
    });
  });
  await storage.delete(receipt.storagePath);

  return buildClaimDetail(await loadClaimForMutation(claimId));
}
