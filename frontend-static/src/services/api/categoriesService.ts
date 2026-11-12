// Expense categories. Anyone can list them; create/update/delete is
// Finance-only (enforced server-side).
import type { ExpenseCategory } from '@/types/models';
import { request } from './http';

export function listCategories(): Promise<ExpenseCategory[]> {
  return request<ExpenseCategory[]>({ method: 'GET', url: '/categories' });
}

export interface CreateCategoryInput {
  name: string;
  maxAmount: number;
}

export function createCategory(input: CreateCategoryInput): Promise<ExpenseCategory> {
  return request<ExpenseCategory>({ method: 'POST', url: '/categories', data: { ...input, name: input.name.trim() } });
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export function updateCategory(categoryId: string, input: UpdateCategoryInput): Promise<ExpenseCategory> {
  const data = { ...input, ...(input.name !== undefined && { name: input.name.trim() }) };
  return request<ExpenseCategory>({ method: 'PATCH', url: `/categories/${encodeURIComponent(categoryId)}`, data });
}

/** Fails with `CATEGORY_IN_USE` while any line item uses the category. */
export async function deleteCategory(categoryId: string): Promise<void> {
  await request<{ id: string }>({ method: 'DELETE', url: `/categories/${encodeURIComponent(categoryId)}` });
}
