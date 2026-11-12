// Auth against the real backend. The session lives in the httpOnly
// `access_token` cookie the server sets on login — nothing is stored
// client-side.
import type { User } from '@/types/models';
import { Role } from '@/types/enums';
import { request } from './http';

export function login(email: string, password: string): Promise<User> {
  return request<User>({ method: 'POST', url: '/auth/login', data: { email: email.trim(), password } });
}

export async function logout(): Promise<void> {
  await request<null>({ method: 'POST', url: '/auth/logout' });
}

export function me(): Promise<User> {
  return request<User>({ method: 'GET', url: '/auth/me' });
}

/** Demo-only: every seeded user (Backend/prisma/seed.ts) shares this password. */
export const DEMO_PASSWORD = 'password123';

/**
 * Powers the "pick a seeded user" convenience login screen. There's no
 * backend endpoint for this; the list mirrors Backend/prisma/seed.ts. Only
 * `email` is used to log in, so the ids here are display keys only.
 */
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
