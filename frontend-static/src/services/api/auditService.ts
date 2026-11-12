// Audit trail reads. Scoping (who may see which claim's trail) is enforced
// server-side.
import type { AuditLog } from '@/types/models';
import type { PageParams, Paginated } from '@/types/api';
import { request } from './http';

export function listAuditForClaim(claimId: string): Promise<AuditLog[]> {
  return request<AuditLog[]>({ method: 'GET', url: `/audit/claims/${encodeURIComponent(claimId)}` });
}

export interface AuditFilters {
  claimId?: string;
  action?: string;
}

export function listAllAudit(filters?: AuditFilters, page?: PageParams): Promise<Paginated<AuditLog>> {
  return request<Paginated<AuditLog>>({ method: 'GET', url: '/audit', params: { ...filters, ...page } });
}
