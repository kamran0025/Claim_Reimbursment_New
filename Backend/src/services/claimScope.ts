import type { Role } from "../../generated/prisma/enums.ts";

export interface ScopeUser {
  id: string;
  role: Role;
}