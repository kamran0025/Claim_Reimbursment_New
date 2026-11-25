import { ClaimStatus } from "../../generated/prisma/browser.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../lib/prisma.ts";
import type { CreateCategoryInput, UpdateCategoryInput } from "../validation/categoryValidation.ts";
import { ApiError, ErrorCode } from "./error.ts";
import { serializeExpenseCategory } from "./serializers.ts";

const LIVE_LIMIT_STATUSES = [ClaimStatus.DRAFT, ClaimStatus.REJECTED];

async function assertNameAvailable(name: string, exceptId?: string) {
  const clash = await prisma.expenseCategory.findFirst({
    where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (clash) {
    throw new ApiError(ErrorCode.CATEGORY_NAME_TAKEN, `A category named "${clash.name}" already exists.`, { field: 'name' });
  }
}

async function requireCategory(categoryId: string) {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new ApiError(ErrorCode.CATEGORY_NOT_FOUND, 'Category not found.');
  return category;
}

export const listCategories = async () => {
  const categories = await prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } });
  return categories.map(serializeExpenseCategory);
}

export const createCategory = async (input: CreateCategoryInput) => {
  await assertNameAvailable(input.name);
  const category = await prisma.expenseCategory.create({ data: input });
  return serializeExpenseCategory(category);
}

export async function updateCategory(categoryId: string, input: UpdateCategoryInput) {
  await requireCategory(categoryId);
  if (input.name !== undefined) await assertNameAvailable(input.name, categoryId);

  const category = await prisma
    .$transaction(async (tx) => {
      const updated = await tx.expenseCategory.update({
        where: { id: categoryId },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.maxAmount !== undefined && { maxAmount: input.maxAmount }),
        },
      });
      if (input.maxAmount !== undefined) {
        await tx.claimItem.updateMany({
          where: { categoryId, claim: { status: { in: LIVE_LIMIT_STATUSES } } },
          data: { categoryLimit: updated.maxAmount },
        });
      }
      return updated;
    });
  return serializeExpenseCategory(category);
}

export async function requireItemCategory(tx: Prisma.TransactionClient, categoryId: string) {
  const category = await tx.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Select a valid category.', { field: 'categoryId' });
  }
  return category;
}

export function isOverLimit(amount: Prisma.Decimal | number, limit: Prisma.Decimal | number | null): boolean {
  return limit != null && Number(amount) > Number(limit);
}

export async function deleteCategory(categoryId: string) {
  await requireCategory(categoryId);
  const inUse = await prisma.claimItem.count({ where: { categoryId } });
  if (inUse > 0) {
    throw new ApiError(
      ErrorCode.CATEGORY_IN_USE,
      `This category is used by ${inUse} line item${inUse === 1 ? '' : 's'} and can't be deleted.`,
      { itemCount: inUse },
    );
  }
  await prisma.expenseCategory.delete({ where: { id: categoryId } }).catch((err: unknown) => {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw new ApiError(ErrorCode.CATEGORY_IN_USE, "This category is used by line items and can't be deleted.");
    }
    throw err;
  });
}