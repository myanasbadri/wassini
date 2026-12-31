import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, guest, placeOrder, createUser, auth } from './helpers.js';
import { Order, Product, Promo, Shop, User } from '../src/models/index.js';
import { withinHours } from '../src/lib/hours.js';
import { medianMinutes, deliveryEtaMinutes } from '../src/lib/eta.js';

useTestDb();
// A fresh app per test: order creation is rate limited per app instance.
let app;
beforeEach(() => {
  app = makeApp();
});

const shopOrder = (shop, p, extra = {}) => ({ shopId: String(shop._id), items: [{ productId: String(p._id), quantity: 2 }], customer: guest, ...extra });

async function deliver(id, driverToken) {
  for (const status of ['accepted', 'preparing', 'ready', 'on_the_way', 'delivered']) {
    const res = await request(app).patch(`/api/orders/${id}/status`).set(auth(driverToken)).send({ status });
    if (res.status !== 200) throw new Error(`${status}: ${res.status} ${JSON.stringify(res.body)}`);
  }
}

describe('special request (errand)', () => {
  it('needs a text, has no shop, uses the errand fee and the price approval flow (0 allowed)', async () => {
    expect((await request(app).post('/api/orders').send({ type: 'errand', customer: guest })).status).toBe(400);

    const o = await placeOrder(app, { type: 'errand', request: 'جيبلي دوا من الفرمسية', customer: guest });
    const doc = await Order.findById(o.id);
    expect(doc).toMatchObject({ type: 'errand', shopId: null, itemsTotal: 0, deliveryFee: 4000, total: 4000, priceStatus: 'estimated' });
    expect((await request(app).get(`/api/track/${o.trackingToken}`)).body.order.request).toBe('جيبلي دوا من الفرمسية');

    const driver = await createUser({ role: 'livreur' });
    await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'accepted' });
    const blocked = await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'preparing' });
    expect(blocked.body.error).toBe('price_not_approved');

    const priced = await request(app).patch(`/api/orders/${o.id}/price`).set(auth(driver.token)).send({ itemsTotal: 0 });
    expect(priced.body.order).toMatchObject({ priceStatus: 'awaiting_approval', total: 4000, request: 'جيبلي دوا من الفرمسية' });
    await request(app).post(`/api/track/${o.trackingToken}/price`).send({ decision: 'approve' });
    expect((await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'preparing' })).status).toBe(200);
  });
});

describe('opening hours', () => {
  it('works out open/closed in Tunisian time, also past midnight', () => {
    const at = (hhmmUtc) => new Date(`2026-01-10T${hhmmUtc}:00Z`); // Tunis = UTC+1
    expect(withinHours({ open: '08:00', close: '20:00' }, at('07:30'))).toBe(true); // 08:30 local
    expect(withinHours({ open: '08:00', close: '20:00' }, at('19:00'))).toBe(false); // 20:00 local
    expect(withinHours({ open: '18:00', close: '02:00' }, at('23:30'))).toBe(true); // 00:30 local
    expect(withinHours({ open: '18:00', close: '02:00' }, at('09:00'))).toBe(false);
    expect(withinHours(null, at('03:00'))).toBe(true);
  });

  it('a shop outside its hours shows closed and refuses orders; the shop sets its own hours', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const { token } = await createUser({ role: 'shop', shopId: shop._id });
    // Hours that exclude "now": a one-minute window 12 hours away.
    const local = new Date(Date.now() + 3600 * 1000 + 12 * 3600 * 1000);
    const hh = String(local.getUTCHours()).padStart(2, '0');
    const hours = { open: `${hh}:00`, close: `${hh}:01` };

    const set = await request(app).patch('/api/shop/me').set(auth(token)).send({ hours });
    expect(set.body.shop).toMatchObject({ hours, isOpen: false, manualOpen: true });
    expect((await request(app).get('/api/shops')).body.shops[0].isOpen).toBe(false);
    expect((await request(app).post('/api/orders').send(shopOrder(shop, p1))).body.error).toBe('shop_closed');

    expect((await request(app).patch('/api/shop/me').set(auth(token)).send({ hours: { open: '25:00', close: '10:00' } })).status).toBe(400);
    await request(app).patch('/api/shop/me').set(auth(token)).send({ hours: null });
    expect((await request(app).post('/api/orders').send(shopOrder(shop, p1))).status).toBe(201);
  });
});

describe('promo codes', () => {
  it('free delivery: previewed, applied by the server, counted, and limited by maxUses', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const admin = await createUser({ role: 'admin' });
    const created = await request(app)
      .post('/api/admin/promos')
      .set(auth(admin.token))
      .send({ code: 'bienvenue', kind: 'free_delivery', maxUses: 1, expiresAt: null });
    expect(created.status).toBe(201);
    expect(created.body.promo.expiresAt).toBeNull();
    expect(created.body.promo.code).toBe('BIENVENUE');

    expect((await request(app).post('/api/promos/check').send({ code: 'BIENVENUE' })).body.promo.kind).toBe('free_delivery');
    expect((await request(app).post('/api/promos/check').send({ code: 'NOPE1' })).body.error).toBe('promo_invalid');

    const o = await placeOrder(app, shopOrder(shop, p1, { promoCode: 'bienvenue' }));
    const doc = await Order.findById(o.id);
    expect(doc).toMatchObject({ itemsTotal: 3000, deliveryFee: 3000, discount: 3000, total: 3000, promoCode: 'BIENVENUE' });
    expect((await Promo.findOne({ code: 'BIENVENUE' })).uses).toBe(1);

    const again = await request(app).post('/api/orders').send(shopOrder(shop, p1, { promoCode: 'BIENVENUE' }));
    expect(again.body.error).toBe('promo_invalid');
  });

  it('amount, minimum total, first order only, inactive', async () => {
    const { shop, p1 } = await createShopWithProducts();
    await Promo.create([
      { code: 'MOINS2', kind: 'amount', amount: 2000, minItemsTotal: 5000 },
      { code: 'FIRST', kind: 'amount', amount: 1000, firstOrderOnly: true },
      { code: 'OFF', kind: 'free_delivery', isActive: false },
    ]);
    expect((await request(app).post('/api/orders').send(shopOrder(shop, p1, { promoCode: 'MOINS2' }))).body.error).toBe('promo_min_total');
    const big = await placeOrder(app, { ...shopOrder(shop, p1, { promoCode: 'MOINS2' }), items: [{ productId: String(p1._id), quantity: 4 }] });
    expect(big.total).toBe(6000 + 3000 - 2000);

    // The same phone (written differently) already ordered.
    const first = await request(app).post('/api/orders').send(shopOrder(shop, p1, { promoCode: 'FIRST', customer: { ...guest, phone: '+216 22123456' } }));
    expect(first.body.error).toBe('promo_first_order');
    const other = await placeOrder(app, shopOrder(shop, p1, { promoCode: 'FIRST', customer: { ...guest, phone: '98 765 432' } }));
    expect(other.total).toBe(3000 + 3000 - 1000);

    expect((await request(app).post('/api/orders').send(shopOrder(shop, p1, { promoCode: 'OFF' }))).body.error).toBe('promo_invalid');
  });

  it('only admins manage promos', async () => {
    const shopUser = await createUser({ role: 'shop' });
    expect((await request(app).post('/api/admin/promos').set(auth(shopUser.token)).send({ code: 'HACK1', kind: 'free_delivery' })).status).toBe(403);
  });
});

describe('blocked phone numbers', () => {
  it('orders from a blocked number are refused, in any format; unblocking works', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const admin = await createUser({ role: 'admin' });
    const b = await request(app).post('/api/admin/blocked-phones').set(auth(admin.token)).send({ phone: '+216 22 123 456', note: 'ما جاوبش' });
    expect(b.body.phone.phone).toBe('22123456');

    const res = await request(app).post('/api/orders').send(shopOrder(shop, p1));
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('phone_blocked');

    await request(app).delete(`/api/admin/blocked-phones/${b.body.phone.id}`).set(auth(admin.token));
    expect((await request(app).post('/api/orders').send(shopOrder(shop, p1))).status).toBe(201);
  });
});

describe('reorder', () => {
  it('returns current products and prices, skipping unavailable ones; only after the order ended', async () => {
    const { shop, p1, p2 } = await createShopWithProducts();
    const o = await placeOrder(app, { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 2 }, { productId: String(p2._id), quantity: 1 }], customer: guest });
    expect((await request(app).get(`/api/track/${o.trackingToken}/reorder`)).status).toBe(409);

    const driver = await createUser({ role: 'livreur' });
    await deliver(o.id, driver.token);
    await Product.updateOne({ _id: p1._id }, { price: 1700 });
    await Product.updateOne({ _id: p2._id }, { isAvailable: false });

    const res = await request(app).get(`/api/track/${o.trackingToken}/reorder`);
    expect(res.body).toMatchObject({ shop: { id: String(shop._id), isOpen: true }, missing: 1 });
    expect(res.body.lines).toEqual([{ product: expect.objectContaining({ id: String(p1._id), price: 1700 }), quantity: 2, options: [] }]);
  });
});

describe('drivers: online switch, earnings, cash to hand in', () => {
  it('a driver goes offline; other roles cannot use the switch', async () => {
    const driver = await createUser({ role: 'livreur' });
    const res = await request(app).patch('/api/livreur/me').set(auth(driver.token)).send({ isOnline: false });
    expect(res.body.user.isOnline).toBe(false);
    expect((await User.findById(driver.user._id)).isOnline).toBe(false);
    const client = await createUser();
    expect((await request(app).patch('/api/livreur/me').set(auth(client.token)).send({ isOnline: false })).status).toBe(403);
  });

  it('earnings and unsettled cash; the admin marks the cash received', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const driver = await createUser({ role: 'livreur', name: 'Ali' });
    const admin = await createUser({ role: 'admin' });
    for (let i = 0; i < 2; i += 1) {
      const o = await placeOrder(app, shopOrder(shop, p1));
      await deliver(o.id, driver.token);
    }
    const mine = await request(app).get('/api/livreur/orders/mine').set(auth(driver.token));
    expect(mine.body).toMatchObject({
      today: { delivered: 2, cash: 12000, fees: 6000 },
      week: { delivered: 2, cash: 12000, fees: 6000 },
      unsettledCash: 12000,
      isOnline: true,
    });

    const cash = await request(app).get('/api/admin/cash').set(auth(admin.token));
    expect(cash.body.drivers).toEqual([expect.objectContaining({ id: String(driver.user._id), name: 'Ali', orders: 2, cash: 12000 })]);

    const settled = await request(app).post(`/api/admin/livreurs/${driver.user._id}/settle`).set(auth(admin.token));
    expect(settled.body.settled).toEqual({ orders: 2, cash: 12000 });
    expect((await request(app).get('/api/admin/cash').set(auth(admin.token))).body.drivers).toEqual([]);
    expect((await request(app).post(`/api/admin/livreurs/${driver.user._id}/settle`).set(auth(admin.token))).status).toBe(409);
    expect((await request(app).post(`/api/admin/livreurs/${driver.user._id}/settle`).set(auth(driver.token))).status).toBe(403);
  });
});

describe('order history, daily summary, delivery estimate', () => {
  it("a logged-in client sees their account's orders with the shop name", async () => {
    const { shop, p1 } = await createShopWithProducts({ name: 'Hanout' });
    const client = await createUser();
    await placeOrder(app, shopOrder(shop, p1), auth(client.token));
    await placeOrder(app, shopOrder(shop, p1)); // guest: not theirs
    const res = await request(app).get('/api/orders/mine').set(auth(client.token));
    expect(res.body.orders).toHaveLength(1);
    expect(res.body.orders[0]).toMatchObject({ type: 'shop', shopName: 'Hanout', status: 'pending' });
  });

  it('summarises the day and estimates the delivery time', async () => {
    const { shop, p1 } = await createShopWithProducts({ name: 'Top' });
    const driver = await createUser({ role: 'livreur' });
    const admin = await createUser({ role: 'admin' });
    for (let i = 0; i < 3; i += 1) {
      const o = await placeOrder(app, shopOrder(shop, p1));
      await deliver(o.id, driver.token);
    }
    const c = await placeOrder(app, shopOrder(shop, p1));
    await request(app).patch(`/api/orders/${c.id}/status`).set(auth(admin.token)).send({ status: 'cancelled', reason: 'shop_closed' });

    const res = await request(app).get('/api/admin/stats/summary').set(auth(admin.token));
    expect(res.body.summary).toMatchObject({
      orders: 4,
      delivered: 3,
      cancelled: 1,
      cancelReasons: { shop_closed: 1 },
      revenue: 18000,
      deliveryFees: 9000,
      topShops: [{ name: 'Top', orders: 3, total: 18000 }],
    });

    expect(medianMinutes([1, 2].map((m) => m * 60000))).toBeNull();
    expect(medianMinutes([12, 30, 21].map((m) => m * 60000))).toBe(25);
    expect(await deliveryEtaMinutes({ fresh: true })).toBe(5); // delivered within seconds: minimum 5
  });
});

describe('shops see hours; admin sets them', () => {
  it('admin saves hours on a shop', async () => {
    const shop = await Shop.create({ name: 'S', category: 'x', isOpen: true });
    const admin = await createUser({ role: 'admin' });
    const res = await request(app).patch(`/api/admin/shops/${shop._id}`).set(auth(admin.token)).send({ hours: { open: '07:00', close: '13:00' } });
    expect(res.body.shop.hours).toEqual({ open: '07:00', close: '13:00' });
  });
});

describe('shop cover photo', () => {
  it('is the photo of the first available product with a photo, or empty', async () => {
    const { shop, p1, p2 } = await createShopWithProducts();
    const empty = await Shop.create({ name: 'Empty', category: 'boucher', isOpen: true });
    await Product.updateOne({ _id: p1._id }, { imageUrl: 'https://res.cloudinary.com/x/lait.jpg', isAvailable: false });
    await Product.updateOne({ _id: p2._id }, { imageUrl: 'https://res.cloudinary.com/x/tomates.jpg' });

    const { shops } = (await request(app).get('/api/shops')).body;
    expect(shops.find((s) => s.id === String(shop._id)).coverUrl).toBe('https://res.cloudinary.com/x/tomates.jpg');
    expect(shops.find((s) => s.id === String(empty._id)).coverUrl).toBe('');
  });
});
