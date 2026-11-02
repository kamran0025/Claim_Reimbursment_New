// Static seed data for the API-free build of this app. Mirrors
// `backend/prisma/seed.ts` (same users, categories and claims) so the UI looks
// the same as it does against the real backend. Loaded into the in-memory
// store in `./db.ts` on page load — nothing here is ever fetched.
import { AuditAction, ClaimMessageType, ClaimStatus, Role } from '@/types/enums';
import type { AuditLog, Claim, ClaimItem, ClaimMessage, ExpenseCategory, Receipt, User } from '@/types/models';

/** Mirrors the backend's FINANCE_APPROVAL_THRESHOLD (INR). */
export const FINANCE_APPROVAL_THRESHOLD = 25000;

function daysAgo(n: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const users: User[] = [
  { id: 'u_finance1', name: 'Neha Kulkarni', email: 'finance@example.com', role: Role.FINANCE },
  { id: 'u_approver1', name: 'Arjun Mehta', email: 'approver1@example.com', role: Role.APPROVER },
  { id: 'u_approver2', name: 'Kavita Rao', email: 'approver2@example.com', role: Role.APPROVER },
  { id: 'u_approver3', name: 'Sanjay Iyer', email: 'approver3@example.com', role: Role.APPROVER },
  { id: 'u_employee1', name: 'Rahul Sharma', email: 'employee1@example.com', role: Role.CLAIMANT },
  { id: 'u_employee2', name: 'Ananya Gupta', email: 'employee2@example.com', role: Role.CLAIMANT },
  { id: 'u_employee3', name: 'Vikram Singh', email: 'employee3@example.com', role: Role.CLAIMANT },
].map((u) => ({ ...u, isActive: true, createdAt: daysAgo(200), updatedAt: daysAgo(200) }));

const categoryLimits: Record<string, number> = {
  Travel: 15000,
  Lodging: 5000,
  Meals: 2000,
  Training: 10000,
  Supplies: 2000,
  Software: 5000,
  'Client Entertainment': 5000,
  Other: 2000,
};

export const categories: ExpenseCategory[] = Object.entries(categoryLimits).map(([name, maxAmount]) => ({
  id: `cat_${name.toLowerCase().replace(/\s+/g, '_')}`,
  name,
  maxAmount,
  createdAt: daysAgo(200),
  updatedAt: daysAgo(200),
}));

const catId = (name: string) => `cat_${name.toLowerCase().replace(/\s+/g, '_')}`;

function claim(c: Partial<Claim> & Pick<Claim, 'id' | 'claimantId' | 'title' | 'status' | 'createdAt' | 'updatedAt'>): Claim {
  return {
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
    ...c,
  };
}

let itemSeq = 0;
function item(claimId: string, category: string, description: string, amount: number, merchant: string, expenseDaysAgo: number, createdDaysAgo: number): ClaimItem {
  itemSeq += 1;
  const limit = categoryLimits[category] ?? null;
  return {
    id: `i_seed_${itemSeq}`,
    claimId,
    expenseDate: daysAgo(expenseDaysAgo).slice(0, 10),
    categoryId: catId(category),
    category,
    categoryLimit: limit,
    isOverLimit: limit != null && amount > limit,
    description,
    amount,
    merchant,
    createdAt: daysAgo(createdDaysAgo),
    updatedAt: daysAgo(createdDaysAgo),
  };
}

let auditSeq = 0;
function audit(claimId: string, actorId: string | null, action: AuditAction, createdAt: string, oldStatus: ClaimStatus | null, newStatus: ClaimStatus | null, metadata: Record<string, unknown> | null = null): AuditLog {
  auditSeq += 1;
  return { id: `a_seed_${auditSeq}`, claimId, actorId, action, oldStatus, newStatus, metadata, createdAt };
}

export const claims: Claim[] = [
  claim({ id: 'c_draft_1', claimantId: 'u_employee1', title: 'Client site visit — Pune', status: ClaimStatus.DRAFT, createdAt: daysAgo(2), updatedAt: daysAgo(2) }),
  claim({
    id: 'c_pending_1', claimantId: 'u_employee2', title: 'Annual conference — Bengaluru', status: ClaimStatus.PENDING_APPROVAL,
    assignedApproverId: 'u_approver1', submittedAt: daysAgo(1), createdAt: daysAgo(4), updatedAt: daysAgo(1),
  }),
  claim({
    id: 'c_info_1', claimantId: 'u_employee1', title: 'Software subscription reimbursement', status: ClaimStatus.INFO_REQUESTED,
    assignedApproverId: 'u_approver2', submittedAt: daysAgo(3), createdAt: daysAgo(6), updatedAt: daysAgo(1),
  }),
  claim({
    id: 'c_rejected_1', claimantId: 'u_employee3', title: 'Client dinner reimbursement', status: ClaimStatus.REJECTED,
    assignedApproverId: 'u_approver1', decidedById: 'u_approver1', decidedAt: daysAgo(2),
    rejectionReason: 'Please split personal and client guests across separate line items.', rejectedById: 'u_approver1', rejectedAt: daysAgo(2),
    submittedAt: daysAgo(4), createdAt: daysAgo(6), updatedAt: daysAgo(2),
  }),
  claim({
    id: 'c_approved_1', claimantId: 'u_employee2', title: 'Office supplies — Q3', status: ClaimStatus.APPROVED,
    assignedApproverId: 'u_approver3', decidedById: 'u_finance1', decidedAt: daysAgo(1), submittedAt: daysAgo(3), createdAt: daysAgo(5), updatedAt: daysAgo(1),
  }),
  claim({ id: 'c_cancelled_1', claimantId: 'u_employee1', title: 'Duplicate travel claim', status: ClaimStatus.CANCELLED, createdAt: daysAgo(10), updatedAt: daysAgo(9) }),
  claim({
    id: 'c_resubmitted_1', claimantId: 'u_employee3', title: 'Team offsite — Goa', status: ClaimStatus.PENDING_APPROVAL,
    assignedApproverId: 'u_approver2', submissionCycle: 2, submittedAt: daysAgo(1), createdAt: daysAgo(12), updatedAt: daysAgo(1),
  }),
  claim({
    id: 'c_finance_1', claimantId: 'u_employee2', title: 'Leadership training programme — Delhi', status: ClaimStatus.PENDING_FINANCE_APPROVAL,
    assignedApproverId: 'u_approver3', approverApprovedById: 'u_approver3', approverApprovedAt: daysAgo(1), requiresFinanceApproval: true,
    submittedAt: daysAgo(3), createdAt: daysAgo(5), updatedAt: daysAgo(1),
  }),
];

export const items: ClaimItem[] = [
  item('c_draft_1', 'Travel', 'Cab to client office', 850, 'Ola', 3, 2),
  item('c_draft_1', 'Meals', 'Lunch with client', 620, 'Barbeque Nation', 3, 2),
  item('c_pending_1', 'Lodging', 'Hotel, 2 nights', 6400, 'Taj Vivanta', 5, 4),
  item('c_pending_1', 'Travel', 'Flight tickets', 9800, 'IndiGo', 4, 4),
  item('c_info_1', 'Software', 'Annual IDE license', 4200, 'JetBrains', 7, 6),
  item('c_rejected_1', 'Meals', 'Dinner with client + guests', 5400, 'The Table', 5, 6),
  item('c_approved_1', 'Supplies', 'Notebooks, pens, whiteboard markers', 1250, 'Staples', 4, 5),
  item('c_resubmitted_1', 'Travel', 'Team offsite travel + stay', 18500, 'MakeMyTrip', 13, 12),
  item('c_finance_1', 'Training', 'Course fee', 22000, 'ISB Executive Education', 6, 5),
  item('c_finance_1', 'Lodging', 'Hotel, 3 nights', 9000, 'ITC Maurya', 6, 5),
];

for (const c of claims) {
  c.total = items.filter((i) => i.claimId === c.id).reduce((sum, i) => sum + i.amount, 0);
  c.requiresFinanceApproval = c.total > FINANCE_APPROVAL_THRESHOLD;
}

// A small placeholder image so receipt previews render without any server.
const RECEIPT_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="100%" height="100%" fill="#f8fafc" stroke="#cbd5e1"/><text x="50%" y="45%" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#475569">RECEIPT</text><text x="50%" y="55%" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#94a3b8">static sample</text></svg>',
  );

export const receipts: Receipt[] = [
  { id: 'r_seed_1', claimId: 'c_pending_1', claimItemId: 'i_seed_3', fileName: 'hotel-invoice.svg', mimeType: 'image/svg+xml', fileSize: 1024, uploadedById: 'u_employee2', createdAt: daysAgo(4), url: RECEIPT_SVG },
  { id: 'r_seed_2', claimId: 'c_pending_1', claimItemId: 'i_seed_4', fileName: 'boarding-pass.svg', mimeType: 'image/svg+xml', fileSize: 1024, uploadedById: 'u_employee2', createdAt: daysAgo(4), url: RECEIPT_SVG },
  { id: 'r_seed_3', claimId: 'c_approved_1', claimItemId: 'i_seed_7', fileName: 'staples-bill.svg', mimeType: 'image/svg+xml', fileSize: 1024, uploadedById: 'u_employee2', createdAt: daysAgo(5), url: RECEIPT_SVG },
];

export const messages: ClaimMessage[] = [
  {
    id: 'm_seed_1', claimId: 'c_info_1', senderId: 'u_approver2', type: ClaimMessageType.INFO_REQUEST,
    message: 'Could you attach the original invoice with GST breakup?', attachedReceiptId: null, createdAt: daysAgo(1),
  },
];

const S = ClaimStatus;
const A = AuditAction;
export const auditLogs: AuditLog[] = [
  audit('c_draft_1', 'u_employee1', A.CLAIM_CREATED, daysAgo(2), null, S.DRAFT, { title: 'Client site visit — Pune' }),
  audit('c_pending_1', 'u_employee2', A.CLAIM_CREATED, daysAgo(4), null, S.DRAFT),
  audit('c_pending_1', 'u_employee2', A.CLAIM_SUBMITTED, daysAgo(1), S.DRAFT, S.PENDING_APPROVAL, { total: 16200, submissionCycle: 1, assignedApproverId: 'u_approver1' }),
  audit('c_info_1', 'u_employee1', A.CLAIM_CREATED, daysAgo(6), null, S.DRAFT),
  audit('c_info_1', 'u_employee1', A.CLAIM_SUBMITTED, daysAgo(3), S.DRAFT, S.PENDING_APPROVAL),
  audit('c_info_1', 'u_approver2', A.CLAIM_INFO_REQUESTED, daysAgo(1), S.PENDING_APPROVAL, S.INFO_REQUESTED, { message: 'Could you attach the original invoice with GST breakup?' }),
  audit('c_rejected_1', 'u_employee3', A.CLAIM_CREATED, daysAgo(6), null, S.DRAFT),
  audit('c_rejected_1', 'u_employee3', A.CLAIM_SUBMITTED, daysAgo(4), S.DRAFT, S.PENDING_APPROVAL),
  audit('c_rejected_1', 'u_approver1', A.CLAIM_REJECTED, daysAgo(2), S.PENDING_APPROVAL, S.REJECTED, { reason: 'Please split personal and client guests across separate line items.' }),
  audit('c_approved_1', 'u_employee2', A.CLAIM_CREATED, daysAgo(5), null, S.DRAFT),
  audit('c_approved_1', 'u_employee2', A.CLAIM_SUBMITTED, daysAgo(3), S.DRAFT, S.PENDING_APPROVAL),
  audit('c_approved_1', 'u_finance1', A.CLAIM_APPROVED, daysAgo(1), S.PENDING_APPROVAL, S.APPROVED),
  audit('c_cancelled_1', 'u_employee1', A.CLAIM_CREATED, daysAgo(10), null, S.DRAFT),
  audit('c_cancelled_1', 'u_employee1', A.CLAIM_CANCELLED, daysAgo(9), S.DRAFT, S.CANCELLED),
  audit('c_resubmitted_1', 'u_employee3', A.CLAIM_CREATED, daysAgo(12), null, S.DRAFT),
  audit('c_resubmitted_1', 'u_employee3', A.CLAIM_SUBMITTED, daysAgo(10), S.DRAFT, S.PENDING_APPROVAL, { submissionCycle: 1, assignedApproverId: 'u_approver1' }),
  audit('c_resubmitted_1', 'u_approver1', A.CLAIM_REJECTED, daysAgo(8), S.PENDING_APPROVAL, S.REJECTED, { reason: 'Need itemized hotel invoice, not a lump sum.' }),
  audit('c_resubmitted_1', 'u_employee3', A.CLAIM_RESUBMITTED, daysAgo(1), S.REJECTED, S.PENDING_APPROVAL, { submissionCycle: 2, assignedApproverId: 'u_approver2' }),
  audit('c_finance_1', 'u_employee2', A.CLAIM_CREATED, daysAgo(5), null, S.DRAFT),
  audit('c_finance_1', 'u_employee2', A.CLAIM_SUBMITTED, daysAgo(3), S.DRAFT, S.PENDING_APPROVAL, { assignedApproverId: 'u_approver3' }),
  audit('c_finance_1', 'u_approver3', A.CLAIM_ESCALATED, daysAgo(1), S.PENDING_APPROVAL, S.PENDING_FINANCE_APPROVAL, { threshold: FINANCE_APPROVAL_THRESHOLD }),
];
