import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, guest, placeOrder, createUser, auth } from './helpers.js';
import { Order, Settings, Product } from '../src/models/index.js';

useTestDb();
const app = makeApp();

describe('POST /api/orders', () => {
  it('prices everything from the database: a manipulated client price is ignored', async () => {
    const { shop, p1, p2 } = await createShopWithProducts();
    const res = await request(app)
      .post('/api/orders')
      .send({
        shopId: String(shop._id),
        items: [
          { productId: String(p1._id), quantity: 2, price: 1, unitPrice: 1 },
          { productId: String(p2._id), quantity: 1.5, price: 1 },
        ],
        customer: guest,
        total: 1,
        deliveryFee: 0,
      });
    expect(res.status).toBe(201);
    // 2 × 1,500 + 1.5 kg × 2,000 = 6,000 + 3,000 delivery
    expect(res.body.order.total).toBe(9000);
    const order = await Order.findOne({ code: res.body.order.code });
    expect(order.itemsTotal).toBe(6000);
    expect(order.deliveryFee).toBe(3000);
    expect(order.items.map((i) => i.unitPrice)).toEqual([1500, 2000]);
  });

  it('copies names and prices into the order (later price changes do not alter it)', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const o = await placeOrder(app, { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest });
    await Product.updateOne({ _id: p1._id }, { price: 9999, name: 'Changed' });
    const order = await Order.findById(o.id);
    expect(order.items[0]).toMatchObject({ name: 'Lait', unitPrice: 1500 });
  });

  it('the same idempotency key creates only one order', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const body = { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest };
    const key = 'retry-key-123456';
    const [a, b] = await Promise.all([
      request(app).post('/api/orders').set('Idempotency-Key', key).send(body),
      request(app).post('/api/orders').set('Idempotency-Key', key).send(body),
    ]);
    const c = await request(app).post('/api/orders').set('Idempotency-Key', key).send(body);
    expect([a.status, b.status, c.status].sort()).toEqual([200, 200, 201]);
    expect(new Set([a.body.order.code, b.body.order.code, c.body.order.code]).size).toBe(1);
    expect(await Order.countDocuments()).toBe(1);
  });

  it('rejects orders when the shop is closed or a product is unavailable', async () => {
    const { shop, p1, p2 } = await createShopWithProducts({ isOpen: false });
    const body = { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest };
    expect((await request(app).post('/api/orders').send(body)).body.error).toBe('shop_closed');

    await shop.updateOne({ isOpen: true });
    await p2.updateOne({ isAvailable: false });
    const res = await request(app).post('/api/orders').send({ ...body, items: [{ productId: String(p2._id), quantity: 1 }] });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('product_unavailable');
  });

  it('one order contains products from one shop only', async () => {
    const a = await createShopWithProducts();
    const b = await createShopWithProducts({ name: 'Other' });
    const res = await request(app)
      .post('/api/orders')
      .send({ shopId: String(a.shop._id), items: [{ productId: String(b.p1._id), quantity: 1 }], customer: guest });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('unknown_product');
  });

  it('validates quantities and customer data', async () => {
    const { shop, p1, p2 } = await createShopWithProducts();
    const base = { shopId: String(shop._id), customer: guest };
    expect((await request(app).post('/api/orders').send({ ...base, items: [{ productId: String(p1._id), quantity: 1.5 }] })).body.error).toBe(
      'invalid_quantity',
    );
    expect((await request(app).post('/api/orders').send({ ...base, items: [{ productId: String(p2._id), quantity: 0.3 }] })).body.error).toBe(
      'invalid_quantity',
    );
    const badPhone = await request(app)
      .post('/api/orders')
      .send({ ...base, items: [{ productId: String(p1._id), quantity: 1 }], customer: { ...guest, phone: '12' } });
    expect(badPhone.status).toBe(400);
  });

  it('rejects orders while the service is closed', async () => {
    const { shop, p1 } = await createShopWithProducts();
    await Settings.getMain();
    await Settings.updateOne({ key: 'main' }, { isServiceOpen: false });
    const res = await request(app)
      .post('/api/orders')
      .send({ shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest });
    expect(res.body.error).toBe('service_closed');
  });

  it('links the order to a logged-in client, who can list it', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const { user, token } = await createUser();
    const o = await placeOrder(app, { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest }, auth(token));
    expect(String((await Order.findById(o.id)).clientId)).toBe(String(user._id));
    const mine = await request(app).get('/api/orders/mine').set(auth(token));
    expect(mine.body.orders).toHaveLength(1);
  });
});
