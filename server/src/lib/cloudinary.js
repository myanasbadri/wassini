import crypto from 'node:crypto';

export const UPLOAD_FOLDER = 'wassini/products';

/**
 * Signature for a direct browser → Cloudinary upload. The API secret never leaves the server.
 * Cloudinary signs the sorted upload params joined with & and followed by the secret (SHA-1).
 */
export function signUpload({ cloudName, apiKey, apiSecret }, now = Date.now()) {
  const params = { allowed_formats: 'jpg,jpeg,png,webp', folder: UPLOAD_FOLDER, timestamp: Math.floor(now / 1000) };
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  const signature = crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
  return { cloudName, apiKey, ...params, signature };
}
