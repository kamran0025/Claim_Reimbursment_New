import type { User } from '../../generated/prisma/client.ts';

declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware for logged-in requests. */
      user?: User;
    }
  }
}

export {};
