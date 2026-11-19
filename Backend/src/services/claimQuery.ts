import type { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../lib/prisma.ts";
import { assertClaimAccess, type ScopeUser } from "./claimScope.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { serializeClaim, serializeClaimItem, serializeReceipt, serializeMessage } from "./serializers.ts";

const claimRelationsInclude = {
  claimant: true,
  assignedApprover: true,
  decidedBy: true,
  approverApprovedBy: true,
} satisfies Prisma.ClaimInclude;

export async function findClaimForUpdate(tx: Prisma.TransactionClient, claimId: string) {
  await tx.$queryRaw`SELECT 1 FROM "Claim" WHERE "id" = ${claimId} FOR UPDATE`;
  return tx.claim.findUnique({ where: { id: claimId } });
}

export const getClaimDetail = async (user: ScopeUser, claimId: string) => {
  const claim = await loadClaimOrThrow(claimId);
  if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, "Claim not found.");
  assertClaimAccess(user, claim);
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
