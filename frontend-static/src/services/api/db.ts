// In-memory store that stands in for the backend. Every service in this folder
// reads/writes these arrays instead of calling `fetch` — there are no network
// requests anywhere in this build. Data resets to `./mockData.ts` on a full
// page reload; only the logged-in user id is kept in sessionStorage so a
// refresh doesn't sign you out.
import { AuditAction, ClaimStatus, Role } from '@/types/enums';
import type { AuditLog, Claim, ClaimDetail, User } from '@/types/models';
import { makeId } from '@/utils/id';
import { ApiError, ErrorCode } from './errors';
import * as seed from './mockData';

const clone = <T>(value: T): T => structuredClone(value);

export const db = {
  users: clone(seed.users),
  categories: clone(seed.categories),
  claims: clone(seed.claims),
  items: clone(seed.items),
  receipts: clone(seed.receipts),
  messages: clone(seed.messages),
  auditLogs: clone(seed.auditLogs),
};

export { FINANCE_APPROVAL_THRESHOLD } from './mockData';

/** Small artificial latency so loading states are visible, like a real API. */
export function delay(ms = 200): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
const SESSION_KEY = 'static-demo-user-id';

function readSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setSession(userId: string | null): void {
  try {
    if (userId) sessionStorage.setItem(SESSION_KEY, userId);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // storage unavailable — session just won't survive a reload
  }
}

export function currentUser(): User {
  const id = readSession();
  const user = id ? db.users.find((u) => u.id === id) : undefined;
  if (!user) throw new ApiError(ErrorCode.UNAUTHENTICATED, 'Please sign in.');
  return user;
}

export function requireRole(...roles: Role[]): User {
  const user = currentUser();
  if (!roles.includes(user.role)) throw new ApiError(ErrorCode.FORBIDDEN_ROLE, 'You do not have access to this action.');
  return user;
}

// ---------------------------------------------------------------------------
// Lookups / shaping
// ---------------------------------------------------------------------------
export function userRef(id: string | null) {
  const u = id ? db.users.find((x) => x.id === id) : undefined;
  return u ? { id: u.id, name: u.name, email: u.email, role: u.role } : null;
}

function userBrief(id: string | null) {
  const u = userRef(id);
  return u ? { id: u.id, name: u.name, email: u.email } : null;
}

export function decorateClaim(claim: Claim): Claim {
  return {
    ...claim,
    claimant: userBrief(claim.claimantId) ?? undefined,
    assignedApprover: userBrief(claim.assignedApproverId),
    decidedBy: userBrief(claim.decidedById),
    approverApprovedBy: userBrief(claim.approverApprovedById),
  };
}

export function toDetail(claim: Claim): ClaimDetail {
  const receipts = db.receipts.filter((r) => r.claimId === claim.id);
  return clone({
    ...decorateClaim(claim),
    items: db.items.filter((i) => i.claimId === claim.id),
    receipts,
    messages: db.messages
      .filter((m) => m.claimId === claim.id)
      .map((m) => ({
        ...m,
        sender: userRef(m.senderId) ?? undefined,
        attachedReceipt: m.attachedReceiptId ? (receipts.find((r) => r.id === m.attachedReceiptId) ?? null) : null,
      })),
  });
}

export function decorateAudit(log: AuditLog): AuditLog {
  return { ...log, actor: userRef(log.actorId) };
}

// ---------------------------------------------------------------------------
// Authorization scope (mirrors backend services/claimScope.ts)
// ---------------------------------------------------------------------------
export function isInScope(claim: Claim, user: User): boolean {
  if (user.role === Role.CLAIMANT) return claim.claimantId === user.id;
  if (user.role === Role.APPROVER) return claim.assignedApproverId === user.id || claim.approverApprovedById === user.id;
  return claim.status !== ClaimStatus.DRAFT;
}

export function findClaimInScope(claimId: string, user: User): Claim {
  const claim = db.claims.find((c) => c.id === claimId);
  if (!claim || !isInScope(claim, user)) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
  return claim;
}

export function findOwnedClaim(claimId: string, user: User): Claim {
  const claim = findClaimInScope(claimId, user);
  if (claim.claimantId !== user.id) throw new ApiError(ErrorCode.CLAIM_NOT_OWNED, 'Only the claimant can do this.');
  return claim;
}

// ---------------------------------------------------------------------------
// Mutation helpers
// ---------------------------------------------------------------------------
export function recalculateClaimTotal(claim: Claim): void {
  claim.total = db.items.filter((i) => i.claimId === claim.id).reduce((sum, i) => sum + i.amount, 0);
  claim.requiresFinanceApproval = claim.total > seed.FINANCE_APPROVAL_THRESHOLD;
  claim.updatedAt = nowIso();
}

export function recordAudit(
  claimId: string,
  actorId: string | null,
  action: AuditAction,
  oldStatus: ClaimStatus | null,
  newStatus: ClaimStatus | null,
  metadata: Record<string, unknown> | null = null,
): void {
  db.auditLogs.push({ id: makeId('a'), claimId, actorId, action, oldStatus, newStatus, metadata, createdAt: nowIso() });
}

export function newestFirst<T extends { createdAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
