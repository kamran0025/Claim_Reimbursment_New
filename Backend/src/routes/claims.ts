import { Router, type Request } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { validateBody, validateQuery } from "../middleware/validate.ts";
import { createClaimSchema } from "../validation/claimValidation.ts";
import { createClaim } from "../services/claimMutation.ts";
import { ok } from "../types/api.ts";

export const claimsRouter = Router();

claimsRouter.use(authenticate);

function scopeUser(req: Request) {
  return { id: req.user!.id, role: req.user!.role };
}

// claimsRouter.get('/', validateQuery, async (req, res) => {
    
// })

// create a new claim and save title in claim table
claimsRouter.post('/', validateBody(createClaimSchema), async(req, res)=>{
    const result = await createClaim(scopeUser(req), req.body);
    res.status(201).json(ok(result));
} )