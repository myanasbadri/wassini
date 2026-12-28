import { Router } from 'express';
import { z } from 'zod';
import { Order, Shop, User, Settings } from '../models/index.js';
import { conflict, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { limiter } from '../middleware/rateLimit.js';
import { TRACKING_TOKEN_RE } from '../lib/ids.js';
import { cancelSchema } from '../lib/schemas.js';
import { applyTransition, historyEntry } from '../lib/transitions.js';
import { orderForTracking } from '../lib/serialize.js';
import { emitOrder } from '../events.js';

const tokenParams = z.object({ token: z.string() });

/** Find by tracking token only. A malformed or wrong token is a plain 404. */
async function findByToken(token) {
  if (!TRACKING_TOKEN_RE.test(token)) throw notFound();
  const order = await Order.findOne({ trackingToken: token });
  if (!order) throw notFound();
  return order;
}

async function trackingView(order) {
  const [shop, livreur, settings] = await Promise.all([
    order.shopId ? Shop.findById(order.shopId).select('name phone') : null,
    order.livreurId ? User.findById(order.livreurId).select('name phone') : null,
    Settings.getMain(),
  ]);
  return orderForTracking(order, { shop, livreur, settings });
}

export function trackRouter() {
  const router = Router();
  router.use(limiter(60 * 1000, 60));

  router.get('/:token', validate(tokenParams, 'params'), async (req, res) => {
    const order = await findByToken(req.params.token);
    res.json({ order: await trackingView(order) });
  });

  // The person holding the token (the client) may cancel while pending.
  router.post('/:token/cancel', validate(tokenParams, 'params'), validate(cancelSchema), async (req, res) => {
    const order = await findByToken(req.params.token);
    // Whoever holds the token acts here as the client (staff use their own screens).
    const actor = { role: req.user?.role === 'client' ? 'client' : 'guest', id: req.user?._id ?? null, shopId: null, viaTrackingToken: true };
    const updated = await applyTransition(order._id, 'cancelled', actor, { reason: req.body.reason });
    res.json({ order: await trackingView(updated) });
  });

  // Ramadan: approve or refuse the real price. Refusing cancels the order.
  router.post(
    '/:token/price',
    validate(tokenParams, 'params'),
    validate(z.object({ decision: z.enum(['approve', 'refuse']) }).strict()),
    async (req, res) => {
      const order = await findByToken(req.params.token);
      if (order.type !== 'ramadan' || order.priceStatus !== 'awaiting_approval' || order.status !== 'accepted') {
        throw conflict('invalid_transition');
      }
      const actor = { role: req.user?.role === 'client' ? 'client' : 'guest', id: req.user?._id ?? null };
      const approve = req.body.decision === 'approve';
      const update = approve
        ? { $set: { priceStatus: 'approved' } }
        : {
            $set: { priceStatus: 'refused', status: 'cancelled' },
            $push: { statusHistory: historyEntry('cancelled', actor, 'price_refused') },
          };
      const updated = await Order.findOneAndUpdate(
        { _id: order._id, status: 'accepted', priceStatus: 'awaiting_approval' },
        update,
        { new: true },
      );
      if (!updated) throw conflict('order_changed');
      emitOrder(updated, approve ? 'price' : 'status');
      res.json({ order: await trackingView(updated) });
    },
  );

  return router;
}
