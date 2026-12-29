// Free-text shop categories → the category tiles on the home page (by keyword).
export const CATEGORIES = ['greengrocer', 'grocer', 'bakery', 'butcher', 'restaurant'];

const KEYWORDS = {
  greengrocer: ['خضار', 'خضّار', 'خضر', 'غلة', 'غلال', 'légume', 'legume', 'fruit'],
  grocer: ['عطار', 'عطّار', 'مواد غذائية', 'épicerie', 'epicerie', 'superette', 'grocery'],
  bakery: ['مخبز', 'خبز', 'مرطّبات', 'مرطبات', 'boulanger', 'pâtisserie', 'patisserie', 'bakery'],
  butcher: ['جزار', 'جزّار', 'لحم', 'boucher', 'butcher'],
  restaurant: ['مطعم', 'مطاعم', 'أكلة', 'ماكلة', 'restaurant', 'fast food', 'fastfood', 'pizza', 'snack'],
};

/** The tile a category belongs to, or null. */
export function categoryOf(category = '') {
  const c = category.toLowerCase();
  return CATEGORIES.find((k) => KEYWORDS[k].some((w) => c.includes(w))) ?? null;
}

/** Shops whose name contains the query, and that match the tile (if any). */
export function filterShops(shops, { query = '', tile = null } = {}) {
  const q = query.trim().toLowerCase();
  return shops.filter((s) => (!q || s.name.toLowerCase().includes(q)) && (!tile || categoryOf(s.category) === tile));
}
