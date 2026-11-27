import type { ClaimStatus, Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../lib/prisma.ts";
import type { PageParams, Paginated } from "../types/api.ts";
import { resolvePage } from "../utils/paginate.ts";
import { assertClaimInScope, getClaimScopeFilter, type ScopeUser } from "./claimScope.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { serializeClaim, serializeClaimItem, serializeReceipt, serializeMessage } from "./serializers.ts";

const claimRelationsInclude = {
  claimant: true,
  assignedApprover: true,
  decidedBy: true,
  approverApprovedBy: true,
} satisfies Prisma.ClaimInclude;

export interface ClaimFilters {
  status?: ClaimStatus | ClaimStatus[] | undefined;
  claimantId?: string | undefined;
  assignedApproverId?: string | undefined;
  decidedById?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  amountMin?: number | undefined;
  amountMax?: number | undefined;
  search?: string | undefined;
}

export async function findClaimForUpdate(tx: Prisma.TransactionClient, claimId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Claim" WHERE "id" = ${claimId} FOR UPDATE`;
  return tx.claim.findUnique({ where: { id: claimId } });
}

export const getClaimDetail = async (user: ScopeUser, claimId: string) => {
  const claim = await loadClaimOrThrow(claimId);
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, "Claim not found.");
  assertClaimInScope(user, claim);
  return buildClaimDetail(claim);
};

export const buildClaimDetail = async (
  claim: Awaited<ReturnType<typeof loadClaimOrThrow>>,
) => {
  const [items, receipts, messages] = await Promise.all([
    prisma.claimItem.findMany({
      where: { claimId: claim.id },
      include: { category: { select: { name: true } } },
      orderBy: { expenseDate: 'asc' }
    }),
    prisma.receipt.findMany({ where: { claimId: claim.id } }),
    prisma.claimMessage.findMany({
      where: { claimId: claim.id },
      include: { sender: true, attachedReceipt: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return {
    ...serializeClaim(claim),
    items: items.map(serializeClaimItem),
    receipts: receipts.map(serializeReceipt),
    messages: messages.map(serializeMessage),
  };
};

async function loadClaimOrThrow(claimId: string) {
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: claimRelationsInclude,
  });
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, "Claim not found.");
  return claim;
}

export const loadClaimForMutation = async (claimId: string) => {
  return loadClaimOrThrow(claimId);
};

function buildFilterWhere(filters: ClaimFilters): Prisma.ClaimWhereInput {
  const where: Prisma.ClaimWhereInput = {};
  if (filters.status) {
    where.status = Array.isArray(filters.status) ? { in: filters.status } : filters.status;
  }
  if (filters.claimantId) where.claimantId = filters.claimantId;
  if (filters.assignedApproverId) where.assignedApproverId = filters.assignedApproverId;
  if (filters.decidedById) where.decidedById = filters.decidedById;
  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) where.createdAt.gte = new Date(filters.dateFrom);
    if (filters.dateTo) where.createdAt.lte = new Date(`${filters.dateTo}T23:59:59.999Z`);
  }
  if (filters.amountMin != null || filters.amountMax != null) {
    where.total = {};
    if (filters.amountMin != null) where.total.gte = filters.amountMin;
    if (filters.amountMax != null) where.total.lte = filters.amountMax;
  }
  if (filters.search?.trim()) {
    where.title = { contains: filters.search.trim(), mode: 'insensitive' };
  }
  return where;
}

export async function listClaims(user: ScopeUser, filters: ClaimFilters, page: PageParams): Promise<Paginated<ReturnType<typeof serializeClaim>>> {
  const where: Prisma.ClaimWhereInput = { AND: [getClaimScopeFilter(user), buildFilterWhere(filters)] };
  const { page: p, pageSize, skip, take } = resolvePage(page);

  const [total, claims] = await Promise.all([
    prisma.claim.count({ where }),
    prisma.claim.findMany({ where, include: claimRelationsInclude, orderBy: { createdAt: 'desc' }, skip, take }),
  ]);

  return { items: claims.map(serializeClaim), total, page: p, pageSize };
}