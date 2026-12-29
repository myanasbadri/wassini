import { z } from 'zod';
import { BlockedPhone, Order, Product, Shop, Settings, RAMADAN_CATEGORY } from '../models/index.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { generateCode, generateTrackingToken } from './ids.js';
import { customerSchema, objectId, promoCode } from './schemas.js';
import { isOpenNow } from './hours.js';
import { phone8 } from './phone.js';
import { checkPromo, discountFor, releasePromo, takePromo } from './promo.js';
import { historyEntry, actorFrom } from './transitions.js';
import { emitOrder } from '../events.js';

const MAX_LINES = 40;

// Unknown keys (e.g. a "price" or "total" sent by the client) are stripped and ignored.
export const createOrderSchema = z
  .object({
    type: z.enum(['shop', 'ramadan', 'errand']).default('shop'),
    shopId: objectId.optional(),
    items: z
      .array(z.object({ productId: objectId, quantity: z.number().positive().max(100) }))
      .max(MAX_LINES)
      .default([]),
    // Errand only: the special request in the client's words.
    request: z.string().trim().max(500).optional(),
    customer: customerSchema,
    requestedFor: z.coerce.date().optional(),
    promoCode: promoCode.optional(),
  })
  .refine((o) => (o.type === 'errand' ? (o.request ?? '').length >= 5 : o.items.length >= 1), {
    message: 'items or request required',
    path: ['items'],
  });

export const idempotencyKeySchema = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);

function validQuantity(unit, q) {
  if (unit === 'kg') return Number.isInteger(q * 4) && q <= 30; // steps of 250 g
  return Number.isInteger(q) && q <= 50;
}

/** Price every line from the database. Never trust prices sent by the client. */
async function priceItems(shopId, lines) {
  // Merge duplicate lines of the same product.
  const merged = new Map();
  for (const { productId, quantity } of lines) merged.set(productId, (merged.get(productId) ?? 0) + quantity);

  const products = await Product.find({ _id: { $in: [...merged.keys()] }, shopId });
  if (products.length !== merged.size) throw badRequest('unknown_product');

  const items = [];
  for (const p of products) {
    if (!p.isAvailable) throw conflict('product_unavailable');
    const quantity = merged.get(p._id.toString());
    if (!validQuantity(p.unit, quantity)) throw badRequest('invalid_quantity');
    items.push({ productId: p._id, name: p.name, unitPrice: p.price, unit: p.unit, quantity });
  }
  const itemsTotal = items.reduce((sum, i) => sum + Math.round(i.unitPrice * i.quantity), 0);
  return { items, itemsTotal };
}

async function findRamadanShop() {
  return Shop.findOne({ category: RAMADAN_CATEGORY, isActive: true });
}

export async function createOrder(input, user, idempotencyKey) {
  if (idempotencyKey) {
    const existing = await Order.findOne({ idempotencyKey });
    if (existing) return { order: existing, created: false };
  }

  const settings = await Settings.getMain();
  if (!settings.isServiceOpen) throw conflict('service_closed');
  if (await BlockedPhone.exists({ phone: phone8(input.customer.phone) })) throw forbidden('phone_blocked');

  let shop = null;
  let requestedFor = null;
  if (input.type === 'errand') {
    // No shop and no products: the driver does what the client wrote, then enters the price.
  } else if (input.type === 'ramadan') {
    shop = await findRamadanShop();
    if (!shop) throw notFound('ramadan_unavailable');
    const now = Date.now();
    const t = input.requestedFor?.getTime();
    if (!t || t < now + 30 * 60 * 1000 || t > now + 7 * 24 * 3600 * 1000) throw badRequest('invalid_requested_for');
    requestedFor = input.requestedFor;
  } else {
    if (!input.shopId) throw badRequest('shop_required');
    shop = await Shop.findOne({ _id: input.shopId, isActive: true, category: { $ne: RAMADAN_CATEGORY } });
    if (!shop) throw notFound('shop_not_found');
    if (!isOpenNow(shop)) throw conflict('shop_closed');
  }

  const { items, itemsTotal } = shop ? await priceItems(shop._id, input.items) : { items: [], itemsTotal: 0 };
  const deliveryFee = settings.deliveryFees[input.type] ?? 0;
  const actor = actorFrom(user);
  const pricedLater = input.type !== 'shop';

  // Promo: checked here again (the checkout preview is only a preview).
  const promo = input.promoCode ? await checkPromo(input.promoCode, { phone: input.customer.phone, itemsTotal }) : null;
  const discount = promo ? discountFor(promo, { itemsTotal, deliveryFee }) : 0;

  const doc = {
    trackingToken: generateTrackingToken(),
    idempotencyKey: idempotencyKey || undefined,
    type: input.type,
    clientId: user?._id ?? null,
    customer: input.customer,
    // Ramadan groceries and errands are bought by the driver: no shop owns the order.
    shopId: input.type === 'shop' ? shop._id : null,
    items,
    itemsTotal,
    deliveryFee,
    discount,
    promoCode: promo ? promo.code : null,
    total: itemsTotal + deliveryFee - discount,
    status: 'pending',
    statusHistory: [historyEntry('pending', actor)],
    requestedFor,
    request: input.type === 'errand' ? input.request : '',
    estimatedItemsTotal: pricedLater ? itemsTotal : null,
    priceStatus: pricedLater ? 'estimated' : null,
  };

  if (promo && !(await takePromo(promo))) throw badRequest('promo_invalid');
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const order = await Order.create({ ...doc, code: generateCode() });
        emitOrder(order, 'created');
        return { order, created: true };
      } catch (err) {
        if (err?.code !== 11000) throw err;
        // Same idempotency key raced in: return the order that won.
        if (idempotencyKey && err.keyPattern?.idempotencyKey) {
          const existing = await Order.findOne({ idempotencyKey });
          if (existing) {
            if (promo) await releasePromo(promo);
            return { order: existing, created: false };
          }
        }
        // Otherwise a code collision: retry with a new code.
      }
    }
    throw new Error('could not allocate an order code');
  } catch (err) {
    if (promo) await releasePromo(promo);
    throw err;
  }
}
