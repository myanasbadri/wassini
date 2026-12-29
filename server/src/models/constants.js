export const ROLES = ['client', 'livreur', 'shop', 'admin'];
export const ORDER_STATUSES = ['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered', 'cancelled'];
export const ORDER_TYPES = ['shop', 'ramadan', 'errand'];
// Types whose real price is entered by the driver and approved by the client.
export const PRICED_LATER = ['ramadan', 'errand'];
export const UNITS = ['piece', 'kg'];
export const CANCEL_REASONS = ['shop_closed', 'product_unavailable', 'client_not_answering', 'other'];
// Set by the system only, when a client refuses a Ramadan price.
export const SYSTEM_CANCEL_REASONS = ['price_refused'];
export const PROMO_KINDS = ['free_delivery', 'amount'];
export const PRICE_STATUSES = ['estimated', 'awaiting_approval', 'approved', 'refused'];
// The shop with this category holds the Ramadan grocery catalogue (estimated prices).
export const RAMADAN_CATEGORY = 'ramadan';

/** Money is always an integer number of millimes (1 DT = 1000). */
export const millimes = (extra = {}) => ({
  type: Number,
  min: 0,
  validate: { validator: (v) => v == null || Number.isInteger(v), message: 'must be an integer number of millimes' },
  ...extra,
});
