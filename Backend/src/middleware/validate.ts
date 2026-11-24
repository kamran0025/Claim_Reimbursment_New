import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';

/**
 * Parses+replaces `req.body` with the schema's output. A thrown `ZodError` is caught by `errorHandler`.
 * Generic over `P` so it doesn't pin `req.params` — routes keep Express's path-based inference
 * (e.g. `'/:id'` → `req.params.id: string`) even with this middleware in front of the handler.
 */
export function validateBody<T>(schema: ZodSchema<T>) {
  return <P>(req: Request<P>, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body);
    next();
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return <P>(req: Request<P>, _res: Response, next: NextFunction): void => {
    // Express 5 exposes `req.query` as a getter-only property, so plain assignment throws in strict mode.
    // Shadow it with an own data property holding the parsed (coerced) values instead.
    Object.defineProperty(req, 'query', {
      value: schema.parse(req.query),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    next();
  };
}
