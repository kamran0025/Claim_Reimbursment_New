import Router from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { createCategory, listCategories } from "../services/expenseCategory.ts";
import { ok } from "../types/api.ts";
import {Role} from "../../generated/prisma/enums.ts";
import { authorize } from "../middleware/authorize.ts";
import { validateBody } from "../middleware/validate.ts";
import { createCategorySchema, type CreateCategoryInput } from "../validation/categoryValidation.ts";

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