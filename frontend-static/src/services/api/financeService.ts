// Finance CSV export, generated client-side from the in-memory store.
import { ClaimStatus, Role } from '@/types/enums';
import { toCsv } from '@/utils/csv';
import { db, decorateClaim, delay, requireRole } from './db';

export interface ExportFilters {
  dateFrom?: string;
  dateTo?: string;
  status?: ClaimStatus[];
}

export interface ExportResult {
  csv: string;
  filename: string;
  rowCount: number;
}

const HEADERS = ['Claim ID', 'Title', 'Claimant', 'Status', 'Total', 'Assigned Approver', 'Decided By', 'Submitted At', 'Decided At'];

export async function exportClaims(filters: ExportFilters): Promise<ExportResult> {
  await delay();
  requireRole(Role.FINANCE);
  const rows = db.claims
    .filter((c) => c.status !== ClaimStatus.DRAFT)
    .filter((c) => !filters.status?.length || filters.status.includes(c.status))
    .filter((c) => !filters.dateFrom || (c.submittedAt ?? c.createdAt).slice(0, 10) >= filters.dateFrom)
    .filter((c) => !filters.dateTo || (c.submittedAt ?? c.createdAt).slice(0, 10) <= filters.dateTo)
    .map(decorateClaim)
    .map((c) => ({
      'Claim ID': c.id,
      Title: c.title,
      Claimant: c.claimant?.name ?? '',
      Status: c.status,
      Total: c.total.toFixed(2),
      'Assigned Approver': c.assignedApprover?.name ?? '',
      'Decided By': c.decidedBy?.name ?? '',
      'Submitted At': c.submittedAt ?? '',
      'Decided At': c.decidedAt ?? '',
    }));
  const csv = rows.length ? toCsv(rows) : HEADERS.join(',');
  return { csv, filename: `claims-export-${new Date().toISOString().slice(0, 10)}.csv`, rowCount: rows.length };
}
