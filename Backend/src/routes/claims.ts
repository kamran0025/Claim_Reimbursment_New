import { Router, type Request } from "express";
import { authenticate } from "../middleware/authenticate.ts";
import { validateBody, validateQuery } from "../middleware/validate.ts";
import {
  claimItemSchema,
  createClaimSchema,
} from "../validation/claimValidation.ts";
import {
  addItem,
  createClaim,
  deleteItem,
  submitClaim,
  updateClaim,
  updateItem,
} from "../services/claimMutation.ts";
import { ok } from "../types/api.ts";
import { getClaimDetail } from "../services/claimQuery.ts";
import { receiptUpload } from "../middleware/upload.ts";
import { ApiError, ErrorCode } from "../services/error.ts";
import { addReceipt, deleteReceipt, getReceiptForDownload } from "../services/receiptService.ts";

export const claimsRouter = Router();

claimsRouter.use(authenticate);

function scopeUser(req: Request) {
  return { id: req.user!.id, role: req.user!.role };
}

// claimsRouter.get('/', validateQuery, async (req, res) => {

// })

// create a new claim and save title in claim table
claimsRouter.post("/", validateBody(createClaimSchema), async (req, res) => {
  const result = await createClaim(scopeUser(req), req.body);
  res.status(201).json(ok(result));
});

claimsRouter.get("/:id", async (req, res) => {
  const result = await getClaimDetail(scopeUser(req), req.params.id);
  res.json(ok(result));
});

claimsRouter.patch(
  "/:id",
  validateBody(createClaimSchema),
  async (req, res) => {
    const result = await updateClaim(scopeUser(req), req.params.id, req.body);
    res.json(ok(result));
  },
);

claimsRouter.post(
  '/:id/submit',
  async (req, res) => {
    const result = await submitClaim(scopeUser(req), req.params.id);
    res.json(ok(result));
  });

// ---------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------
claimsRouter.post(
  "/:id/items",
  validateBody(claimItemSchema),
  async (req, res) => {
    const result = await addItem(scopeUser(req), req.params.id, req.body);
    res.status(201).json(ok(result));
  },
);

claimsRouter.patch(
  '/:id/items/:itemId',
  validateBody(claimItemSchema),
  async (req, res) => {
    const result = await updateItem(scopeUser(req), req.params.id, req.params.itemId, req.body);
    res.json(ok(result));
  });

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