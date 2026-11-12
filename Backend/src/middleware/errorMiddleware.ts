import type { Request, Response, NextFunction } from "express";
import logger from "../utils/logger.ts";

export function errorMiddleware(
    err: Error,
    req: Request,
    res: Response,
    next: NextFunction
) {
    logger.error(
        {
            err,
            method: req.method,
            url: req.originalUrl,
        },
        "Request failed"
    );

    res.status(500).json({
        message: "Internal Server Error",
    });
}