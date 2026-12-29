import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { limiter } from '../middleware/rateLimit.js';
import { AppError } from '../lib/errors.js';
import { signUpload } from '../lib/cloudinary.js';

// Product photos: shops and admins get a short-lived signature and upload straight to Cloudinary.
export function uploadsRouter(config) {
  const router = Router();
  router.post('/signature', requireRole('shop', 'admin'), limiter(60_000, 30), (_req, res) => {
    if (!config.cloudinary) throw new AppError(503, 'uploads_disabled');
    res.json({ upload: signUpload(config.cloudinary) });
  });
  return router;
}
