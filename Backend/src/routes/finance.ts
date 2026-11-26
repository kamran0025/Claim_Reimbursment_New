import { Router } from "express"
import { authenticate } from '../middleware/authenticate.ts';
import { authorize } from '../middleware/authorize.ts';
import { Role } from "../../generated/prisma/enums.ts";
import { ok } from "../types/api.ts";
import { runApprovalReminders } from "../services/approvalReminder.ts";

export const financeRouter = Router();

financeRouter.use(authenticate, authorize(Role.FINANCE));


// Runs the reminder job now. `{ ignoreSchedule: true }` emails every pending
// claim's reviewer immediately, regardless of how long it has waited (demo / manual nudge).
financeRouter.post(
  '/reminders/run',
  async (req, res) => {
    const ignoreSchedule = req.body?.ignoreSchedule === true;
    res.json(ok(await runApprovalReminders({ ignoreSchedule })));
  });
