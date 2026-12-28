import { z } from 'zod';
import { Order, Product, Shop, Settings, RAMADAN_CATEGORY } from '../models/index.js';
import { badRequest, conflict, notFound } from './errors.js';
import { generateCode, generateTrackingToken } from './ids.js';
import { customerSchema, objectId } from './schemas.js';
import { historyEntry, actorFrom } from './transitions.js';
import { emitOrder } from '../events.js';

const MAX_LINES = 40;

// Unknown keys (e.g. a "price" or "total" sent by the client) are stripped and ignored.
export const createOrderSchema = z.object({
  type: z.enum(['shop', 'ramadan']).default('shop'),
  shopId: objectId.optional(),
  items: z
    .array(z.object({ productId: objectId, quantity: z.number().positive().max(100) }))
    .min(1)
    .max(MAX_LINES),
  customer: customerSchema,
  requestedFor: z.coerce.date().optional(),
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

  let shop;
  let requestedFor = null;
  if (input.type === 'ramadan') {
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
    if (!shop.isOpen) throw conflict('shop_closed');
  }

  const { items, itemsTotal } = await priceItems(shop._id, input.items);
  const deliveryFee = settings.deliveryFees[input.type];
  const actor = actorFrom(user);
  const isRamadan = input.type === 'ramadan';

  const doc = {
    trackingToken: generateTrackingToken(),
    idempotencyKey: idempotencyKey || undefined,
    type: input.type,
    clientId: user?._id ?? null,
    customer: input.customer,
    // Ramadan groceries are bought by the driver: no shop owns the order.
    shopId: isRamadan ? null : shop._id,
    items,
    itemsTotal,
    deliveryFee,
    total: itemsTotal + deliveryFee,
    status: 'pending',
    statusHistory: [historyEntry('pending', actor)],
    requestedFor,
    estimatedItemsTotal: isRamadan ? itemsTotal : null,
    priceStatus: isRamadan ? 'estimated' : null,
  };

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
        if (existing) return { order: existing, created: false };
      }
      // Otherwise a code collision: retry with a new code.
    }
  }
  throw new Error('could not allocate an order code');
}
