// Small localStorage helpers. Everything is optional: the app works if storage is blocked.
const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
};

export const storage = { read, write };

// Recent orders (tracking links) on this device (the history page shows them).
export const getRecentOrders = () => read('wassini_recent', []);
export function addRecentOrder(order) {
  const list = getRecentOrders().filter((o) => o.trackingToken !== order.trackingToken);
  write('wassini_recent', [{ ...order, at: Date.now() }, ...list].slice(0, 20));
}

// Last customer details, to prefill checkout.
export const getCustomer = () => read('wassini_customer', { name: '', phone: '', address: '', note: '' });
export const saveCustomer = (c) => write('wassini_customer', { name: c.name, phone: c.phone, address: c.address, note: '' });

// Public settings cached for the WhatsApp fallback when the API is down.
export const getCachedSettings = () => read('wassini_settings', null);
export const cacheSettings = (s) => write('wassini_settings', s);
