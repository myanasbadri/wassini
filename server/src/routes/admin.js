import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { BlockedPhone, Order, Product, Promo, Settings, Shop, User, ORDER_STATUSES } from '../models/index.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  blockedPhoneSchema,
  idParams,
  objectId,
  productSchema,
  promoSchema,
  promoUpdateSchema,
  settingsSchema,
  shopSchema,
  userUpdateSchema,
} from '../lib/schemas.js';
import { isOpenNow } from '../lib/hours.js';
import { phone8 } from '../lib/phone.js';
import { orderForStaff, publicProduct, publicSettings } from '../lib/serialize.js';
import { TIMEZONE, startOfTunisDay } from '../lib/time.js';
import { STAFF_POPULATE } from './orders.js';

const adminShop = (s) => ({
  id: String(s._id),
  name: s.name,
  category: s.category,
  phone: s.phone,
  address: s.address,
  isOpen: s.isOpen,
  isOpenNow: isOpenNow(s),
  hours: s.hours?.open ? { open: s.hours.open, close: s.hours.close } : null,
  isActive: s.isActive,
});
const adminPromo = (p) => ({
  id: String(p._id),
  code: p.code,
  kind: p.kind,
  amount: p.amount,
  minItemsTotal: p.minItemsTotal,
  firstOrderOnly: p.firstOrderOnly,
  maxUses: p.maxUses,
  uses: p.uses,
  isActive: p.isActive,
  expiresAt: p.expiresAt,
});
const dayParam = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const tunisDay = (date) => {
  const start = date ? new Date(`${date}T00:00:00+01:00`) : startOfTunisDay();
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000) };
};
const adminUser = (u) => ({ ...u.toPublic(), isBlocked: u.isBlocked, createdAt: u.createdAt });

const ordersQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  shopId: objectId.optional(),
  late: z.enum(['1']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // a Tunisian calendar day
  q: z.string().trim().max(10).optional(), // order code
});

export function adminRouter() {
  const router = Router();
  router.use(requireRole('admin'));

  // Orders with filters.
  router.get('/orders', validate(ordersQuery, 'query'), async (req, res) => {
    const { status, shopId, late, date, q } = req.validQuery;
    const filter = {};
    if (status) filter.status = status;
    if (shopId) filter.shopId = shopId;
    if (late) Object.assign(filter, { status: 'pending', lateAt: { $ne: null } });
    if (q) filter.code = q.toUpperCase();
    if (date) {
      const start = new Date(`${date}T00:00:00+01:00`);
      filter.createdAt = { $gte: start, $lt: new Date(start.getTime() + 24 * 3600 * 1000) };
    }
    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(200).populate(STAFF_POPULATE);
    res.json({ orders: orders.map((o) => orderForStaff(o, 'admin')) });
  });

  // Daily totals of delivered orders (cash collected) and cancellations, Tunisian days.
  router.get('/stats/daily', validate(z.object({ days: z.coerce.number().int().min(1).max(90).default(14) }), 'query'), async (req, res) => {
    const since = new Date(Date.now() - req.validQuery.days * 24 * 3600 * 1000);
    const rows = await Order.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TIMEZONE } },
          orders: { $sum: 1 },
          delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          itemsTotal: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$itemsTotal', 0] } },
          deliveryFees: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$deliveryFee', 0] } },
          total: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$total', 0] } },
        },
      },
      { $sort: { _id: -1 } },
    ]);
    res.json({ days: rows.map(({ _id, ...r }) => ({ date: _id, ...r })) });
  });

  // Shops.
  router.get('/shops', async (_req, res) => {
    const shops = await Shop.find().sort({ name: 1 });
    res.json({ shops: shops.map(adminShop) });
  });
  router.post('/shops', validate(shopSchema), async (req, res) => {
    res.status(201).json({ shop: adminShop(await Shop.create(req.body)) });
  });
  router.patch('/shops/:id', validate(idParams, 'params'), validate(shopSchema.partial()), async (req, res) => {
    const shop = await Shop.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
    if (!shop) throw notFound();
    res.json({ shop: adminShop(shop) });
  });

  // Products of any shop.
  router.get('/shops/:id/products', validate(idParams, 'params'), async (req, res) => {
    const products = await Product.find({ shopId: req.params.id }).sort({ name: 1 });
    res.json({ products: products.map(publicProduct) });
  });
  router.post('/shops/:id/products', validate(idParams, 'params'), validate(productSchema), async (req, res) => {
    if (!(await Shop.exists({ _id: req.params.id }))) throw notFound('shop_not_found');
    const product = await Product.create({ ...req.body, shopId: req.params.id });
    res.status(201).json({ product: publicProduct(product) });
  });
  router.patch('/products/:id', validate(idParams, 'params'), validate(productSchema.partial()), async (req, res) => {
    const product = await Product.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
    if (!product) throw notFound();
    res.json({ product: publicProduct(product) });
  });

  // Users and roles. Only an admin changes roles; an admin cannot demote or block themselves.
  router.get('/users', validate(z.object({ q: z.string().trim().max(100).optional() }), 'query'), async (req, res) => {
    const { q } = req.validQuery;
    const esc = q?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filter = esc ? { $or: [{ email: new RegExp(esc, 'i') }, { name: new RegExp(esc, 'i') }] } : {};
    const users = await User.find(filter).sort({ createdAt: -1 }).limit(200);
    res.json({ users: users.map(adminUser) });
  });
  router.patch('/users/:id', validate(idParams, 'params'), validate(userUpdateSchema), async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw notFound();
    const isSelf = user._id.equals(req.user._id);
    if (isSelf && ((req.body.role && req.body.role !== 'admin') || req.body.isBlocked)) throw badRequest('cannot_change_self');

    const next = { ...req.body };
    const role = next.role ?? user.role;
    if (role === 'shop') {
      const shopId = next.shopId !== undefined ? next.shopId : user.shopId;
      if (!shopId || !(await Shop.exists({ _id: shopId }))) throw badRequest('shop_required');
    } else if (next.role) {
      next.shopId = null; // only shop staff are linked to a shop
    }
    Object.assign(user, next);
    await user.save();
    res.json({ user: adminUser(user) });
  });

  // Drivers list (to assign an order).
  router.get('/livreurs', async (_req, res) => {
    const users = await User.find({ role: 'livreur', isBlocked: false }).sort({ name: 1 });
    res.json({ livreurs: users.map((u) => ({ id: String(u._id), name: u.name, phone: u.phone, isOnline: u.isOnline !== false })) });
  });

  // Cash each driver still holds: delivered orders not yet handed in.
  router.get('/cash', async (_req, res) => {
    const rows = await Order.aggregate([
      { $match: { status: 'delivered', settledAt: null, livreurId: { $ne: null } } },
      { $group: { _id: '$livreurId', orders: { $sum: 1 }, cash: { $sum: '$total' }, since: { $min: '$updatedAt' } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
      { $sort: { cash: -1 } },
    ]);
    res.json({
      drivers: rows.map((r) => ({ id: String(r._id), name: r.u[0]?.name ?? '', phone: r.u[0]?.phone ?? '', orders: r.orders, cash: r.cash, since: r.since })),
    });
  });
  // The admin received this driver's cash: mark all his delivered, unsettled orders.
  router.post('/livreurs/:id/settle', validate(idParams, 'params'), async (req, res) => {
    const filter = { livreurId: new mongoose.Types.ObjectId(req.params.id), status: 'delivered', settledAt: null };
    const [{ cash = 0, orders = 0 } = {}] = await Order.aggregate([
      { $match: filter },
      { $group: { _id: null, cash: { $sum: '$total' }, orders: { $sum: 1 } } },
    ]);
    if (!orders) throw conflict('nothing_to_settle');
    const r = await Order.updateMany(filter, { $set: { settledAt: new Date() } });
    res.json({ settled: { orders: r.modifiedCount, cash } });
  });

  // Summary of one Tunisian day (default today).
  router.get('/stats/summary', validate(dayParam, 'query'), async (req, res) => {
    const { start, end } = tunisDay(req.validQuery.date);
    const orders = await Order.find({ createdAt: { $gte: start, $lt: end } })
      .select('status total deliveryFee discount lateAt shopId createdAt statusHistory')
      .populate({ path: 'shopId', select: 'name' });
    const delivered = orders.filter((o) => o.status === 'delivered');
    const cancelled = orders.filter((o) => o.status === 'cancelled');
    const reasons = {};
    for (const o of cancelled) {
      const r = o.statusHistory.findLast((h) => h.status === 'cancelled')?.reason ?? 'other';
      reasons[r] = (reasons[r] ?? 0) + 1;
    }
    const shops = new Map();
    for (const o of delivered) {
      if (!o.shopId) continue;
      const k = String(o.shopId._id);
      const row = shops.get(k) ?? { name: o.shopId.name, orders: 0, total: 0 };
      row.orders += 1;
      row.total += o.total;
      shops.set(k, row);
    }
    const minutes = delivered
      .map((o) => o.statusHistory.find((h) => h.status === 'delivered'))
      .map((h, i) => (h ? (h.at - delivered[i].createdAt) / 60000 : null))
      .filter((m) => m != null);
    const sum = (list, k) => list.reduce((s, o) => s + (o[k] ?? 0), 0);
    res.json({
      summary: {
        date: req.validQuery.date ?? null,
        orders: orders.length,
        delivered: delivered.length,
        cancelled: cancelled.length,
        cancelReasons: reasons,
        late: orders.filter((o) => o.lateAt).length,
        revenue: sum(delivered, 'total'),
        deliveryFees: sum(delivered, 'deliveryFee'),
        discounts: sum(delivered, 'discount'),
        avgDeliveryMinutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null,
        topShops: [...shops.values()].sort((a, b) => b.orders - a.orders || b.total - a.total).slice(0, 5),
      },
    });
  });

  // Promo codes.
  router.get('/promos', async (_req, res) => {
    const promos = await Promo.find().sort({ createdAt: -1 });
    res.json({ promos: promos.map(adminPromo) });
  });
  router.post('/promos', validate(promoSchema), async (req, res) => {
    if (await Promo.exists({ code: req.body.code })) throw conflict('promo_exists');
    res.status(201).json({ promo: adminPromo(await Promo.create(req.body)) });
  });
  router.patch('/promos/:id', validate(idParams, 'params'), validate(promoUpdateSchema), async (req, res) => {
    const promo = await Promo.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
    if (!promo) throw notFound();
    res.json({ promo: adminPromo(promo) });
  });

  // Blocked phone numbers (orders from them are refused).
  router.get('/blocked-phones', async (_req, res) => {
    const list = await BlockedPhone.find().sort({ createdAt: -1 });
    res.json({ phones: list.map((b) => ({ id: String(b._id), phone: b.phone, note: b.note, createdAt: b.createdAt })) });
  });
  router.post('/blocked-phones', validate(blockedPhoneSchema), async (req, res) => {
    const number = phone8(req.body.phone);
    const b = await BlockedPhone.findOneAndUpdate(
      { phone: number },
      { $set: { note: req.body.note }, $setOnInsert: { phone: number } },
      { upsert: true, new: true },
    );
    res.status(201).json({ phone: { id: String(b._id), phone: b.phone, note: b.note, createdAt: b.createdAt } });
  });
  router.delete('/blocked-phones/:id', validate(idParams, 'params'), async (req, res) => {
    const r = await BlockedPhone.deleteOne({ _id: req.params.id });
    if (!r.deletedCount) throw notFound();
    res.json({ ok: true });
  });

  // Settings: fees, phones, service open.
  router.get('/settings', async (_req, res) => {
    res.json({ settings: publicSettings(await Settings.getMain()) });
  });
  router.patch('/settings', validate(settingsSchema), async (req, res) => {
    await Settings.getMain();
    const settings = await Settings.findOneAndUpdate({ key: 'main' }, { $set: req.body }, { new: true, runValidators: true });
    res.json({ settings: publicSettings(settings) });
  });

  return router;
}
