import { Router } from 'express';
import { Shop, Product, Settings, RAMADAN_CATEGORY } from '../models/index.js';
import { notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../lib/schemas.js';
import { publicShop, publicProduct, publicSettings } from '../lib/serialize.js';

export function catalogRouter() {
  const router = Router();

  router.get('/settings', async (_req, res) => {
    res.json({ settings: publicSettings(await Settings.getMain()) });
  });

  router.get('/shops', async (_req, res) => {
    const shops = await Shop.find({ isActive: true, category: { $ne: RAMADAN_CATEGORY } }).sort({ isOpen: -1, name: 1 });
    res.json({ shops: shops.map(publicShop) });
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
