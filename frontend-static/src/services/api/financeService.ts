// Finance CSV export (streamed by the server as text/csv) and the
// approval-reminder trigger.
import type { ClaimStatus } from '@/types/enums';
import { request, requestRaw } from './http';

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

function filenameFrom(disposition: unknown): string | null {
  if (typeof disposition !== 'string') return null;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Counts CSV records (minus the header), respecting quoted newlines. */
function countRows(csv: string): number {
  let rows = 0;
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === '\n' && !inQuotes) rows++;
  }
  if (csv.length && !csv.endsWith('\n')) rows++;
  return Math.max(rows - 1, 0);
}

export async function exportClaims(filters: ExportFilters): Promise<ExportResult> {
  const { data: csv, headers } = await requestRaw<string>({
    method: 'GET',
    url: '/finance/export',
    params: filters,
    responseType: 'text',
    headers: { Accept: 'text/csv' },
  });
  return {
    csv,
    filename: filenameFrom(headers['content-disposition']) ?? `claims-export-${new Date().toISOString().slice(0, 10)}.csv`,
    rowCount: countRows(csv),
  };
}

export interface ReminderRunResult {
  claimsReminded: number;
  emailsSent: number;
  emailsFailed: number;
}

/**
 * Runs the approval-reminder job now (it otherwise runs on the server's cron).
 * `ignoreSchedule` reminds on every pending claim, not just overdue ones.
 */
export function runApprovalReminders(options: { ignoreSchedule?: boolean } = {}): Promise<ReminderRunResult> {
  return request<ReminderRunResult>({ method: 'POST', url: '/finance/reminders/run', data: { ignoreSchedule: !!options.ignoreSchedule } });
}
