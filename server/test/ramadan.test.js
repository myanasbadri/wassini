import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createRamadanCatalogue, guest, createUser, auth, placeOrder } from './helpers.js';
import { Order } from '../src/models/index.js';

useTestDb();
const app = makeApp();

const inTwoHours = () => new Date(Date.now() + 2 * 3600 * 1000).toISOString();

async function ramadanOrder() {
  const { p1 } = await createRamadanCatalogue();
  const o = await placeOrder(app, {
    type: 'ramadan',
    items: [{ productId: String(p1._id), quantity: 2 }],
    customer: { ...guest, note: 'طماطم مش برشا طايبة' },
    requestedFor: inTwoHours(),
  });
  const driver = await createUser({ role: 'livreur' });
  await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'accepted' });
  return { o, driver };
}

describe('Ramadan groceries', () => {
  it('needs a delivery time; shows an estimate; is hidden from the shop list', async () => {
    const { p1 } = await createRamadanCatalogue();
    const res = await request(app)
      .post('/api/orders')
      .send({ type: 'ramadan', items: [{ productId: String(p1._id), quantity: 1 }], customer: guest });
    expect(res.body.error).toBe('invalid_requested_for');
    expect((await request(app).get('/api/shops')).body.shops).toHaveLength(0);
    expect((await request(app).get('/api/ramadan')).body.products).toHaveLength(1);
  });

  it('price flow: estimate -> livreur enters real price -> client approves -> preparing allowed', async () => {
    const { o, driver } = await ramadanOrder();
    let doc = await Order.findById(o.id);
    expect(doc).toMatchObject({ priceStatus: 'estimated', estimatedItemsTotal: 3000, shopId: null });

    // Cannot start before the price is approved.
    expect((await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'preparing' })).body.error).toBe(
      'price_not_approved',
    );

    const priced = await request(app).patch(`/api/orders/${o.id}/price`).set(auth(driver.token)).send({ itemsTotal: 3400 });
    expect(priced.body.order).toMatchObject({ priceStatus: 'awaiting_approval', itemsTotal: 3400, total: 3400 + 5000 });

    const track = await request(app).get(`/api/track/${o.trackingToken}`);
    expect(track.body.order).toMatchObject({ priceStatus: 'awaiting_approval', estimatedItemsTotal: 3000, itemsTotal: 3400 });

    const approved = await request(app).post(`/api/track/${o.trackingToken}/price`).send({ decision: 'approve' });
    expect(approved.body.order.priceStatus).toBe('approved');
    expect((await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status: 'preparing' })).status).toBe(200);
  });

  it('refusing the price cancels the order; only the assigned livreur sets the price', async () => {
    const { o, driver } = await ramadanOrder();
    const other = await createUser({ role: 'livreur' });
    expect((await request(app).patch(`/api/orders/${o.id}/price`).set(auth(other.token)).send({ itemsTotal: 1 })).status).toBe(403);
    await request(app).patch(`/api/orders/${o.id}/price`).set(auth(driver.token)).send({ itemsTotal: 9000 });
    const res = await request(app).post(`/api/track/${o.trackingToken}/price`).send({ decision: 'refuse' });
    expect(res.body.order).toMatchObject({ status: 'cancelled', priceStatus: 'refused' });
    expect((await Order.findById(o.id)).statusHistory.at(-1).reason).toBe('price_refused');
  });
});
