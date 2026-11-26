import type { Request, Response, NextFunction } from "express";
import logger from "../utils/logger.ts";
import { ApiError, ErrorCode } from "../services/error.ts";
import type { ApiErrorBody } from "../types/api.ts";

export function errorMiddleware(
    err: unknown,
    req: Request,
    res: Response,
    _next: NextFunction
) {
    // Expected, domain-level errors: send their own status/code/message.
    if (err instanceof ApiError) {
        if (err.status >= 500) logger.error({ err, method: req.method, url: req.originalUrl }, "Request failed");
        res.status(err.status).json({
            success: false,
            error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) },
        });
        return;
    }

    // Anything else is unexpected. Some libraries (e.g. Cloudinary) reject with
    // plain objects rather than Error instances, so log the raw value too.
    logger.error(
        { err, rawError: err instanceof Error ? undefined : err, method: req.method, url: req.originalUrl },
        "Request failed"
    );

    res.status(500).json({
        success: false,
        error: { code: ErrorCode.INTERNAL_ERROR, message: "Internal Server Error" },
    });
}

export function notFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorBody = { success: false, error: { code: ErrorCode.NOT_FOUND, message: `No route: ${req.method} ${req.path}` } };
  res.status(404).json(body);
}
