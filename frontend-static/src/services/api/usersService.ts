// Employee directory (Finance-only) + active-approver lookup.
import type { User } from '@/types/models';
import { request } from './http';

export function listEmployees(): Promise<User[]> {
  return request<User[]>({ method: 'GET', url: '/users/employees' });
}

/** Powers the assignment dropdown. */
export function listActiveApprovers(): Promise<User[]> {
  return request<User[]>({ method: 'GET', url: '/users/approvers' });
}
