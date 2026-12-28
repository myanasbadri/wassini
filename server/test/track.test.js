import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, guest, placeOrder, createUser, auth } from './helpers.js';
import { Order } from '../src/models/index.js';
import { flagLateOrders } from '../src/lib/lateOrders.js';

useTestDb();
const app = makeApp();

const newOrder = async () => {
  const { shop, p1 } = await createShopWithProducts();
  return placeOrder(app, { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest });
};

describe('tracking', () => {
  it('the tracking token is long and random (>= 128 bits)', async () => {
    const o = await newOrder();
    expect(o.trackingToken).toMatch(/^[A-Za-z0-9_-]{43}$/); // 256 bits
    expect(o.code).toMatch(/^[A-Z2-9]{6}$/);
  });

  it('returns only what the page needs: no internal ids, tokens or staff emails', async () => {
    const o = await newOrder();
    const res = await request(app).get(`/api/track/${o.trackingToken}`);
    expect(res.status).toBe(200);
    const json = JSON.stringify(res.body);
    expect(json).not.toMatch(/_id|"id"|shopId|livreurId|clientId|trackingToken|idempotency|@/);
    expect(json).not.toContain(guest.phone.replace(/\s/g, ''));
    expect(res.body.order).toMatchObject({ code: o.code, status: 'pending', total: 4500, canCancel: true });
  });

  it('a wrong token returns 404, and the short code alone is never enough', async () => {
    const o = await newOrder();
    const wrong = o.trackingToken.slice(0, -1) + (o.trackingToken.endsWith('A') ? 'B' : 'A');
    expect((await request(app).get(`/api/track/${wrong}`)).status).toBe(404);
    expect((await request(app).get(`/api/track/${o.code}`)).status).toBe(404);
    expect((await request(app).get('/api/track/x')).status).toBe(404);
  });

  it('the client cancels with the token while pending, not after', async () => {
    const o = await newOrder();
    const res = await request(app).post(`/api/track/${o.trackingToken}/cancel`).send({ reason: 'other' });
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('cancelled');

    const o2 = await newOrder();
    const driver = await createUser({ role: 'livreur' });
    await request(app).patch(`/api/orders/${o2.id}/status`).set(auth(driver.token)).send({ status: 'accepted' });
    expect((await request(app).post(`/api/track/${o2.trackingToken}/cancel`).send({ reason: 'other' })).status).toBe(409);
  });

  it('flags orders pending for 5 minutes, once, and shows it on tracking', async () => {
    const o = await newOrder();
    expect(await flagLateOrders(new Date(Date.now() + 4 * 60 * 1000))).toHaveLength(0);
    expect(await flagLateOrders(new Date(Date.now() + 6 * 60 * 1000))).toHaveLength(1);
    expect(await flagLateOrders(new Date(Date.now() + 7 * 60 * 1000))).toHaveLength(0);
    expect((await Order.findById(o.id)).lateAt).toBeInstanceOf(Date);
    const res = await request(app).get(`/api/track/${o.trackingToken}`);
    expect(res.body.order.isLate).toBe(true);
  });
});
