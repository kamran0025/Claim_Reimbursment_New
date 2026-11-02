// Audit trail reads, scoped exactly like claim reads.
import { Role } from '@/types/enums';
import type { AuditLog } from '@/types/models';
import type { PageParams, Paginated } from '@/types/api';
import { paginate } from '@/utils/paginate';
import { currentUser, db, decorateAudit, delay, findClaimInScope, newestFirst, requireRole } from './db';

export async function listAuditForClaim(claimId: string): Promise<AuditLog[]> {
  await delay();
  findClaimInScope(claimId, currentUser());
  return db.auditLogs
    .filter((a) => a.claimId === claimId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(decorateAudit);
}

export interface AuditFilters {
  claimId?: string;
  action?: string;
}

export async function listAllAudit(filters?: AuditFilters, page?: PageParams): Promise<Paginated<AuditLog>> {
  await delay();
  requireRole(Role.FINANCE);
  const rows = db.auditLogs.filter(
    (a) => (!filters?.claimId || a.claimId.includes(filters.claimId)) && (!filters?.action || a.action === filters.action),
  );
  return paginate(newestFirst(rows).map(decorateAudit), page);
}
