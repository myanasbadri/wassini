import { Router } from 'express';
import { z } from 'zod';
import { Order, PRICED_LATER } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { limiter } from '../middleware/rateLimit.js';
import { createOrder, createOrderSchema, idempotencyKeySchema } from '../lib/orderService.js';
import { applyTransition, actorFrom } from '../lib/transitions.js';
import { idParams, millimes, statusChangeSchema } from '../lib/schemas.js';
import { orderForStaff } from '../lib/serialize.js';
import { emitOrder } from '../events.js';

const STAFF_POPULATE = [
  { path: 'shopId', select: 'name phone address' },
  { path: 'livreurId', select: 'name phone' },
];

export function ordersRouter() {
  const router = Router();

  // Create an order (guest or logged in). Header "Idempotency-Key" makes retries safe.
  router.post('/', limiter(10 * 60 * 1000, 20), validate(createOrderSchema), async (req, res) => {
    const rawKey = req.get('idempotency-key');
    let key = null;
    if (rawKey !== undefined) {
      const parsed = idempotencyKeySchema.safeParse(rawKey);
      if (!parsed.success) throw badRequest('invalid_idempotency_key');
      key = parsed.data;
    }
    const { order, created } = await createOrder(req.body, req.user, key);
    res.status(created ? 201 : 200).json({
      order: { code: order.code, trackingToken: order.trackingToken, total: order.total, status: order.status },
    });
  });

  // A logged-in client's own orders.
  router.get('/mine', requireAuth, async (req, res) => {
    const orders = await Order.find({ clientId: req.user._id }).sort({ createdAt: -1 }).limit(30).populate({ path: 'shopId', select: 'name' });
    res.json({
      orders: orders.map((o) => ({
        code: o.code,
        trackingToken: o.trackingToken,
        type: o.type,
        shopName: o.shopId?.name ?? null,
        status: o.status,
        total: o.total,
        createdAt: o.createdAt,
      })),
    });
  });

  // Status change by livreur, shop, admin or the client who owns it (cancel). One module decides.
  router.patch('/:id/status', requireAuth, validate(idParams, 'params'), validate(statusChangeSchema), async (req, res) => {
    const { status, reason, livreurId } = req.body;
    if (livreurId && req.user.role !== 'admin') throw forbidden('not_allowed');
    if (req.user.role === 'shop' && !req.user.shopId) throw forbidden('no_shop');
    const order = await applyTransition(req.params.id, status, actorFrom(req.user), { reason, livreurId });
    await order.populate(STAFF_POPULATE);
    res.json({ order: orderForStaff(order, req.user.role) });
  });

  // Ramadan and errands: the assigned livreur enters the real price after buying; the client must approve it.
  // An errand may cost nothing (just carrying something): 0 is allowed there.
  router.patch(
    '/:id/price',
    requireRole('livreur', 'admin'),
    validate(idParams, 'params'),
    validate(z.object({ itemsTotal: millimes }).strict()),
    async (req, res) => {
      const order = await Order.findById(req.params.id);
      if (!order) throw notFound();
      if (!PRICED_LATER.includes(order.type)) throw conflict('not_ramadan');
      if (order.type === 'ramadan' && req.body.itemsTotal < 1) throw badRequest('validation_error');
      if (req.user.role === 'livreur' && String(order.livreurId) !== String(req.user._id)) throw forbidden('not_allowed');
      if (order.status !== 'accepted' || !['estimated', 'awaiting_approval'].includes(order.priceStatus)) {
        throw conflict('invalid_transition');
      }
      const { itemsTotal } = req.body;
      const updated = await Order.findOneAndUpdate(
        { _id: order._id, status: 'accepted', priceStatus: { $in: ['estimated', 'awaiting_approval'] } },
        { $set: { itemsTotal, total: Math.max(0, itemsTotal + order.deliveryFee - (order.discount ?? 0)), priceStatus: 'awaiting_approval' } },
        { new: true },
      ).populate(STAFF_POPULATE);
      if (!updated) throw conflict('order_changed');
      emitOrder(updated, 'price');
      res.json({ order: orderForStaff(updated, req.user.role) });
    },
  );

  return router;
}

export { STAFF_POPULATE };
