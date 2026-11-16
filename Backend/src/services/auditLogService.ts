import type { Prisma } from "../../generated/prisma/client.ts";
import type { AuditAction, ClaimStatus } from "../../generated/prisma/enums.ts";

export interface RecordAuditInput {
  claimId: string;
  actorId: string | null;
  action: AuditAction;
  oldStatus: ClaimStatus | null;
  newStatus: ClaimStatus | null;
  metadata?: Record<string, unknown>;
}

export async function recordAudit(tx: Prisma.TransactionClient, input: RecordAuditInput): Promise<void> {
  await tx.auditLog.create({
    data: {
      claimId: input.claimId,
      actorId: input.actorId,
      action: input.action,
      oldStatus: input.oldStatus,
      newStatus: input.newStatus,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}