import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User } from '../models/index.js';
import { signToken } from '../lib/jwt.js';
import { unauthorized, forbidden } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';

// Only the credential is accepted: any other field (e.g. "role") is rejected.
const loginSchema = z.object({ credential: z.string().min(10).max(4096) }).strict();

export function authRouter({ config, verifyGoogleCredential }) {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'too_many_requests' },
  });

  router.post('/google', loginLimiter, validate(loginSchema), async (req, res) => {
    const profile = await verifyGoogleCredential(req.body.credential);
    if (!profile) throw unauthorized('invalid_google_credential');

    const isAdminEmail = config.adminEmails.includes(profile.email);
    const update = { $set: { email: profile.email }, $setOnInsert: { name: profile.name, role: 'client' } };
    if (isAdminEmail) {
      update.$set.role = 'admin';
      delete update.$setOnInsert.role;
    }

    const user = await User.findOneAndUpdate({ googleId: profile.googleId }, update, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
    if (user.isBlocked) throw forbidden('blocked');

    res.json({ token: signToken(user._id, config.jwtSecret), user: user.toPublic() });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user.toPublic() });
  });

  return router;
}
