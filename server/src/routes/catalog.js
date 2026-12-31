import { Router } from 'express';
import { z } from 'zod';
import { Shop, Product, Settings, RAMADAN_CATEGORY } from '../models/index.js';
import { limiter } from '../middleware/rateLimit.js';
import { deliveryEtaMinutes } from '../lib/eta.js';
import { checkPromo, publicPromo } from '../lib/promo.js';
import { phone, promoCode } from '../lib/schemas.js';
import { notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../lib/schemas.js';
import { publicShop, publicProduct, publicSettings } from '../lib/serialize.js';

export function catalogRouter() {
  const router = Router();

  router.get('/settings', async (_req, res) => {
    const [settings, etaMinutes] = await Promise.all([Settings.getMain(), deliveryEtaMinutes()]);
    res.json({ settings: { ...publicSettings(settings), etaMinutes } });
  });

  // Checkout preview of a promo code. The server checks it again when the order is created.
  router.post(
    '/promos/check',
    limiter(10 * 60 * 1000, 30),
    validate(z.object({ code: promoCode, phone: phone.optional() }).strict()),
    async (req, res) => {
      const promo = await checkPromo(req.body.code, { phone: req.body.phone });
      res.json({ promo: publicPromo(promo) });
    },
  );

  router.get('/shops', async (_req, res) => {
    const shops = await Shop.find({ isActive: true, category: { $ne: RAMADAN_CATEGORY } }).sort({ isOpen: -1, name: 1 });
    // Cover photo of each shop card: the photo of its first available product (by name), if any.
    const covers = await Product.aggregate([
      { $match: { shopId: { $in: shops.map((s) => s._id) }, isAvailable: true, imageUrl: { $gt: '' } } },
      { $sort: { name: 1 } },
      { $group: { _id: '$shopId', coverUrl: { $first: '$imageUrl' } } },
    ]);
    const coverOf = new Map(covers.map((c) => [String(c._id), c.coverUrl]));
    res.json({ shops: shops.map((s) => ({ ...publicShop(s), coverUrl: coverOf.get(String(s._id)) ?? '' })) });
  });

  router.get('/shops/:id', validate(idParams, 'params'), async (req, res) => {
    const shop = await Shop.findOne({ _id: req.params.id, isActive: true, category: { $ne: RAMADAN_CATEGORY } });
    if (!shop) throw notFound('shop_not_found');
    const products = await Product.find({ shopId: shop._id }).sort({ name: 1 });
    res.json({ shop: publicShop(shop), products: products.map(publicProduct) });
  });

  // Ramadan grocery catalogue (estimated prices).
  router.get('/ramadan', async (_req, res) => {
    const shop = await Shop.findOne({ category: RAMADAN_CATEGORY, isActive: true });
    if (!shop) throw notFound('ramadan_unavailable');
    const products = await Product.find({ shopId: shop._id, isAvailable: true }).sort({ name: 1 });
    res.json({ products: products.map(publicProduct) });
  });

  return router;
}
