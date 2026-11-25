import Router from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { createCategory, deleteCategory, listCategories, updateCategory } from "../services/expenseCategory.ts";
import { ok } from "../types/api.ts";
import {Role} from "../../generated/prisma/enums.ts";
import { authorize } from "../middleware/authorize.ts";
import { validateBody } from "../middleware/validate.ts";
import { createCategorySchema, updateCategorySchema, type CreateCategoryInput, type UpdateCategoryInput } from "../validation/categoryValidation.ts";

export const categoriesRouter = Router();

categoriesRouter.use(authenticate);

categoriesRouter.get('/', async (req, res) => {
    // Fetch categories from the database or any other source
    const categories = await listCategories(); // Implement this function to get categories
    res.json(ok(categories));
});

categoriesRouter.post('/', authorize(Role.FINANCE), validateBody(createCategorySchema), async (req, res) => {
    return res.status(201).json(ok(await createCategory(req.body as CreateCategoryInput)));
})


categoriesRouter.patch(
  '/:id',
  authorize(Role.FINANCE),
  validateBody(updateCategorySchema),
  async (req, res) => {
    res.json(ok(await updateCategory(req.params.id as string, req.body as UpdateCategoryInput)));
  });

categoriesRouter.delete(
  '/:id',
  authorize(Role.FINANCE),
  async (req, res) => {
    await deleteCategory(req.params.id as string);
    res.json(ok({ id: req.params.id }));
  });
