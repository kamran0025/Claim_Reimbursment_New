import { auditApi } from '@/services/api';
import type { AuditFilters } from '@/services/api/auditService';
import type { PageParams } from '@/types/api';
import { useFetch } from '@/lib/data';

export function useClaimAudit(claimId: string | undefined) {
  return useFetch(['audit', 'claim', claimId], () => auditApi.listAuditForClaim(claimId!), { enabled: !!claimId });
}

export function useAllAudit(filters?: AuditFilters, page?: PageParams) {
  return useFetch(['audit', 'all', filters ?? {}, page ?? {}], () => auditApi.listAllAudit(filters, page));
}
