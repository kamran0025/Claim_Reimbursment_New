// Static auth: no backend, no cookie. Logging in just checks the email +
// demo password against the in-memory users and remembers the user id in
// sessionStorage (see `./db.ts`).
import type { User } from '@/types/models';
import { Role } from '@/types/enums';
import { ApiError, ErrorCode } from './errors';
import { currentUser, db, delay, setSession } from './db';

export async function login(email: string, password: string): Promise<User> {
  await delay();
  const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || !user.isActive || password !== DEMO_PASSWORD) {
    throw new ApiError(ErrorCode.INVALID_CREDENTIALS, 'Invalid email or password.');
  }
  setSession(user.id);
  return { ...user };
}

export async function logout(): Promise<void> {
  await delay(100);
  setSession(null);
}

export async function me(): Promise<User> {
  await delay(100);
  return { ...currentUser() };
}

/** Demo-only: every user shares this password. */
export const DEMO_PASSWORD = 'password123';

/** Powers the "pick a seeded user" convenience login screen. */
export async function listSeededLogins(): Promise<Pick<User, 'id' | 'name' | 'email' | 'role'>[]> {
  return SEEDED_LOGINS;
}

const SEEDED_LOGINS: Pick<User, 'id' | 'name' | 'email' | 'role'>[] = [
  { id: 'u_finance1', name: 'Neha Kulkarni', email: 'finance@example.com', role: Role.FINANCE },
  { id: 'u_approver1', name: 'Arjun Mehta', email: 'approver1@example.com', role: Role.APPROVER },
  { id: 'u_approver2', name: 'Kavita Rao', email: 'approver2@example.com', role: Role.APPROVER },
  { id: 'u_approver3', name: 'Sanjay Iyer', email: 'approver3@example.com', role: Role.APPROVER },
  { id: 'u_employee1', name: 'Rahul Sharma', email: 'employee1@example.com', role: Role.CLAIMANT },
  { id: 'u_employee2', name: 'Ananya Gupta', email: 'employee2@example.com', role: Role.CLAIMANT },
  { id: 'u_employee3', name: 'Vikram Singh', email: 'employee3@example.com', role: Role.CLAIMANT },
];
