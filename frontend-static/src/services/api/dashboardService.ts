// Per-role dashboard aggregates, computed from the in-memory store.
import { ClaimStatus, Role } from '@/types/enums';
import type { Claim } from '@/types/models';
import { db, decorateClaim, delay, isInScope, requireRole } from './db';

export type StatusCounts = Record<ClaimStatus, number>;

function countByStatus(claims: Claim[]): StatusCounts {
  const counts = Object.fromEntries(Object.values(ClaimStatus).map((s) => [s, 0])) as StatusCounts;
  for (const c of claims) counts[c.status] += 1;
  return counts;
}

const byUpdatedDesc = (a: Claim, b: Claim) => b.updatedAt.localeCompare(a.updatedAt);

export interface ClaimantDashboard {
  counts: StatusCounts;
  recentClaims: Claim[];
}

export async function getClaimantDashboard(): Promise<ClaimantDashboard> {
  await delay();
  const user = requireRole(Role.CLAIMANT);
  const mine = db.claims.filter((c) => c.claimantId === user.id);
  return { counts: countByStatus(mine), recentClaims: [...mine].sort(byUpdatedDesc).slice(0, 5).map(decorateClaim) };
}

export interface ApproverDashboard {
  pendingCount: number;
  infoRequestedCount: number;
  approvedToday: number;
  rejectedCount: number;
  /** Claims I approved that are above the threshold and now wait on Finance. */
  awaitingFinanceCount: number;
  totalPendingAmount: number;
  pendingClaims: Claim[];
}

export async function getApproverDashboard(): Promise<ApproverDashboard> {
  await delay();
  const user = requireRole(Role.APPROVER);
  const assigned = db.claims.filter((c) => c.assignedApproverId === user.id);
  const pending = assigned.filter((c) => c.status === ClaimStatus.PENDING_APPROVAL);
  const today = new Date().toISOString().slice(0, 10);
  return {
    pendingCount: pending.length,
    infoRequestedCount: assigned.filter((c) => c.status === ClaimStatus.INFO_REQUESTED).length,
    approvedToday: db.claims.filter(
      (c) =>
        (c.decidedById === user.id && c.status === ClaimStatus.APPROVED && c.decidedAt?.slice(0, 10) === today) ||
        (c.approverApprovedById === user.id && c.approverApprovedAt?.slice(0, 10) === today),
    ).length,
    rejectedCount: db.claims.filter((c) => c.rejectedById === user.id && c.status === ClaimStatus.REJECTED).length,
    awaitingFinanceCount: db.claims.filter((c) => c.approverApprovedById === user.id && c.status === ClaimStatus.PENDING_FINANCE_APPROVAL).length,
    totalPendingAmount: pending.reduce((sum, c) => sum + c.total, 0),
    pendingClaims: [...pending].sort(byUpdatedDesc).map(decorateClaim),
  };
}

export interface FinanceDashboard {
  counts: StatusCounts;
  totalApprovedAmount: number;
  totalClaims: number;
}

export async function getFinanceDashboard(): Promise<FinanceDashboard> {
  await delay();
  const user = requireRole(Role.FINANCE);
  const visible = db.claims.filter((c) => isInScope(c, user));
  return {
    counts: countByStatus(visible),
    totalApprovedAmount: visible.filter((c) => c.status === ClaimStatus.APPROVED).reduce((sum, c) => sum + c.total, 0),
    totalClaims: visible.length,
  };
}
