import { z } from 'zod';

export const createClaimSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title is too long'),
});
export type CreateClaimInput = z.infer<typeof createClaimSchema>;

export const claimItemSchema = z.object({
  expenseDate: z.string().min(1, 'Expense date is required'),
  categoryId: z.string().trim().min(1, 'Category is required'),
  description: z.string().trim().min(1, 'Description is required').max(300, 'Description is too long'),
  amount: z.coerce.number({ error: 'Amount is required' }),
  merchant: z.string().trim().optional(),
});
export type ClaimItemInput = z.infer<typeof claimItemSchema>;
