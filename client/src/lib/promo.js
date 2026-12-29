/** Same rule as the server (lib/promo.js): the discount never exceeds what the client pays. */
export function promoDiscount(promo, { itemsTotal, deliveryFee }) {
  if (!promo) return 0;
  if (itemsTotal < promo.minItemsTotal) return 0;
  const raw = promo.kind === 'free_delivery' ? deliveryFee : promo.amount;
  return Math.max(0, Math.min(raw, itemsTotal + deliveryFee));
}
