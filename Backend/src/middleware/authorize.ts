import type { NextFunction, Request, Response } from "express";
import { Role } from "../../generated/prisma/enums.ts";
import { ApiError, ErrorCode } from "../services/error.ts";

export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(ErrorCode.UNAUTHENTICATED, 'Not authenticated.'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ApiError(ErrorCode.FORBIDDEN_ROLE, `This action requires one of: ${roles.join(', ')}.`));
      return;
    }
    next();
  };
}

export const authorizeDecisionMaker = authorize(Role.APPROVER, Role.FINANCE);
