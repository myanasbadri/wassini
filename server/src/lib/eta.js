import { Order } from '../models/index.js';

const SAMPLE = 30;
const MIN_SAMPLES = 3;
const WINDOW_MS = 14 * 24 * 3600 * 1000;
const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, value: null };

/** Median of the order → delivered durations, rounded up to 5 minutes. Null with too little data. */
export function medianMinutes(durationsMs) {
  if (durationsMs.length < MIN_SAMPLES) return null;
  const sorted = [...durationsMs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.max(5, Math.ceil(median / 60000 / 5) * 5);
}

/** Typical delivery time of shop orders lately. Cached a few minutes (it is derived data only). */
export async function deliveryEtaMinutes({ fresh = false } = {}) {
  if (!fresh && Date.now() - cache.at < CACHE_MS) return cache.value;
  const orders = await Order.find({ type: 'shop', status: 'delivered', updatedAt: { $gte: new Date(Date.now() - WINDOW_MS) } })
    .sort({ updatedAt: -1 })
    .limit(SAMPLE)
    .select('createdAt statusHistory');
  const durations = orders
    .map((o) => {
      const done = o.statusHistory.find((h) => h.status === 'delivered');
      return done ? done.at - o.createdAt : null;
    })
    .filter((d) => d != null && d > 0);
  cache = { at: Date.now(), value: medianMinutes(durations) };
  return cache.value;
}
