import type { User } from "../../generated/prisma/browser.ts";

export function serializeUser(user: User) {
  const { passwordHash, ...rest } = user;
  void passwordHash;
  return { ...rest, createdAt: rest.createdAt.toISOString(), updatedAt: rest.updatedAt.toISOString() };
};
