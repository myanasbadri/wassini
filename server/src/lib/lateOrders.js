import { Order } from '../models/index.js';
import { emitOrder } from '../events.js';

export const LATE_AFTER_MS = 5 * 60 * 1000;
export const CHECK_EVERY_MS = 60 * 1000;

/**
 * Flag orders pending for more than 5 minutes. State lives in the database (lateAt),
 * so a server restart neither loses nor repeats an alert.
 */
export async function flagLateOrders(now = new Date()) {
  const cutoff = new Date(now.getTime() - LATE_AFTER_MS);
  const candidates = await Order.find({ status: 'pending', lateAt: null, createdAt: { $lte: cutoff } }).select('_id');
  const flagged = [];
  for (const { _id } of candidates) {
    const order = await Order.findOneAndUpdate({ _id, status: 'pending', lateAt: null }, { $set: { lateAt: now } }, { new: true });
    if (order) {
      flagged.push(order);
      emitOrder(order, 'late');
    }
  }
  return flagged;
}

export function startLateOrderChecker() {
  const tick = () => flagLateOrders().catch((err) => console.error(`[late-orders] ${err.message}`));
  tick();
  return setInterval(tick, CHECK_EVERY_MS);
}
