import { Order, Promo } from '../models/index.js';
import { badRequest, conflict } from './errors.js';
import { phoneVariants } from './phone.js';

const usable = (now) => ({
  isActive: true,
  $and: [
    { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
    { $or: [{ maxUses: 0 }, { $expr: { $lt: ['$uses', '$maxUses'] } }] },
  ],
});

/**
 * Check a promo code for this client. Throws promo_invalid (unknown, inactive, expired or used up),
 * promo_first_order or promo_min_total. itemsTotal is optional (checked again at order creation).
 */
export async function checkPromo(code, { phone, itemsTotal } = {}, now = new Date()) {
  const promo = await Promo.findOne({ code: String(code).toUpperCase(), ...usable(now) });
  if (!promo) throw badRequest('promo_invalid');
  if (itemsTotal != null && itemsTotal < promo.minItemsTotal) throw conflict('promo_min_total');
  if (promo.firstOrderOnly && phone) {
    const earlier = await Order.exists({ 'customer.phone': { $in: phoneVariants(phone) }, status: { $ne: 'cancelled' } });
    if (earlier) throw conflict('promo_first_order');
  }
  return promo;
}

/** Discount in millimes, never more than what the client pays. */
export function discountFor(promo, { itemsTotal, deliveryFee }) {
  const raw = promo.kind === 'free_delivery' ? deliveryFee : promo.amount;
  return Math.max(0, Math.min(raw, itemsTotal + deliveryFee));
}

/** Count one use, atomically respecting maxUses. Returns false if it ran out meanwhile. */
export async function takePromo(promo, now = new Date()) {
  const r = await Promo.updateOne({ _id: promo._id, ...usable(now) }, { $inc: { uses: 1 } });
  return r.modifiedCount === 1;
}

export const releasePromo = (promo) => Promo.updateOne({ _id: promo._id, uses: { $gt: 0 } }, { $inc: { uses: -1 } });

/** What the checkout needs to show a preview. */
export const publicPromo = (p) => ({ code: p.code, kind: p.kind, amount: p.amount, minItemsTotal: p.minItemsTotal, firstOrderOnly: p.firstOrderOnly });
