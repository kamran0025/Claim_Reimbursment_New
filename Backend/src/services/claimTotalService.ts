import  { Prisma } from "../../generated/prisma/client.ts";

/** Pure summation, isolated so it's unit-testable without a database (plan-backend.md §9 — "total-recalculation service"). */
export function sumAmounts(amounts: (Prisma.Decimal | number | string)[]): Prisma.Decimal {
  return amounts.reduce((sum: Prisma.Decimal, amount) => sum.add(amount), new Prisma.Decimal(0));
}

export async function recalculateClaimTotal(tx: Prisma.TransactionClient, claimId: string): Promise<Prisma.Decimal> {
  const items = await tx.claimItem.findMany({ where: { claimId }, select: { amount: true } });
  const total = sumAmounts(items.map((i) => i.amount));
  await tx.claim.update({ where: { id: claimId }, data: { total } });
  return total;
}
