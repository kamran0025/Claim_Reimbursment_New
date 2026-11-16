import { z } from 'zod';

export const createClaimSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title is too long'),
});
export type CreateClaimInput = z.infer<typeof createClaimSchema>;