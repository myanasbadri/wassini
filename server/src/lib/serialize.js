import { isOpenNow } from './hours.js';

// Shapes sent to clients. Never include trackingToken (except to its creator),
// idempotencyKey, googleId or staff emails.

const id = (v) => (v ? String(v._id ?? v) : null);
const person = (u) => (u && u.name !== undefined ? { name: u.name, phone: u.phone } : null);
const shopInfo = (s) => (s && s.name !== undefined ? { id: id(s), name: s.name, phone: s.phone, address: s.address } : null);

const itemOptions = (i) => (i.options ?? []).map((o) => ({ group: o.group, choice: o.choice, extra: o.extra }));
const items = (order) =>
  order.items.map((i) => ({ productId: id(i.productId), name: i.name, unitPrice: i.unitPrice, unit: i.unit, quantity: i.quantity, options: itemOptions(i) }));

/** Order as seen by staff. Shops do not see the customer's phone or address. */
export function orderForStaff(order, role) {
  const showContact = role === 'admin' || role === 'livreur';
  return {
    id: id(order),
    code: order.code,
    type: order.type,
    status: order.status,
    customer: showContact
      ? {
          name: order.customer.name,
          phone: order.customer.phone,
          address: order.customer.address,
          note: order.customer.note,
          location: order.customer.location?.lat != null ? { lat: order.customer.location.lat, lng: order.customer.location.lng } : null,
        }
      : { name: order.customer.name, note: order.customer.note },
    shop: shopInfo(order.shopId),
    livreur: person(order.livreurId),
    livreurId: id(order.livreurId),
    items: items(order),
    itemsTotal: order.itemsTotal,
    estimatedItemsTotal: order.estimatedItemsTotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount ?? 0,
    promoCode: order.promoCode ?? null,
    total: order.total,
    priceStatus: order.priceStatus,
    requestedFor: order.requestedFor,
    request: order.request ?? '',
    isLate: Boolean(order.lateAt) && order.status === 'pending',
    settledAt: order.settledAt ?? null,
    statusHistory: order.statusHistory.map((h) => ({ status: h.status, role: h.role, at: h.at, reason: h.reason })),
    createdAt: order.createdAt,
  };
}

/** Public tracking view: only what the tracking page needs. No internal IDs. */
export function orderForTracking(order, { shop, livreur, settings, etaMinutes = null }) {
  return {
    code: order.code,
    type: order.type,
    status: order.status,
    createdAt: order.createdAt,
    requestedFor: order.requestedFor,
    isLate: Boolean(order.lateAt) && order.status === 'pending',
    statusHistory: order.statusHistory.map((h) => ({ status: h.status, at: h.at, reason: h.reason })),
    items: order.items.map((i) => ({ name: i.name, unitPrice: i.unitPrice, unit: i.unit, quantity: i.quantity, options: itemOptions(i) })),
    itemsTotal: order.itemsTotal,
    estimatedItemsTotal: order.estimatedItemsTotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount ?? 0,
    total: order.total,
    priceStatus: order.priceStatus,
    request: order.request ?? '',
    etaMinutes: ['delivered', 'cancelled'].includes(order.status) ? null : etaMinutes,
    customer: { name: order.customer.name, address: order.customer.address, note: order.customer.note },
    shop: shop ? { name: shop.name, phone: shop.phone } : null,
    livreur: livreur ? { name: livreur.name, phone: livreur.phone } : null,
    servicePhone: settings.servicePhone,
    whatsappNumber: settings.whatsappNumber,
    canCancel: order.status === 'pending',
  };
}

const hours = (s) => (s.hours?.open ? { open: s.hours.open, close: s.hours.close } : null);
/** isOpen = takes orders right now (manual switch AND opening hours). */
export const publicShop = (s) => ({ id: id(s), name: s.name, category: s.category, isOpen: isOpenNow(s), hours: hours(s), address: s.address });
/** The shop's own view: also the manual switch alone. */
export const ownShop = (s) => ({ ...publicShop(s), phone: s.phone, manualOpen: s.isOpen });
export const publicProduct = (p) => ({
  id: id(p),
  name: p.name,
  price: p.price,
  unit: p.unit,
  imageUrl: p.imageUrl,
  isAvailable: p.isAvailable,
  optionGroups: (p.optionGroups ?? []).map((g) => ({
    id: id(g),
    name: g.name,
    required: g.required,
    choices: g.choices.map((c) => ({ id: id(c), name: c.name, extra: c.extra })),
  })),
});
export const publicSettings = (s) => ({
  deliveryFees: { shop: s.deliveryFees.shop, ramadan: s.deliveryFees.ramadan, errand: s.deliveryFees.errand ?? 0 },
  servicePhone: s.servicePhone,
  whatsappNumber: s.whatsappNumber,
  isServiceOpen: s.isServiceOpen,
});
