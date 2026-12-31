import { api } from './api.js';

const MAX_SIDE = 1600;

/** Smaller, cropped (square by default), auto-format copy of a Cloudinary picture (other URLs are returned as they are). */
export function thumbUrl(url, size, height = size) {
  const w = Math.round(size * 2); // sharp on high-density phone screens
  const h = Math.round(height * 2);
  return url?.includes('res.cloudinary.com/') && url.includes('/image/upload/')
    ? url.replace('/image/upload/', `/image/upload/c_fill,w_${w},h_${h},q_auto,f_auto/`)
    : url;
}

/** Phone photos are often 4000px and 5 MB: shrink to MAX_SIDE as JPEG before uploading. */
async function shrink(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ?? file;
  } catch {
    return file; // the browser cannot decode it: let Cloudinary try the original
  }
}

/**
 * Upload a product photo straight to Cloudinary with a signature from our API (shop/admin only).
 * Returns the https URL to save on the product. Throws ApiError('uploads_disabled') when the
 * server has no Cloudinary account configured.
 */
export async function uploadProductPhoto(file) {
  const [{ upload }, image] = await Promise.all([api('/api/uploads/signature', { method: 'POST' }), shrink(file)]);
  const form = new FormData();
  form.append('file', image);
  form.append('api_key', upload.apiKey);
  form.append('timestamp', String(upload.timestamp));
  form.append('folder', upload.folder);
  form.append('allowed_formats', upload.allowed_formats);
  form.append('signature', upload.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(upload.cloudName)}/image/upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) throw new Error('upload_failed');
  return data.secure_url;
}
