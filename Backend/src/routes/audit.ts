import { Router } from "express";
import { prisma } from "../lib/prisma.ts";
import { ApiError, ErrorCode } from "../services/error.ts";
import { ok } from "../types/api.ts";
import { assertClaimInScope } from "../services/claimScope.ts";
import { listAllAudit, listAuditForClaim } from "../services/auditLogService.ts";
import { authenticate } from "../middleware/authenticate.ts";
import { authorize } from "../middleware/authorize.ts";
import { Role } from "../../generated/prisma/enums.ts";

export const auditRouter = Router();

auditRouter.use(authenticate);

auditRouter.get(
  '/claims/:claimId',
  async (req, res) => {
    const claim = await prisma.claim.findUnique({ where: { id: req.params.claimId } });
    if (!claim) throw new ApiError(ErrorCode.CLAIM_NOT_FOUND, 'Claim not found.');
    assertClaimInScope({ id: req.user!.id, role: req.user!.role }, claim);
    res.json(ok(await listAuditForClaim(req.params.claimId, req.user!.role)));
  });

auditRouter.get(
  '/',
  authorize(Role.FINANCE),
  async (req, res) => {
    const { claimId, action, page, pageSize } = req.query as Record<string, string | undefined>;
    const result = await listAllAudit(
      { claimId, action },
      { page: page ? Number(page) : undefined, pageSize: pageSize ? Number(pageSize) : undefined },
    );
    res.json(ok(result));
  });