import { Router } from 'express';
import { z } from 'zod';
import { Order, Product, Shop } from '../models/index.js';
import { forbidden, notFound } from '../lib/errors.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { hoursSchema, idParams, productSchema } from '../lib/schemas.js';
import { orderForStaff, ownShop, publicProduct } from '../lib/serialize.js';
import { startOfTunisDay } from '../lib/time.js';
import { STAFF_POPULATE } from './orders.js';

// Every query below is filtered on req.user.shopId: a shop only ever sees its own data.
export function shopRouter() {
  const router = Router();
  router.use(requireRole('shop'), (req, _res, next) => {
    if (!req.user.shopId) throw forbidden('no_shop');
    next();
  });

  router.get('/me', async (req, res) => {
    const shop = await Shop.findById(req.user.shopId);
    if (!shop) throw notFound('shop_not_found');
    res.json({ shop: ownShop(shop) });
  });

  // The open/closed switch and the opening hours.
  router.patch('/me', validate(z.object({ isOpen: z.boolean().optional(), hours: hoursSchema.optional() }).strict()), async (req, res) => {
    const shop = await Shop.findByIdAndUpdate(req.user.shopId, { $set: req.body }, { new: true, runValidators: true });
    if (!shop) throw notFound('shop_not_found');
    res.json({ shop: ownShop(shop) });
  });

  // Active orders + today's finished ones.
  router.get('/orders', async (req, res) => {
    const orders = await Order.find({
      shopId: req.user.shopId,
      $or: [{ status: { $nin: ['delivered', 'cancelled'] } }, { createdAt: { $gte: startOfTunisDay() } }],
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate(STAFF_POPULATE);
    res.json({ orders: orders.map((o) => orderForStaff(o, 'shop')) });
  });

  router.get('/orders/:id', validate(idParams, 'params'), async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, shopId: req.user.shopId }).populate(STAFF_POPULATE);
    if (!order) throw notFound();
    res.json({ order: orderForStaff(order, 'shop') });
  });

  router.get('/products', async (req, res) => {
    const products = await Product.find({ shopId: req.user.shopId }).sort({ name: 1 });
    res.json({ products: products.map(publicProduct) });
  });

  router.post('/products', validate(productSchema), async (req, res) => {
    const product = await Product.create({ ...req.body, shopId: req.user.shopId });
    res.status(201).json({ product: publicProduct(product) });
  });

  router.patch('/products/:id', validate(idParams, 'params'), validate(productSchema.partial()), async (req, res) => {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, shopId: req.user.shopId },
      { $set: req.body },
      { new: true, runValidators: true },
    );
    if (!product) throw notFound();
    res.json({ product: publicProduct(product) });
  });

  return router;
}
