// Employee directory (Finance-only) + active-approver lookup, served from the
// in-memory store.
import { Role } from '@/types/enums';
import type { User } from '@/types/models';
import { currentUser, db, delay, requireRole } from './db';

export async function listEmployees(): Promise<User[]> {
  await delay();
  requireRole(Role.FINANCE);
  return db.users.map((u) => ({ ...u }));
}

/** Powers the assignment dropdown. */
export async function listActiveApprovers(): Promise<User[]> {
  await delay();
  currentUser();
  return db.users.filter((u) => u.role === Role.APPROVER && u.isActive).map((u) => ({ ...u }));
}
