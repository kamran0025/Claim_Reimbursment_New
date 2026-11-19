// Claim CRUD, line items, receipts, submit/resubmit/cancel, decisions and
// reassignment against the real backend (see Backend/API.md). All business
// rules (state machine, scoping, ownership) are enforced server-side; the
// exported signatures are unchanged from the old mock layer.
import { Role } from '@/types/enums';
import type { ClaimStatus } from '@/types/enums';
import type { Claim, ClaimDetail, ClaimMessage, Receipt } from '@/types/models';
import type { PageParams, Paginated } from '@/types/api';
import { ApiError, ErrorCode } from './errors';
import { API_BASE_URL, request } from './http';
import { listActiveApprovers } from './usersService';

const claimUrl = (claimId: string, ...rest: string[]) =>
  ['/claims', claimId, ...rest].map((part, i) => (i === 0 ? part : encodeURIComponent(part))).join('/');

/**
 * Receipts are streamed by `GET /claims/:id/receipts/:receiptId` (never a
 * static file). If the server didn't include a `url`, point at that
 * endpoint — the auth cookie rides along on <img>/<a> loads.
 */
function withReceiptUrl(receipt: Receipt): Receipt {
  const path = receipt.url || claimUrl(receipt.claimId, 'receipts', receipt.id);
  // The server returns a path relative to the API; resolve it against the API
  // origin, or the browser would request it from the frontend's own origin.
  const url = /^(https?:|blob:|data:)/.test(path) ? path : `${API_BASE_URL}${path}`;
  return { ...receipt, url };
}

function normalizeDetail(detail: ClaimDetail): ClaimDetail {
  return {
    ...detail,
    receipts: (detail.receipts ?? []).map(withReceiptUrl),
    messages: (detail.messages ?? []).map((m) => (m.attachedReceipt ? { ...m, attachedReceipt: withReceiptUrl(m.attachedReceipt) } : m)),
  };
}

async function detailRequest(config: Parameters<typeof request>[0]): Promise<ClaimDetail> {
  return normalizeDetail(await request<ClaimDetail>(config));
}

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

export function listClaims(filters?: ClaimFilters, page?: PageParams): Promise<Paginated<Claim>> {
  return request<Paginated<Claim>>({ method: 'GET', url: '/claims', params: { ...filters, ...page } });
}

export function getClaim(claimId: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'GET', url: claimUrl(claimId) });
}

export interface CreateClaimInput {
  title: string;
}

export function createClaim(input: CreateClaimInput): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: '/claims', data: { title: input.title.trim() } });
}

export interface UpdateClaimInput {
  title?: string;
}

export function updateClaim(claimId: string, input: UpdateClaimInput): Promise<ClaimDetail> {
  const data = input.title !== undefined ? { title: input.title.trim() } : {};
  return detailRequest({ method: 'PATCH', url: claimUrl(claimId), data });
}

// ---------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------
export interface ClaimItemInput {
  expenseDate: string;
  categoryId: string;
  description: string;
  amount: number;
  merchant?: string;
}

function itemBody(input: ClaimItemInput) {
  return { ...input, merchant: input.merchant?.trim() || undefined };
}

export function addItem(claimId: string, input: ClaimItemInput): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'items'), data: itemBody(input) });
}

export function updateItem(claimId: string, itemId: string, input: ClaimItemInput): Promise<ClaimDetail> {
  return detailRequest({ method: 'PATCH', url: claimUrl(claimId, 'items', itemId), data: itemBody(input) });
}

export function deleteItem(claimId: string, itemId: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'DELETE', url: claimUrl(claimId, 'items', itemId) });
}

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------
export interface ReceiptInput {
  file: File;
  claimItemId?: string | null;
}

function receiptForm(input: ReceiptInput): FormData {
  const form = new FormData();
  form.append('file', input.file);
  if (input.claimItemId) form.append('claimItemId', input.claimItemId);
  return form;
}

/**
 * Uploads a receipt. API.md doesn't pin the response shape, so this accepts
 * either the bare `Receipt` or the updated `ClaimDetail`.
 */
async function uploadReceipt(claimId: string, input: ReceiptInput): Promise<Receipt | ClaimDetail> {
  // Let the browser set the multipart boundary.
  return request<Receipt | ClaimDetail>({ method: 'POST', url: claimUrl(claimId, 'receipts'), data: receiptForm(input) });
}

export async function addReceipt(claimId: string, input: ReceiptInput): Promise<ClaimDetail> {
  const result = await uploadReceipt(claimId, input);
  return 'items' in result ? normalizeDetail(result) : getClaim(claimId);
}

export async function deleteReceipt(claimId: string, receiptId: string): Promise<ClaimDetail> {
  const result = await request<ClaimDetail | { id: string } | null>({ method: 'DELETE', url: claimUrl(claimId, 'receipts', receiptId) });
  return result && 'items' in result ? normalizeDetail(result) : getClaim(claimId);
}

// ---------------------------------------------------------------------------
// Submit / resubmit / cancel
// ---------------------------------------------------------------------------

/**
 * The backend requires `assignedApproverId` on submit/resubmit. Use the one
 * passed in; otherwise keep the claim's current approver if still active
 * (resubmit), else fall back to the first active approver.
 */
async function resolveApprover(claimId: string, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const [approvers, claim] = await Promise.all([listActiveApprovers(), getClaim(claimId)]);
  const active = approvers.filter((a) => a.role === Role.APPROVER && a.isActive);
  const current = claim.assignedApproverId && active.find((a) => a.id === claim.assignedApproverId);
  if (current) return current.id;
  if (!active.length) throw new ApiError(ErrorCode.NO_APPROVER_AVAILABLE, 'No active approver is available.');
  return active[0].id;
}

export async function submitClaim(claimId: string, assignedApproverId?: string): Promise<ClaimDetail> {
  const approverId = await resolveApprover(claimId, assignedApproverId);
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'submit'), data: { assignedApproverId: approverId } });
}

export async function resubmitClaim(claimId: string, assignedApproverId?: string): Promise<ClaimDetail> {
  const approverId = await resolveApprover(claimId, assignedApproverId);
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'resubmit'), data: { assignedApproverId: approverId } });
}

export function cancelClaim(claimId: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'cancel') });
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------
export function approveClaim(claimId: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'approve') });
}

export function rejectClaim(claimId: string, reason: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'reject'), data: { reason: reason?.trim() } });
}

export function requestInfo(claimId: string, message: string): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'request-info'), data: { message: message?.trim() } });
}

export interface RespondToInfoRequestInput {
  message: string;
  receiptFile?: File | null;
}

/**
 * Two calls, per API.md's integration note: upload the receipt first to get
 * its id, then post the response with it as `attachedReceiptId`.
 */
export async function respondToInfoRequest(claimId: string, input: RespondToInfoRequestInput): Promise<ClaimDetail> {
  const message = input.message?.trim();
  if (!message) throw new ApiError(ErrorCode.INFO_RESPONSE_MESSAGE_REQUIRED, 'A response message is required.');

  let attachedReceiptId: string | undefined;
  if (input.receiptFile) {
    const before = await getClaim(claimId);
    const uploaded = await uploadReceipt(claimId, { file: input.receiptFile, claimItemId: null });
    if ('items' in uploaded) {
      // Server returned the claim detail: the new receipt is the one that wasn't there before.
      const known = new Set(before.receipts.map((r) => r.id));
      attachedReceiptId = uploaded.receipts.find((r) => !known.has(r.id))?.id;
    } else {
      attachedReceiptId = uploaded.id;
    }
  }

  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'respond-info'), data: { message, attachedReceiptId } });
}

export function listMessages(claimId: string): Promise<ClaimMessage[]> {
  return request<ClaimMessage[]>({ method: 'GET', url: claimUrl(claimId, 'messages') });
}

// ---------------------------------------------------------------------------
// Approver delegation
// ---------------------------------------------------------------------------
export interface ReassignClaimInput {
  toApproverId: string;
  reason?: string;
}

export function reassignClaim(claimId: string, input: ReassignClaimInput): Promise<ClaimDetail> {
  return detailRequest({ method: 'POST', url: claimUrl(claimId, 'reassign'), data: input });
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

export function reassignClaimsBulk(input: BulkReassignClaimsInput): Promise<BulkReassignResult> {
  const { claimIds, fromApproverId, ...rest } = input;
  const data = claimIds?.length ? { ...rest, claimIds } : { ...rest, ...(fromApproverId && { fromApproverId }) };
  return request<BulkReassignResult>({ method: 'POST', url: '/claims/reassign', data });
}
