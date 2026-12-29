// Shapes sent to clients. Never include trackingToken (except to its creator),
// idempotencyKey, googleId or staff emails.

const id = (v) => (v ? String(v._id ?? v) : null);
const person = (u) => (u && u.name !== undefined ? { name: u.name, phone: u.phone } : null);
const shopInfo = (s) => (s && s.name !== undefined ? { id: id(s), name: s.name, phone: s.phone, address: s.address } : null);

const items = (order) =>
  order.items.map((i) => ({ productId: id(i.productId), name: i.name, unitPrice: i.unitPrice, unit: i.unit, quantity: i.quantity }));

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
    total: order.total,
    priceStatus: order.priceStatus,
    requestedFor: order.requestedFor,
    isLate: Boolean(order.lateAt) && order.status === 'pending',
    statusHistory: order.statusHistory.map((h) => ({ status: h.status, role: h.role, at: h.at, reason: h.reason })),
    createdAt: order.createdAt,
  };
}

/** Public tracking view: only what the tracking page needs. No internal IDs. */
export function orderForTracking(order, { shop, livreur, settings }) {
  return {
    code: order.code,
    type: order.type,
    status: order.status,
    createdAt: order.createdAt,
    requestedFor: order.requestedFor,
    isLate: Boolean(order.lateAt) && order.status === 'pending',
    statusHistory: order.statusHistory.map((h) => ({ status: h.status, at: h.at, reason: h.reason })),
    items: order.items.map((i) => ({ name: i.name, unitPrice: i.unitPrice, unit: i.unit, quantity: i.quantity })),
    itemsTotal: order.itemsTotal,
    estimatedItemsTotal: order.estimatedItemsTotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    priceStatus: order.priceStatus,
    customer: { name: order.customer.name, address: order.customer.address, note: order.customer.note },
    shop: shop ? { name: shop.name, phone: shop.phone } : null,
    livreur: livreur ? { name: livreur.name, phone: livreur.phone } : null,
    servicePhone: settings.servicePhone,
    whatsappNumber: settings.whatsappNumber,
    canCancel: order.status === 'pending',
  };
}

export const publicShop = (s) => ({ id: id(s), name: s.name, category: s.category, isOpen: s.isOpen, address: s.address });
export const publicProduct = (p) => ({
  id: id(p),
  name: p.name,
  price: p.price,
  unit: p.unit,
  imageUrl: p.imageUrl,
  isAvailable: p.isAvailable,
});
export const publicSettings = (s) => ({
  deliveryFees: { shop: s.deliveryFees.shop, ramadan: s.deliveryFees.ramadan },
  servicePhone: s.servicePhone,
  whatsappNumber: s.whatsappNumber,
  isServiceOpen: s.isServiceOpen,
});
