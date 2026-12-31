import { t } from '../text.js';

/** "× 2" for pieces, "500 غ" / "1,5 كغ" for kilos. */
export function formatQty(quantity, unit) {
  if (unit === 'kg') {
    if (quantity < 1) return `${Math.round(quantity * 1000)} ${t.units.gram}`;
    return `${String(quantity).replace('.', ',')} ${t.units.kg}`;
  }
  return `× ${quantity}`;
}

/** Chosen options in one line: "Kebab، Harissa". */
export const optionsText = (options) => (options ?? []).map((o) => o.choice).join('، ');

export const qtyStep = (unit) => (unit === 'kg' ? 0.25 : 1);
export const maxQty = (unit) => (unit === 'kg' ? 30 : 50);

const timeFmt = new Intl.DateTimeFormat('ar-TN', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Tunis' });
const dateTimeFmt = new Intl.DateTimeFormat('ar-TN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Tunis',
});

export const formatTime = (d) => (d ? timeFmt.format(new Date(d)) : '');
export const formatDateTime = (d) => (d ? dateTimeFmt.format(new Date(d)) : '');

/** Minutes since a date, for "late" badges. */
export const minutesSince = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 60000);

/** Google Maps link: the exact GPS point when the customer shared it, else a search for the address. */
export const mapsUrl = (address, location) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location ? `${location.lat},${location.lng}` : address)}`;
export const telUrl = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
