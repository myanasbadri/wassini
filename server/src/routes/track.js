import { Router } from 'express';
import { z } from 'zod';
import { Order, Product, Shop, User, Settings, PRICED_LATER, RAMADAN_CATEGORY } from '../models/index.js';
import { publicProduct } from '../lib/serialize.js';
import { isOpenNow } from '../lib/hours.js';
import { deliveryEtaMinutes } from '../lib/eta.js';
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
  const [shop, livreur, settings, etaMinutes] = await Promise.all([
    order.shopId ? Shop.findById(order.shopId).select('name phone') : null,
    order.livreurId ? User.findById(order.livreurId).select('name phone') : null,
    Settings.getMain(),
    order.type === 'shop' ? deliveryEtaMinutes() : null,
  ]);
  return orderForTracking(order, { shop, livreur, settings, etaMinutes });
}

export function trackRouter() {
  const router = Router();
  router.use(limiter(60 * 1000, 60));

  router.get('/:token', validate(tokenParams, 'params'), async (req, res) => {
    const order = await findByToken(req.params.token);
    res.json({ order: await trackingView(order) });
  });

  // Reorder: the same products from the same shop, at today's prices. Unavailable ones are skipped.
  router.get('/:token/reorder', validate(tokenParams, 'params'), async (req, res) => {
    const order = await findByToken(req.params.token);
    if (order.type !== 'shop' || !['delivered', 'cancelled'].includes(order.status)) throw conflict('invalid_transition');
    const shop = await Shop.findOne({ _id: order.shopId, isActive: true, category: { $ne: RAMADAN_CATEGORY } });
    if (!shop) throw notFound('shop_not_found');
    const ids = order.items.map((i) => i.productId).filter(Boolean);
    const products = await Product.find({ _id: { $in: ids }, shopId: shop._id, isAvailable: true });
    const byId = new Map(products.map((p) => [String(p._id), p]));
    // Options were copied by name: find them again on the product as it is now. A line whose options
    // no longer exist, or that now needs a choice it never had, counts as missing.
    const optionsNow = (product, item) => {
      const options = [];
      for (const o of item.options ?? []) {
        const group = product.optionGroups.find((g) => g.name === o.group);
        const choice = group?.choices.find((c) => c.name === o.choice);
        if (!choice) return null;
        options.push({ groupId: String(group._id), choiceId: String(choice._id), group: group.name, choice: choice.name, extra: choice.extra });
      }
      const missingRequired = product.optionGroups.some((g) => g.required && !options.some((o) => o.groupId === String(g._id)));
      return missingRequired ? null : options;
    };
    const lines = [];
    for (const i of order.items) {
      const product = byId.get(String(i.productId));
      const options = product && optionsNow(product, i);
      if (options) lines.push({ product: publicProduct(product), quantity: i.quantity, options });
    }
    res.json({
      shop: { id: String(shop._id), name: shop.name, isOpen: isOpenNow(shop) },
      lines,
      missing: order.items.length - lines.length,
    });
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
      if (!PRICED_LATER.includes(order.type) || order.priceStatus !== 'awaiting_approval' || order.status !== 'accepted') {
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
