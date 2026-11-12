import { Router } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { listActiveApprovers, listEmployees } from "../services/users.ts";
import { ok } from "../types/api.ts";

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get('/approvers', authenticate, async (req, res) => {
  const approvers = await listActiveApprovers();
  res.json(ok(approvers));
});

usersRouter.get('/employees', authenticate, async (req, res) => {
  const employees = await listEmployees();
  res.json(ok(employees));
});