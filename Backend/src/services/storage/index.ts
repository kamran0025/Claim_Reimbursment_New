import path from 'path';
import 'dotenv/config'
import { CloudinaryStorage } from './cloudinaryStorage.ts';
import { LocalDiskStorage } from './localDiskStorage.ts';
import type { Storage } from './storage.ts';
import { cloudinary } from '../../lib/cloudinary.ts';

// Cloudinary when its credentials are configured (any deployment without a
// persistent disk, e.g. Render's free plan), local disk otherwise (dev/tests).
export const storage: Storage = cloudinary
  ? new CloudinaryStorage(cloudinary)
  : new LocalDiskStorage(path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? "./uploads"));
export type { Storage, StoredFile } from './storage.ts';

