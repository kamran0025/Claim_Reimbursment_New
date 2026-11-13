import { Router } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { validateQuery } from "../middleware/validate.ts";

export const claimsRouter = Router();

claimsRouter.use(authenticate);

claimsRouter.get('/', validateQuery, async (req, res) => {
    
})