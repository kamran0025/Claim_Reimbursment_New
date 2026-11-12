import pino from "pino";
import { pinoHttp } from "pino-http";
import "dotenv/config";

const logger = pino({
    level: process.env.LOG_LEVEL || "info",
    ...(process.env.NODE_ENV !== "production" && {
        transport: {
            target: "pino-pretty",
            options: {
                colorize: true,
                translateTime: "SYS:standard",
                // responseTime is already in the message ("GET /url 200 5ms").
                ignore: "pid,hostname,responseTime,req,res,reqId,reqIdHeader,reqIdLogLabel,remoteAddress,remotePort",
            },
        },
    }),
});

/** Express middleware: one compact log line per request, built on the same logger. */
export const httpLogger = pinoHttp({
    logger,
    // No headers (they include the auth cookie) and no socket info.
    serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
    customSuccessMessage: (req, res, responseTime) => `${req.method} ${req.url} ${res.statusCode} ${responseTime}ms`,
    customErrorMessage: (req, res, err) => `${req.method} ${req.url} ${res.statusCode} - ${err.message}`,
});

export default logger;
