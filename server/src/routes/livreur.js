import { Router } from 'express';
import { z } from 'zod';
import { Order, User } from '../models/index.js';
import { validate } from '../middleware/validate.js';
import { requireRole } from '../middleware/auth.js';
import { orderForStaff } from '../lib/serialize.js';
import { startOfTunisDay } from '../lib/time.js';
import { STAFF_POPULATE } from './orders.js';

const ACTIVE = ['accepted', 'preparing', 'ready', 'on_the_way'];

export function livreurRouter() {
  const router = Router();
  router.use(requireRole('livreur'));

  // New orders waiting for a driver.
  router.get('/orders/pending', async (_req, res) => {
    const orders = await Order.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(50).populate(STAFF_POPULATE);
    res.json({ orders: orders.map((o) => orderForStaff(o, 'livreur')) });
  });

  // Online/offline: offline drivers get no push for new orders.
  router.patch('/me', validate(z.object({ isOnline: z.boolean() }).strict()), async (req, res) => {
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { isOnline: req.body.isOnline } }, { new: true });
    res.json({ user: user.toPublic() });
  });

  // My active orders, today's and this week's earnings, and the cash I still hold.
  router.get('/orders/mine', async (req, res) => {
    const me = req.user._id;
    const today = startOfTunisDay();
    const weekStart = new Date(today.getTime() - 6 * 24 * 3600 * 1000);
    const [active, delivered, unsettled] = await Promise.all([
      Order.find({ livreurId: me, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).populate(STAFF_POPULATE),
      Order.find({ livreurId: me, status: 'delivered', updatedAt: { $gte: weekStart } }).select('total deliveryFee updatedAt'),
      Order.find({ livreurId: me, status: 'delivered', settledAt: null }).select('total'),
    ]);
    const sum = (list) => ({
      delivered: list.length,
      cash: list.reduce((s, o) => s + o.total, 0),
      fees: list.reduce((s, o) => s + o.deliveryFee, 0),
    });
    res.json({
      orders: active.map((o) => orderForStaff(o, 'livreur')),
      today: sum(delivered.filter((o) => o.updatedAt >= today)),
      week: sum(delivered),
      unsettledCash: unsettled.reduce((s, o) => s + o.total, 0),
      isOnline: req.user.isOnline !== false,
    });
  });

  return router;
}
