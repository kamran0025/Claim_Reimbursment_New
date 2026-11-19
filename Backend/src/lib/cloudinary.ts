import 'dotenv/config'

function parseCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName && !apiKey && !apiSecret) return null;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET must all be set (or none)');
  }
  return { cloudName, apiKey, apiSecret, folder: process.env.CLOUDINARY_FOLDER ?? 'receipts' };
}

export const cloudinary = parseCloudinary();