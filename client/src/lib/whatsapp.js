import { t } from '../text.js';
import { formatMillimes, lineTotal } from './money.js';
import { formatQty, mapsUrl, optionsText } from './format.js';

const waUrl = (number, text) => `https://wa.me/${String(number).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

/** Prefilled WhatsApp message containing the whole order (fallback when the API is unreachable). */
export function orderWhatsappUrl(number, { shopName, lines, customer, deliveryFee, request, promoCode }) {
  const itemsTotal = lines.reduce((s, l) => s + lineTotal(l.price, l.quantity), 0);
  const text = [
    t.whatsapp.orderIntro,
    ...(shopName ? [`${t.whatsapp.shop} ${shopName}`] : []),
    ...lines.map((l) => `- ${l.name}${l.options?.length ? ` (${optionsText(l.options)})` : ''} ${formatQty(l.quantity, l.unit)}`),
    ...(request ? [`${t.whatsapp.errand} ${request}`] : []),
    ...(promoCode ? [`${t.whatsapp.promo} ${promoCode}`] : []),
    `${t.whatsapp.total} ${formatMillimes(itemsTotal + (deliveryFee ?? 0))}`,
    `${t.whatsapp.name} ${customer.name}`,
    `${t.whatsapp.phone} ${customer.phone}`,
    `${t.whatsapp.address} ${customer.address}`,
    ...(customer.location ? [`${t.whatsapp.location} ${mapsUrl(customer.address, customer.location)}`] : []),
    ...(customer.note ? [`${t.whatsapp.note} ${customer.note}`] : []),
  ].join('\n');
  return waUrl(number, text);
}

export const trackWhatsappUrl = (number, code) => waUrl(number, `${t.whatsapp.trackIntro} ${code}`);
