// Shop opening hours, in Tunisian time (UTC+1 all year, see time.js).
const TUNIS_OFFSET_MIN = 60;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Minutes since midnight in Tunisia. */
export function tunisMinutes(now = new Date()) {
  return (now.getUTCHours() * 60 + now.getUTCMinutes() + TUNIS_OFFSET_MIN) % (24 * 60);
}

/** Inside { open, close }? close < open means the shop closes after midnight. */
export function withinHours(hours, now = new Date()) {
  if (!hours) return true;
  const t = tunisMinutes(now);
  const open = toMinutes(hours.open);
  const close = toMinutes(hours.close);
  if (open === close) return true; // same time = all day
  return open < close ? t >= open && t < close : t >= open || t < close;
}

/** The shop takes orders now: the manual switch is on AND we are inside its hours. */
export const isOpenNow = (shop, now = new Date()) => Boolean(shop.isOpen) && withinHours(shop.hours, now);
