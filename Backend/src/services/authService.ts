import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma.ts";
import { ApiError, ErrorCode } from "./error.ts";
import jwt from "jsonwebtoken";
import "dotenv/config";
import type { User } from "../../generated/prisma/browser.ts";

export interface AuthTokenPayload {
  sub: string;
}

export function signToken(userId: string): string {
  const payload: AuthTokenPayload = { sub: userId };
  return jwt.sign(payload, process.env.JWT_SECRET!, {
    expiresIn: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 86400),
  });
}

export function verifyToken(token: string): AuthTokenPayload {
  return jwt.verify(token, process.env.JWT_SECRET!) as AuthTokenPayload;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, process.env.BCRYPT_SALT_ROUNDS!);
}

export const login = async (email: string, password: string) => {
  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });
  if (!user) {
    throw new ApiError(ErrorCode.INVALID_CREDENTIALS, "Invalid credentials");
  }
  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(ErrorCode.INVALID_CREDENTIALS, "Invalid credentials");
  }
  if (!user.isActive) {
    throw new ApiError(
      ErrorCode.FORBIDDEN_ROLE,
      "This account is inactive. Please contact the administrator.",
    );
  }
  return user;
};

export async function getUserById(id: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { id } });
}
