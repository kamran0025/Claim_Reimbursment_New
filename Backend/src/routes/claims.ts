import { Router, type Request } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { validateBody, validateQuery } from "../middleware/validate.ts";
import {
  claimItemSchema,
  createClaimSchema,
  listClaimsQuerySchema,
  reassignClaimsSchema,
  rejectClaimSchema,
  claimMessageSchema,
} from "../validation/claimValidation.ts";
import {
  addItem,
  approveClaim,
  cancelClaim,
  createClaim,
  deleteItem,
  listMessagesForClaim,
  rejectClaim,
  postClaimMessage,
  resubmitClaim,
  submitClaim,
  updateClaim,
  updateItem,
} from "../services/claimMutation.ts";
import { ok } from "../types/api.ts";
import { getClaimDetail, listClaims } from "../services/claimQuery.ts";
import { receiptUpload } from "../middleware/upload.ts";
import { ApiError, ErrorCode } from "../services/error.ts";
import { addReceipt, deleteReceipt, getReceiptForDownload } from "../services/receiptService.ts";
import type { ClaimStatus, Role } from "../../generated/prisma/enums.ts";
import { authorizeDecisionMaker } from "../middleware/authorize.ts";
import { reassignClaims } from "../services/claimReassign.ts";

export const claimsRouter = Router();

claimsRouter.use(authenticate);

function scopeUser(req: Request) {
  return { id: req.user!.id, role: req.user!.role };
}

claimsRouter.get(
  '/',
  validateQuery(listClaimsQuerySchema),
  async (req, res) => {
    const q = req.query as unknown as {
      status?: string | string[];
      claimantId?: string;
      assignedApproverId?: string;
      decidedById?: string;
      dateFrom?: string;
      dateTo?: string;
      amountMin?: number;
      amountMax?: number;
      search?: string;
      page?: number;
      pageSize?: number;
    };
    const status = q.status ? ((Array.isArray(q.status) ? q.status : [q.status]) as ClaimStatus[]) : undefined;
    const result = await listClaims(
      scopeUser(req),
      {
        status,
        claimantId: q.claimantId,
        assignedApproverId: q.assignedApproverId,
        decidedById: q.decidedById,
        dateFrom: q.dateFrom,
        dateTo: q.dateTo,
        amountMin: q.amountMin,
        amountMax: q.amountMax,
        search: q.search,
      },
      { page: q.page, pageSize: q.pageSize },
    );
    res.json(ok(result));
  });

// create a new claim and save title in claim table
claimsRouter.post("/", validateBody(createClaimSchema), async (req, res) => {
  const result = await createClaim(scopeUser(req), req.body);
  res.status(201).json(ok(result));
});

// get claim by id
claimsRouter.get("/:id", async (req, res) => {
  const result = await getClaimDetail(scopeUser(req), req.params.id);
  res.json(ok(result));
});

//update claim
claimsRouter.patch(
  "/:id",
  validateBody(createClaimSchema),
  async (req, res) => {
    const result = await updateClaim(scopeUser(req), req.params.id, req.body);
    res.json(ok(result));
  },
);

// submit claim
claimsRouter.post(
  '/:id/submit',
  async (req, res) => {
    const result = await submitClaim(scopeUser(req), req.params.id);
    res.json(ok(result));
  });

// cancel claim
claimsRouter.post('/:id/cancel', async (req, res) => {
  const result = await cancelClaim(scopeUser(req), req.params.id);
  res.json(ok(result));
})
// resubmit claim
claimsRouter.post(
  '/:id/resubmit',
  async (req, res) => {
    const result = await resubmitClaim(scopeUser(req), req.params.id);
    res.json(ok(result));
  });
// ---------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------

// add line item
claimsRouter.post(
  "/:id/items",
  validateBody(claimItemSchema),
  async (req, res) => {
    const result = await addItem(scopeUser(req), req.params.id, req.body);
    res.status(201).json(ok(result));
  },
);

//update line item
claimsRouter.patch(
  '/:id/items/:itemId',
  validateBody(claimItemSchema),
  async (req, res) => {
    const result = await updateItem(scopeUser(req), req.params.id, req.params.itemId, req.body);
    res.json(ok(result));
  });

  //delete line item
claimsRouter.delete(
  '/:id/items/:itemId',
  async (req, res) => {
    const result = await deleteItem(scopeUser(req), req.params.id, req.params.itemId);
    res.json(ok(result));
  });

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------
claimsRouter.post<{ id: string }>(
  "/:id/receipts",
  receiptUpload,
  async (req, res) => {
    if (!req.file) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, "A file is required.", {
        field: "file",
      });
    }
    const claimItemId =
      typeof req.body?.claimItemId === "string" && req.body.claimItemId.trim()
        ? req.body.claimItemId.trim()
        : null;
    const result = await addReceipt(
      scopeUser(req),
      req.params.id, // claimId
      req.file,
      claimItemId,
    );
    res.status(201).json(ok(result));
  },
);

claimsRouter.get(
  '/:id/receipts/:receiptId',
  async (req, res) => {
    const file = await getReceiptForDownload(scopeUser(req), req.params.id, req.params.receiptId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.fileName)}"`);
    res.send(file.buffer);
  });

claimsRouter.delete(
  '/:id/receipts/:receiptId',
  async (req, res) => {
    const result = await deleteReceipt(scopeUser(req), req.params.id, req.params.receiptId);
    res.json(ok(result));
  });
// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------
claimsRouter.post(
  '/:id/approve',
  authorizeDecisionMaker, // Approver, Finance
  async (req, res) => {
    const result = await approveClaim({ id: req.user!.id, role: req.user!.role as Role }, req.params.id as string);
    res.json(ok(result));
  });

claimsRouter.post(
  '/:id/reject',
  authorizeDecisionMaker, // Approver Finance
  validateBody(rejectClaimSchema),
  async (req, res) => {
    const result = await rejectClaim({ id: req.user!.id, role: req.user!.role as Role }, req.params.id as string, req.body.reason);
    res.json(ok(result));
  });

// Chat: info request (approver/Finance) or response (claimant), decided by the sender.
claimsRouter.post(
  '/:id/messages',
  validateBody(claimMessageSchema),
  async (req, res) => {
    const result = await postClaimMessage(scopeUser(req), req.params.id, req.body);
    res.status(201).json(ok(result));
  });

claimsRouter.get(
  '/:id/messages',
  async (req, res) => {
    const result = await listMessagesForClaim(scopeUser(req), req.params.id);
    res.json(ok(result));
  });

// Reassign 
claimsRouter.post(
  '/reassign',
  authorizeDecisionMaker,
  validateBody(reassignClaimsSchema),
  async (req, res) => {
    const result = await reassignClaims(scopeUser(req), req.body);
    res.json(ok(result));
  });