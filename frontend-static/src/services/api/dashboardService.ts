// Per-role dashboard aggregates, computed server-side.
import type { ClaimStatus } from '@/types/enums';
import type { Claim } from '@/types/models';
import { request } from './http';

export type StatusCounts = Record<ClaimStatus, number>;

export interface ClaimantDashboard {
  counts: StatusCounts;
  recentClaims: Claim[];
}

export function getClaimantDashboard(): Promise<ClaimantDashboard> {
  return request<ClaimantDashboard>({ method: 'GET', url: '/dashboards/claimant' });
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

export function getApproverDashboard(): Promise<ApproverDashboard> {
  return request<ApproverDashboard>({ method: 'GET', url: '/dashboards/approver' });
}

export interface FinanceDashboard {
  counts: StatusCounts;
  totalApprovedAmount: number;
  totalClaims: number;
}

export function getFinanceDashboard(): Promise<FinanceDashboard> {
  return request<FinanceDashboard>({ method: 'GET', url: '/dashboards/finance' });
}
