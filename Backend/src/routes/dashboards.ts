import { Router } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { Role } from "../../generated/prisma/browser.ts";
import { ApiError, ErrorCode } from "../services/error.ts";

export const dashboardsRouter = Router();

dashboardsRouter.use(authenticate);

dashboardsRouter.get('/', async (req, res) => {
    const {id, role} = req.user!;
    switch(role) {
        case Role.CLAIMANT:
            return ;
        
        case Role.APPROVER:
            return ;
        
        case Role.FINANCE:
            return ;
        
        default:
            throw new ApiError(ErrorCode.FORBIDDEN_ROLE, "You do not have permission to access this resource.");
    }
})