// Expense categories, served from the in-memory store. Anyone can list them;
// create/update/delete is Finance-only.
import { Role } from '@/types/enums';
import type { ExpenseCategory } from '@/types/models';
import { makeId } from '@/utils/id';
import { ApiError, ErrorCode } from './errors';
import { currentUser, db, delay, nowIso, requireRole } from './db';

export async function listCategories(): Promise<ExpenseCategory[]> {
  await delay();
  currentUser();
  return [...db.categories].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ ...c }));
}

export interface CreateCategoryInput {
  name: string;
  maxAmount: number;
}

function assertNameFree(name: string, exceptId?: string) {
  if (db.categories.some((c) => c.id !== exceptId && c.name.toLowerCase() === name.trim().toLowerCase())) {
    throw new ApiError(ErrorCode.CATEGORY_NAME_TAKEN, `A category named "${name}" already exists.`);
  }
}

export async function createCategory(input: CreateCategoryInput): Promise<ExpenseCategory> {
  await delay();
  requireRole(Role.FINANCE);
  assertNameFree(input.name);
  const category: ExpenseCategory = { id: makeId('cat'), name: input.name.trim(), maxAmount: input.maxAmount, createdAt: nowIso(), updatedAt: nowIso() };
  db.categories.push(category);
  return { ...category };
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export async function updateCategory(categoryId: string, input: UpdateCategoryInput): Promise<ExpenseCategory> {
  await delay();
  requireRole(Role.FINANCE);
  const category = db.categories.find((c) => c.id === categoryId);
  if (!category) throw new ApiError(ErrorCode.CATEGORY_NOT_FOUND, 'Category not found.');
  if (input.name !== undefined) {
    assertNameFree(input.name, categoryId);
    category.name = input.name.trim();
    for (const item of db.items) if (item.categoryId === categoryId) item.category = category.name;
  }
  if (input.maxAmount !== undefined) category.maxAmount = input.maxAmount;
  category.updatedAt = nowIso();
  return { ...category };
}

/** Fails with `CATEGORY_IN_USE` while any line item uses the category. */
export async function deleteCategory(categoryId: string): Promise<void> {
  await delay();
  requireRole(Role.FINANCE);
  const index = db.categories.findIndex((c) => c.id === categoryId);
  if (index === -1) throw new ApiError(ErrorCode.CATEGORY_NOT_FOUND, 'Category not found.');
  if (db.items.some((i) => i.categoryId === categoryId)) {
    throw new ApiError(ErrorCode.CATEGORY_IN_USE, 'This category is used by existing line items and cannot be deleted.');
  }
  db.categories.splice(index, 1);
}
