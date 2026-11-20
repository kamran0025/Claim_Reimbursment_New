import { Router } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { Role } from "../../generated/prisma/browser.ts";
import { ApiError, ErrorCode } from "../services/error.ts";
import { ok } from "../types/api.ts";
import { getApproverDashboard, getClaimantDashboard, getFinanceDashboard } from "../services/dashboard.ts";

export const dashboardsRouter = Router();

dashboardsRouter.use(authenticate);

dashboardsRouter.get("/", async (req, res) => {
  const { id, role } = req.user!;
  switch (role) {
    case Role.CLAIMANT:
      return res.json(ok(await getClaimantDashboard(id)));

    case Role.APPROVER:
      return res.json(ok(await getApproverDashboard(id)));

    case Role.FINANCE:
      return res.json(ok(await getFinanceDashboard()));;

    default:
      throw new ApiError(
        ErrorCode.FORBIDDEN_ROLE,
        "You do not have permission to access this resource.",
      );
  }
});
