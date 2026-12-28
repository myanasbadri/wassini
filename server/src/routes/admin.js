import { Router } from 'express';
import { z } from 'zod';
import { Order, Product, Settings, Shop, User, ORDER_STATUSES } from '../models/index.js';
import { badRequest, notFound } from '../lib/errors.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams, objectId, productSchema, settingsSchema, shopSchema, userUpdateSchema } from '../lib/schemas.js';
import { orderForStaff, publicProduct, publicSettings } from '../lib/serialize.js';
import { TIMEZONE } from '../lib/time.js';
import { STAFF_POPULATE } from './orders.js';

const adminShop = (s) => ({
  id: String(s._id),
  name: s.name,
  category: s.category,
  phone: s.phone,
  address: s.address,
  isOpen: s.isOpen,
  isActive: s.isActive,
});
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
    res.json({ livreurs: users.map((u) => ({ id: String(u._id), name: u.name, phone: u.phone })) });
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
