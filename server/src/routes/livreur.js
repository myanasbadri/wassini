import { Router } from 'express';
import { Order } from '../models/index.js';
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

  // My active orders + today's cash (cash on delivery: total of today's delivered orders).
  router.get('/orders/mine', async (req, res) => {
    const me = req.user._id;
    const [active, deliveredToday] = await Promise.all([
      Order.find({ livreurId: me, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).populate(STAFF_POPULATE),
      Order.find({ livreurId: me, status: 'delivered', updatedAt: { $gte: startOfTunisDay() } }).select('total'),
    ]);
    res.json({
      orders: active.map((o) => orderForStaff(o, 'livreur')),
      today: { delivered: deliveredToday.length, cash: deliveredToday.reduce((s, o) => s + o.total, 0) },
    });
  });

  return router;
}
