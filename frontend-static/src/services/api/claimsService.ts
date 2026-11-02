// Claim CRUD, line items, receipts, submit/resubmit/cancel, decisions and
// reassignment — all against the in-memory store in `./db.ts`. No network.
// The rules here are a lightweight copy of the backend's
// (claimStateMachine.ts / claimMutationService.ts) so the UI behaves
// realistically; the exported signatures match what the real-API frontend
// uses, so swapping these bodies for fetch calls later changes nothing else.
import { AuditAction, ClaimMessageType, ClaimStatus, Role } from '@/types/enums';
import type { Claim, ClaimDetail, ClaimItem, Receipt, User } from '@/types/models';
import type { PageParams, Paginated } from '@/types/api';
import { makeId } from '@/utils/id';
import { paginate } from '@/utils/paginate';
import { ApiError, ErrorCode } from './errors';
import {
  currentUser,
  db,
  decorateClaim,
  delay,
  findClaimInScope,
  findOwnedClaim,
  isInScope,
  nowIso,
  recalculateClaimTotal,
  recordAudit,
  toDetail,
} from './db';
import { canDecideClaim, canReassignClaim, isAtFinanceStage, isEditableStatus, isInReview } from './stateMachine';

export interface ClaimFilters {
  status?: ClaimStatus | ClaimStatus[];
  claimantId?: string;
  assignedApproverId?: string;
  decidedById?: string;
  dateFrom?: string;
  dateTo?: string;
  amountMin?: number;
  amountMax?: number;
  search?: string;
}

export async function listClaims(filters?: ClaimFilters, page?: PageParams): Promise<Paginated<Claim>> {
  await delay();
  const user = currentUser();
  const statuses = filters?.status ? (Array.isArray(filters.status) ? filters.status : [filters.status]) : [];
  const search = filters?.search?.trim().toLowerCase();
  const rows = db.claims
    .filter((c) => isInScope(c, user))
    .filter((c) => !statuses.length || statuses.includes(c.status))
    .filter((c) => !filters?.claimantId || c.claimantId === filters.claimantId)
    .filter((c) => !filters?.assignedApproverId || c.assignedApproverId === filters.assignedApproverId)
    .filter((c) => !filters?.decidedById || c.decidedById === filters.decidedById)
    .filter((c) => !filters?.dateFrom || c.createdAt.slice(0, 10) >= filters.dateFrom)
    .filter((c) => !filters?.dateTo || c.createdAt.slice(0, 10) <= filters.dateTo)
    .filter((c) => filters?.amountMin == null || c.total >= filters.amountMin)
    .filter((c) => filters?.amountMax == null || c.total <= filters.amountMax)
    .filter((c) => !search || c.title.toLowerCase().includes(search))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(decorateClaim);
  return paginate(rows, page);
}

export async function getClaim(claimId: string): Promise<ClaimDetail> {
  await delay();
  return toDetail(findClaimInScope(claimId, currentUser()));
}

export interface CreateClaimInput {
  title: string;
}

export async function createClaim(input: CreateClaimInput): Promise<ClaimDetail> {
  await delay();
  const user = currentUser();
  if (user.role !== Role.CLAIMANT) throw new ApiError(ErrorCode.FORBIDDEN_ROLE, 'This action requires the CLAIMANT role.');
  const now = nowIso();
  const claim: Claim = {
    id: makeId('c'),
    claimantId: user.id,
    title: input.title.trim(),
    status: ClaimStatus.DRAFT,
    total: 0,
    assignedApproverId: null,
    decidedById: null,
    decidedAt: null,
    approverApprovedById: null,
    approverApprovedAt: null,
    requiresFinanceApproval: false,
    submissionCycle: 1,
    rejectionReason: null,
    rejectedById: null,
    rejectedAt: null,
    submittedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.claims.push(claim);
  recordAudit(claim.id, user.id, AuditAction.CLAIM_CREATED, null, ClaimStatus.DRAFT, { title: claim.title });
  return toDetail(claim);
}

export interface UpdateClaimInput {
  title?: string;
}

function editableOwnedClaim(claimId: string): { user: User; claim: Claim } {
  const user = currentUser();
  const claim = findOwnedClaim(claimId, user);
  if (!isEditableStatus(claim.status)) {
    throw new ApiError(ErrorCode.CLAIM_NOT_EDITABLE, `Claims in ${claim.status} cannot be edited.`);
  }
  return { user, claim };
}

export async function updateClaim(claimId: string, input: UpdateClaimInput): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = editableOwnedClaim(claimId);
  if (input.title !== undefined) claim.title = input.title.trim();
  claim.updatedAt = nowIso();
  recordAudit(claim.id, user.id, AuditAction.CLAIM_UPDATED, claim.status, claim.status, { title: claim.title });
  return toDetail(claim);
}

export interface ClaimItemInput {
  expenseDate: string;
  categoryId: string;
  description: string;
  amount: number;
  merchant?: string;
}

function applyItemInput(item: ClaimItem, input: ClaimItemInput): void {
  const category = db.categories.find((c) => c.id === input.categoryId);
  if (!category) throw new ApiError(ErrorCode.CATEGORY_NOT_FOUND, 'Category not found.');
  item.expenseDate = input.expenseDate;
  item.categoryId = category.id;
  item.category = category.name;
  item.categoryLimit = category.maxAmount;
  item.isOverLimit = category.maxAmount != null && input.amount > category.maxAmount;
  item.description = input.description;
  item.amount = input.amount;
  item.merchant = input.merchant || undefined;
  item.updatedAt = nowIso();
}

function findItem(claimId: string, itemId: string): ClaimItem {
  const item = db.items.find((i) => i.id === itemId && i.claimId === claimId);
  if (!item) throw new ApiError(ErrorCode.ITEM_NOT_FOUND, 'Line item not found.');
  return item;
}

export async function addItem(claimId: string, input: ClaimItemInput): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = editableOwnedClaim(claimId);
  const item = { id: makeId('i'), claimId, createdAt: nowIso() } as ClaimItem;
  applyItemInput(item, input);
  db.items.push(item);
  recalculateClaimTotal(claim);
  recordAudit(claim.id, user.id, AuditAction.ITEM_ADDED, claim.status, claim.status, { itemId: item.id, amount: item.amount });
  return toDetail(claim);
}

export async function updateItem(claimId: string, itemId: string, input: ClaimItemInput): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = editableOwnedClaim(claimId);
  applyItemInput(findItem(claimId, itemId), input);
  recalculateClaimTotal(claim);
  recordAudit(claim.id, user.id, AuditAction.ITEM_UPDATED, claim.status, claim.status, { itemId, amount: input.amount });
  return toDetail(claim);
}

export async function deleteItem(claimId: string, itemId: string): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = editableOwnedClaim(claimId);
  findItem(claimId, itemId);
  db.items = db.items.filter((i) => i.id !== itemId);
  for (const r of db.receipts) if (r.claimItemId === itemId) r.claimItemId = null;
  recalculateClaimTotal(claim);
  recordAudit(claim.id, user.id, AuditAction.ITEM_DELETED, claim.status, claim.status, { itemId });
  return toDetail(claim);
}

// ---------------------------------------------------------------------------
// Receipts — kept in memory as blob URLs (gone after a page reload).
// ---------------------------------------------------------------------------
export interface ReceiptInput {
  file: File;
  claimItemId?: string | null;
}

function storeReceipt(claim: Claim, user: User, input: ReceiptInput): Receipt {
  const receipt: Receipt = {
    id: makeId('r'),
    claimId: claim.id,
    claimItemId: input.claimItemId ?? null,
    fileName: input.file.name,
    mimeType: input.file.type || 'application/octet-stream',
    fileSize: input.file.size,
    uploadedById: user.id,
    createdAt: nowIso(),
    url: URL.createObjectURL(input.file),
  };
  db.receipts.push(receipt);
  recordAudit(claim.id, user.id, AuditAction.RECEIPT_UPLOADED, claim.status, claim.status, { receiptId: receipt.id, fileName: receipt.fileName });
  return receipt;
}

export async function addReceipt(claimId: string, input: ReceiptInput): Promise<ClaimDetail> {
  await delay();
  const user = currentUser();
  const claim = findOwnedClaim(claimId, user);
  if (!isEditableStatus(claim.status) && claim.status !== ClaimStatus.INFO_REQUESTED) {
    throw new ApiError(ErrorCode.CLAIM_NOT_EDITABLE, `Receipts cannot be added to a claim in ${claim.status}.`);
  }
  if (input.claimItemId) findItem(claimId, input.claimItemId);
  storeReceipt(claim, user, input);
  return toDetail(claim);
}

export async function deleteReceipt(claimId: string, receiptId: string): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = editableOwnedClaim(claimId);
  const receipt = db.receipts.find((r) => r.id === receiptId && r.claimId === claimId);
  if (!receipt) throw new ApiError(ErrorCode.RECEIPT_NOT_FOUND, 'Receipt not found.');
  db.receipts = db.receipts.filter((r) => r.id !== receiptId);
  if (receipt.url.startsWith('blob:')) URL.revokeObjectURL(receipt.url);
  recordAudit(claim.id, user.id, AuditAction.RECEIPT_DELETED, claim.status, claim.status, { receiptId, fileName: receipt.fileName });
  return toDetail(claim);
}

// ---------------------------------------------------------------------------
// Submit / resubmit / cancel
// ---------------------------------------------------------------------------
const OPEN_STATUSES: ClaimStatus[] = [ClaimStatus.PENDING_APPROVAL, ClaimStatus.INFO_REQUESTED];

function activeApprovers(): User[] {
  return db.users.filter((u) => u.role === Role.APPROVER && u.isActive);
}

function pickLeastLoadedApprover(): string {
  const approvers = activeApprovers();
  if (!approvers.length) throw new ApiError(ErrorCode.NO_APPROVER_AVAILABLE, 'No active approver is available.');
  const load = (id: string) => db.claims.filter((c) => c.assignedApproverId === id && OPEN_STATUSES.includes(c.status)).length;
  return [...approvers].sort((a, b) => load(a.id) - load(b.id))[0].id;
}

function submit(claimId: string, isResubmit: boolean): ClaimDetail {
  const user = currentUser();
  const claim = findOwnedClaim(claimId, user);
  const expected = isResubmit ? ClaimStatus.REJECTED : ClaimStatus.DRAFT;
  if (claim.status !== expected) {
    throw new ApiError(ErrorCode.CLAIM_INVALID_TRANSITION, `Cannot ${isResubmit ? 'resubmit' : 'submit'} a claim in ${claim.status}.`);
  }
  if (!db.items.some((i) => i.claimId === claimId)) {
    throw new ApiError(ErrorCode.CLAIM_EMPTY_ITEMS, 'Add at least one line item before submitting.');
  }
  const keepApprover = isResubmit && claim.assignedApproverId && activeApprovers().some((a) => a.id === claim.assignedApproverId);
  const oldStatus = claim.status;
  const now = nowIso();
  Object.assign(claim, {
    status: ClaimStatus.PENDING_APPROVAL,
    assignedApproverId: keepApprover ? claim.assignedApproverId : pickLeastLoadedApprover(),
    submissionCycle: isResubmit ? claim.submissionCycle + 1 : claim.submissionCycle,
    submittedAt: now,
    decidedById: null,
    decidedAt: null,
    approverApprovedById: null,
    approverApprovedAt: null,
    rejectionReason: null,
    rejectedById: null,
    rejectedAt: null,
  });
  recalculateClaimTotal(claim);
  recordAudit(claim.id, user.id, isResubmit ? AuditAction.CLAIM_RESUBMITTED : AuditAction.CLAIM_SUBMITTED, oldStatus, claim.status, {
    total: claim.total,
    submissionCycle: claim.submissionCycle,
    assignedApproverId: claim.assignedApproverId,
  });
  return toDetail(claim);
}

export async function submitClaim(claimId: string): Promise<ClaimDetail> {
  await delay();
  return submit(claimId, false);
}

export async function resubmitClaim(claimId: string): Promise<ClaimDetail> {
  await delay();
  return submit(claimId, true);
}

export async function cancelClaim(claimId: string): Promise<ClaimDetail> {
  await delay();
  const user = currentUser();
  const claim = findOwnedClaim(claimId, user);
  const cancellable: ClaimStatus[] = [ClaimStatus.DRAFT, ClaimStatus.REJECTED, ClaimStatus.PENDING_APPROVAL];
  if (!cancellable.includes(claim.status) || claim.approverApprovedById) {
    throw new ApiError(ErrorCode.CLAIM_NOT_CANCELLABLE, `Claims in ${claim.status} cannot be cancelled.`);
  }
  const oldStatus = claim.status;
  claim.status = ClaimStatus.CANCELLED;
  claim.updatedAt = nowIso();
  recordAudit(claim.id, user.id, AuditAction.CLAIM_CANCELLED, oldStatus, claim.status);
  return toDetail(claim);
}

// ---------------------------------------------------------------------------
// Decisions — approve / reject / request-info (assigned approver OR
// Finance), and respond-info (claimant only).
// ---------------------------------------------------------------------------
function decidableClaim(claimId: string): { user: User; claim: Claim } {
  const user = currentUser();
  if (user.role === Role.CLAIMANT) throw new ApiError(ErrorCode.FORBIDDEN_ROLE, 'Claimants cannot decide claims.');
  const claim = findClaimInScope(claimId, user);
  if (!isInReview(claim.status)) {
    throw new ApiError(ErrorCode.CLAIM_INVALID_TRANSITION, `Claims in ${claim.status} cannot be decided.`);
  }
  if (user.role === Role.APPROVER && isAtFinanceStage(claim)) {
    throw new ApiError(ErrorCode.FINANCE_APPROVAL_REQUIRED, 'This claim is waiting on Finance approval.');
  }
  if (!canDecideClaim(claim, user)) throw new ApiError(ErrorCode.CLAIM_NOT_ASSIGNED, 'This claim is not assigned to you.');
  return { user, claim };
}

export async function approveClaim(claimId: string): Promise<ClaimDetail> {
  await delay();
  const { user, claim } = decidableClaim(claimId);
  const oldStatus = claim.status;
  const now = nowIso();
  recalculateClaimTotal(claim);
  if (user.role === Role.APPROVER && claim.requiresFinanceApproval) {
    Object.assign(claim, { status: ClaimStatus.PENDING_FINANCE_APPROVAL, approverApprovedById: user.id, approverApprovedAt: now });
    recordAudit(claim.id, user.id, AuditAction.CLAIM_ESCALATED, oldStatus, claim.status, { total: claim.total });
  } else {
    Object.assign(claim, { status: ClaimStatus.APPROVED, decidedById: user.id, decidedAt: now });
    recordAudit(claim.id, user.id, AuditAction.CLAIM_APPROVED, oldStatus, claim.status, { total: claim.total });
  }
  return toDetail(claim);
}

export async function rejectClaim(claimId: string, reason: string): Promise<ClaimDetail> {
  await delay();
  if (!reason?.trim()) throw new ApiError(ErrorCode.REJECTION_REASON_REQUIRED, 'A rejection reason is required.');
  const { user, claim } = decidableClaim(claimId);
  const oldStatus = claim.status;
  const now = nowIso();
  Object.assign(claim, {
    status: ClaimStatus.REJECTED,
    decidedById: user.id,
    decidedAt: now,
    rejectionReason: reason.trim(),
    rejectedById: user.id,
    rejectedAt: now,
    updatedAt: now,
  });
  recordAudit(claim.id, user.id, AuditAction.CLAIM_REJECTED, oldStatus, claim.status, { reason: claim.rejectionReason });
  return toDetail(claim);
}

export async function requestInfo(claimId: string, message: string): Promise<ClaimDetail> {
  await delay();
  if (!message?.trim()) throw new ApiError(ErrorCode.INFO_REQUEST_MESSAGE_REQUIRED, 'A message is required.');
  const { user, claim } = decidableClaim(claimId);
  const oldStatus = claim.status;
  const now = nowIso();
  db.messages.push({ id: makeId('m'), claimId, senderId: user.id, type: ClaimMessageType.INFO_REQUEST, message: message.trim(), attachedReceiptId: null, createdAt: now });
  claim.status = ClaimStatus.INFO_REQUESTED;
  claim.updatedAt = now;
  recordAudit(claim.id, user.id, AuditAction.CLAIM_INFO_REQUESTED, oldStatus, claim.status, { message: message.trim() });
  return toDetail(claim);
}

export interface RespondToInfoRequestInput {
  message: string;
  receiptFile?: File | null;
}

export async function respondToInfoRequest(claimId: string, input: RespondToInfoRequestInput): Promise<ClaimDetail> {
  await delay();
  if (!input.message?.trim()) throw new ApiError(ErrorCode.INFO_RESPONSE_MESSAGE_REQUIRED, 'A response message is required.');
  const user = currentUser();
  const claim = findOwnedClaim(claimId, user);
  if (claim.status !== ClaimStatus.INFO_REQUESTED) {
    throw new ApiError(ErrorCode.CLAIM_NOT_INFO_REQUESTED, 'This claim has no open info request.');
  }
  const receipt = input.receiptFile ? storeReceipt(claim, user, { file: input.receiptFile, claimItemId: null }) : null;
  const now = nowIso();
  db.messages.push({ id: makeId('m'), claimId, senderId: user.id, type: ClaimMessageType.RESPONSE, message: input.message.trim(), attachedReceiptId: receipt?.id ?? null, createdAt: now });
  // Back to whichever stage asked: Finance stage if the approver already signed off.
  claim.status = claim.approverApprovedById ? ClaimStatus.PENDING_FINANCE_APPROVAL : ClaimStatus.PENDING_APPROVAL;
  claim.updatedAt = now;
  recordAudit(claim.id, user.id, AuditAction.CLAIM_INFO_RESPONDED, ClaimStatus.INFO_REQUESTED, claim.status);
  return toDetail(claim);
}

// ---------------------------------------------------------------------------
// Approver delegation — the assigned approver or Finance hands claims to
// another approver.
// ---------------------------------------------------------------------------
export interface ReassignClaimInput {
  toApproverId: string;
  reason?: string;
}

function reassignOne(claim: Claim, user: User, input: ReassignClaimInput): void {
  if (!canReassignClaim(claim, user)) {
    throw new ApiError(ErrorCode.CLAIM_NOT_REASSIGNABLE, `Claim "${claim.title}" cannot be reassigned.`);
  }
  if (!activeApprovers().some((a) => a.id === input.toApproverId)) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Choose an active approver.');
  }
  if (claim.assignedApproverId === input.toApproverId) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'The claim is already assigned to that approver.');
  }
  const from = claim.assignedApproverId;
  const fromName = db.users.find((u) => u.id === from)?.name ?? 'unassigned';
  const toName = db.users.find((u) => u.id === input.toApproverId)?.name ?? input.toApproverId;
  const now = nowIso();
  claim.assignedApproverId = input.toApproverId;
  claim.updatedAt = now;
  db.messages.push({
    id: makeId('m'),
    claimId: claim.id,
    senderId: null,
    type: ClaimMessageType.APPROVER_CHANGED,
    message: `Approver changed from ${fromName} to ${toName}${input.reason ? `: ${input.reason}` : '.'}`,
    attachedReceiptId: null,
    createdAt: now,
  });
  recordAudit(claim.id, user.id, AuditAction.CLAIM_REASSIGNED, claim.status, claim.status, {
    fromApproverId: from,
    toApproverId: input.toApproverId,
    reason: input.reason ?? null,
  });
}

export async function reassignClaim(claimId: string, input: ReassignClaimInput): Promise<ClaimDetail> {
  await delay();
  const user = currentUser();
  const claim = findClaimInScope(claimId, user);
  reassignOne(claim, user, input);
  return toDetail(claim);
}

/** Either `claimIds`, or every open claim of `fromApproverId` (defaults to the calling approver). */
export interface BulkReassignClaimsInput extends ReassignClaimInput {
  claimIds?: string[];
  fromApproverId?: string;
}

export interface BulkReassignResult {
  reassignedCount: number;
  claimIds: string[];
  toApproverId: string;
}

export async function reassignClaimsBulk(input: BulkReassignClaimsInput): Promise<BulkReassignResult> {
  await delay();
  const user = currentUser();
  const targets = input.claimIds?.length
    ? input.claimIds.map((id) => findClaimInScope(id, user))
    : db.claims.filter(
        (c) => c.assignedApproverId === (input.fromApproverId ?? user.id) && isInScope(c, user) && canReassignClaim(c, user),
      );
  // Validate everything first so a bad claim leaves nothing half-done.
  for (const claim of targets) {
    if (!canReassignClaim(claim, user)) throw new ApiError(ErrorCode.CLAIM_NOT_REASSIGNABLE, `Claim "${claim.title}" cannot be reassigned.`);
  }
  const moved = targets.filter((c) => c.assignedApproverId !== input.toApproverId);
  for (const claim of moved) reassignOne(claim, user, input);
  return { reassignedCount: moved.length, claimIds: moved.map((c) => c.id), toApproverId: input.toApproverId };
}
