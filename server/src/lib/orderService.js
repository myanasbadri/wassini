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
      .array(
        z.object({
          productId: objectId,
          quantity: z.number().positive().max(100),
          // Chosen options: one choice per "choose one" group.
          options: z.array(z.object({ groupId: objectId, choiceId: objectId }).strict()).max(5).default([]),
        }),
      )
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

/**
 * The chosen options of a line, checked against the product: known group and choice, at most one choice
 * per group, every required group answered. Returns them copied by name, and the extra price per unit.
 */
function resolveOptions(product, selections) {
  const groups = product.optionGroups ?? [];
  const chosen = new Map();
  for (const { groupId, choiceId } of selections) {
    const group = groups.find((g) => String(g._id) === groupId);
    const choice = group?.choices.find((c) => String(c._id) === choiceId);
    if (!choice || chosen.has(groupId)) throw badRequest('invalid_options');
    chosen.set(groupId, { group, choice });
  }
  if (groups.some((g) => g.required && !chosen.has(String(g._id)))) throw badRequest('invalid_options');
  // Same order as on the product, so the receipt reads the same way every time.
  const options = groups
    .filter((g) => chosen.has(String(g._id)))
    .map((g) => {
      const { choice } = chosen.get(String(g._id));
      return { group: g.name, choice: choice.name, extra: choice.extra };
    });
  return { options, extra: options.reduce((sum, o) => sum + o.extra, 0) };
}

const lineKey = ({ productId, options }) =>
  `${productId}|${options.map((o) => `${o.groupId}:${o.choiceId}`).sort().join(',')}`;

/** Price every line from the database. Never trust prices sent by the client. */
async function priceItems(shopId, lines) {
  // Merge duplicate lines: same product with the same options.
  const merged = new Map();
  for (const line of lines) {
    const key = lineKey(line);
    const prev = merged.get(key);
    merged.set(key, { ...line, quantity: (prev?.quantity ?? 0) + line.quantity });
  }

  const ids = [...new Set([...merged.values()].map((l) => l.productId))];
  const products = await Product.find({ _id: { $in: ids }, shopId });
  if (products.length !== ids.length) throw badRequest('unknown_product');
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  const items = [];
  for (const { productId, quantity, options: selections } of merged.values()) {
    const p = byId.get(productId);
    if (!p.isAvailable) throw conflict('product_unavailable');
    if (!validQuantity(p.unit, quantity)) throw badRequest('invalid_quantity');
    const { options, extra } = resolveOptions(p, selections);
    items.push({ productId: p._id, name: p.name, unitPrice: p.price + extra, unit: p.unit, quantity, options });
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
