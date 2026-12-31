import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storage } from './lib/storage.js';
import { lineTotal } from './lib/money.js';
import { maxQty } from './lib/format.js';

// Cart of ONE shop (or the Ramadan catalogue, or an errand: free text, no lines). Prices here are only for display:
// the server prices every order from the database.
const empty = { type: 'shop', shopId: null, shopName: '', lines: [], request: '', checkoutKey: null };
const CartContext = createContext(null);

/** One cart line per product AND chosen options. Lines from before options existed have no key: their productId is it. */
export const lineKey = (productId, options = []) =>
  options.length ? `${productId}|${options.map((o) => `${o.groupId}:${o.choiceId}`).sort().join(',')}` : productId;
const keyOf = (l) => l.key ?? l.productId;

/** A cart line from a catalogue product and its chosen options ({ groupId, choiceId, group, choice, extra }). */
const makeLine = (p, quantity, options = []) => ({
  key: lineKey(p.id, options),
  productId: p.id,
  name: p.name,
  price: p.price + options.reduce((s, o) => s + o.extra, 0),
  unit: p.unit,
  imageUrl: p.imageUrl,
  options,
  quantity,
});

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function CartProvider({ children }) {
  const [cart, setCart] = useState(() => storage.read('wassini_cart', empty));
  useEffect(() => storage.write('wassini_cart', cart), [cart]);

  /**
   * Set the quantity of a line (0 removes it). `product` is a catalogue product without options ({ id })
   * or a cart line ({ productId }) from the cart page. A change resets the idempotency key.
   */
  const setQuantity = useCallback((target, product, quantity) => {
    setCart((c) => {
      const base = c.type === target.type && c.shopId === target.shopId ? c : { ...empty, ...target };
      const isLine = product.productId !== undefined;
      const key = isLine ? keyOf(product) : product.id;
      const lines = base.lines.filter((l) => keyOf(l) !== key);
      if (quantity > 0) {
        const line = isLine ? { ...product, quantity } : makeLine(product, quantity);
        const idx = base.lines.findIndex((l) => keyOf(l) === key);
        if (idx === -1) lines.push(line);
        else lines.splice(idx, 0, line);
      }
      return { ...base, lines, checkoutKey: null };
    });
  }, []);

  /** Add a product with chosen options: the same options again add to that line's quantity. */
  const addWithOptions = useCallback((target, product, quantity, options) => {
    setCart((c) => {
      const base = c.type === target.type && c.shopId === target.shopId ? c : { ...empty, ...target };
      const key = lineKey(product.id, options);
      const existing = base.lines.find((l) => keyOf(l) === key);
      const total = Math.min(maxQty(product.unit), (existing?.quantity ?? 0) + quantity);
      const lines = existing
        ? base.lines.map((l) => (keyOf(l) === key ? { ...l, quantity: total } : l))
        : [...base.lines, makeLine(product, total, options)];
      return { ...base, lines, checkoutKey: null };
    });
  }, []);

  const clear = useCallback(() => setCart(empty), []);

  /** Replace the whole cart (reorder). lines: [{ product, quantity }]. */
  const replaceWith = useCallback((target, lines) => {
    setCart({
      ...empty,
      ...target,
      lines: lines.map(({ product, quantity, options }) => makeLine(product, quantity, options ?? [])),
    });
  }, []);

  /** Start a special request (errand). */
  const startErrand = useCallback((shopName) => setCart({ ...empty, type: 'errand', shopName }), []);
  const setRequest = useCallback((request) => setCart((c) => ({ ...c, request, checkoutKey: null })), []);

  /** Same key for every retry of the same cart: a double tap never creates two orders. */
  const getCheckoutKey = useCallback(() => {
    if (cart.checkoutKey) return cart.checkoutKey;
    const key = newKey();
    setCart((c) => ({ ...c, checkoutKey: key }));
    return key;
  }, [cart.checkoutKey]);

  const value = useMemo(() => {
    const itemsTotal = cart.lines.reduce((s, l) => s + lineTotal(l.price, l.quantity), 0);
    const count = cart.lines.length;
    // All lines of a product together (one per choice of options).
    const quantityOf = (productId) => cart.lines.filter((l) => l.productId === productId).reduce((s, l) => s + l.quantity, 0);
    const isEmpty = cart.type === 'errand' ? false : count === 0;
    return { cart, itemsTotal, count, isEmpty, quantityOf, setQuantity, addWithOptions, clear, replaceWith, startErrand, setRequest, getCheckoutKey };
  }, [cart, setQuantity, addWithOptions, clear, replaceWith, startErrand, setRequest, getCheckoutKey]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
