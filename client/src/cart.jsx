import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storage } from './lib/storage.js';
import { lineTotal } from './lib/money.js';

// Cart of ONE shop (or the Ramadan catalogue). Prices here are only for display:
// the server prices every order from the database.
const empty = { type: 'shop', shopId: null, shopName: '', lines: [], checkoutKey: null };
const CartContext = createContext(null);

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function CartProvider({ children }) {
  const [cart, setCart] = useState(() => storage.read('wassini_cart', empty));
  useEffect(() => storage.write('wassini_cart', cart), [cart]);

  /** Set the quantity of a product (0 removes it). A change resets the idempotency key. */
  const setQuantity = useCallback((target, product, quantity) => {
    setCart((c) => {
      const base = c.type === target.type && c.shopId === target.shopId ? c : { ...empty, ...target };
      // `product` is a catalogue product ({ id }) or a cart line ({ productId }) from the cart page.
      const id = product.id ?? product.productId;
      const lines = base.lines.filter((l) => l.productId !== id);
      if (quantity > 0) {
        const line = { productId: id, name: product.name, price: product.price, unit: product.unit, imageUrl: product.imageUrl, quantity };
        const idx = base.lines.findIndex((l) => l.productId === id);
        if (idx === -1) lines.push(line);
        else lines.splice(idx, 0, line);
      }
      return { ...base, lines, checkoutKey: null };
    });
  }, []);

  const clear = useCallback(() => setCart(empty), []);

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
    const quantityOf = (productId) => cart.lines.find((l) => l.productId === productId)?.quantity ?? 0;
    return { cart, itemsTotal, count, quantityOf, setQuantity, clear, getCheckoutKey };
  }, [cart, setQuantity, clear, getCheckoutKey]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
