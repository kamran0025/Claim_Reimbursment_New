import multer from 'multer';
import 'dotenv/config';
// Memory storage: the file is validated (mime + size, in receiptService) and
// handed to the `Storage` abstraction as a `Buffer` — multer never writes to
// disk itself. `limits.fileSize` is a coarse first gate; the precise 5MB
// check + allowed-mime-type check happen again in receiptService so the
// error code/message match the documented contract exactly.
export const receiptUpload = multer({
  storage: multer.memoryStorage(), // The uploaded file is held in RAM as a Buffer (req.file.buffer). Multer never writes it to disk itself.
  limits: { fileSize: Number(process.env.MAX_RECEIPT_SIZE_BYTES) * 2 },
}).single('file');
