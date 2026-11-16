import type { Prisma } from "../../generated/prisma/client.ts";

export function requiresFinanceApproval(total: Prisma.Decimal | number, threshold: number): boolean {
  return Number(total) > threshold;
}