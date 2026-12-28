import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/index.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const MAX_DEVICES = 5;

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith('https://'), 'https only'),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

// Push is for staff: livreurs (new orders), shops (accepted orders), admins (late orders).
export function pushRouter() {
  const router = Router();
  router.use(requireRole('livreur', 'shop', 'admin'));

  router.post('/subscribe', validate(z.object({ subscription: subscriptionSchema }).strict()), async (req, res) => {
    const { endpoint, keys } = req.body.subscription;
    const subs = req.user.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
    subs.push({ endpoint, keys });
    req.user.pushSubscriptions = subs.slice(-MAX_DEVICES);
    await req.user.save();
    res.status(201).json({ ok: true });
  });

  router.post('/unsubscribe', validate(z.object({ endpoint: z.string().max(1000) }).strict()), async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $pull: { pushSubscriptions: { endpoint: req.body.endpoint } } });
    res.json({ ok: true });
  });

  return router;
}
