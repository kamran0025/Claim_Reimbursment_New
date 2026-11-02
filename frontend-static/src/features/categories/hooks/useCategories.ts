import { categoriesApi } from '@/services/api';
import type { CreateCategoryInput, UpdateCategoryInput } from '@/services/api/categoriesService';
import { invalidate, useAction, useFetch } from '@/lib/data';

export function useCategories() {
  return useFetch(['categories'], () => categoriesApi.listCategories());
}

/** A rename shows up on every existing line item, so claim data is refreshed too. */
function invalidateCategories() {
  invalidate(['categories'], ['claims']);
}

export function useCreateCategory() {
  return useAction((input: CreateCategoryInput) => categoriesApi.createCategory(input), invalidateCategories);
}

export function useUpdateCategory() {
  return useAction(
    ({ categoryId, input }: { categoryId: string; input: UpdateCategoryInput }) => categoriesApi.updateCategory(categoryId, input),
    invalidateCategories,
  );
}

export function useDeleteCategory() {
  return useAction((categoryId: string) => categoriesApi.deleteCategory(categoryId), invalidateCategories);
}
