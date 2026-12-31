import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, guest, placeOrder, createUser, auth } from './helpers.js';
import { Order, Product } from '../src/models/index.js';

useTestDb();
let app;
beforeEach(() => {
  app = makeApp();
});

// Makloub: Type is required (Thon +0, Kebab +1.5 DT), Sauce is optional (Harissa +0, Mayo +0.3 DT).
async function makloub() {
  const { shop } = await createShopWithProducts();
  const owner = await createUser({ role: 'shop', shopId: shop._id });
  const res = await request(app)
    .post('/api/shop/products')
    .set(auth(owner.token))
    .send({
      name: 'Makloub',
      price: 8000,
      imageUrl: 'https://example.com/m.jpg',
      optionGroups: [
        { name: 'Type', required: true, choices: [{ name: 'Thon', extra: 0 }, { name: 'Kebab', extra: 1500 }] },
        { name: 'Sauce', choices: [{ name: 'Harissa', extra: 0 }, { name: 'Mayo', extra: 300 }] },
      ],
    });
  expect(res.status).toBe(201);
  const p = res.body.product;
  const [type, sauce] = p.optionGroups;
  const pick = (group, name) => ({ groupId: group.id, choiceId: group.choices.find((c) => c.name === name).id });
  return { shop, owner, p, type, sauce, pick };
}

const order = (shop, p, options, quantity = 1, extra = {}) => ({
  shopId: String(shop._id),
  items: [{ productId: p.id, quantity, options }],
  customer: guest,
  ...extra,
});

describe('product options', () => {
  it('the catalogue shows the groups with ids; a group needs 2 choices', async () => {
    const { shop, owner, p } = await makloub();
    expect(p.optionGroups).toEqual([
      { id: expect.any(String), name: 'Type', required: true, choices: [expect.objectContaining({ name: 'Thon', extra: 0 }), expect.objectContaining({ name: 'Kebab', extra: 1500 })] },
      expect.objectContaining({ name: 'Sauce', required: false }),
    ]);
    const pub = await request(app).get(`/api/shops/${shop._id}`);
    expect(pub.body.products.find((x) => x.id === p.id).optionGroups).toHaveLength(2);

    const bad = await request(app)
      .patch(`/api/shop/products/${p.id}`)
      .set(auth(owner.token))
      .send({ optionGroups: [{ name: 'Type', choices: [{ name: 'Thon', extra: 0 }] }] });
    expect(bad.status).toBe(400);
  });

  it('editing a group keeps the ids of the choices sent back', async () => {
    const { owner, p, type } = await makloub();
    const kebab = type.choices[1];
    const res = await request(app)
      .patch(`/api/shop/products/${p.id}`)
      .set(auth(owner.token))
      .send({
        optionGroups: [{ id: type.id, name: 'Type', required: true, choices: [{ id: kebab.id, name: 'Kebab', extra: 2000 }, { name: 'Escalope', extra: 500 }] }],
      });
    expect(res.status).toBe(200);
    const [g] = res.body.product.optionGroups;
    expect(g.id).toBe(type.id);
    expect(g.choices[0]).toEqual({ id: kebab.id, name: 'Kebab', extra: 2000 });
  });

  it('the server prices the extras and copies the options into the order', async () => {
    const { shop, p, type, sauce, pick } = await makloub();
    const o = await placeOrder(app, order(shop, p, [pick(type, 'Kebab'), pick(sauce, 'Mayo')], 2));
    const doc = await Order.findById(o.id);
    expect(doc.items[0]).toMatchObject({ name: 'Makloub', unitPrice: 9800, quantity: 2 });
    expect(doc.items[0].options.map((x) => ({ group: x.group, choice: x.choice, extra: x.extra }))).toEqual([
      { group: 'Type', choice: 'Kebab', extra: 1500 },
      { group: 'Sauce', choice: 'Mayo', extra: 300 },
    ]);
    expect(doc.itemsTotal).toBe(19600);
    const track = await request(app).get(`/api/track/${o.trackingToken}`);
    expect(track.body.order.items[0].options).toEqual([
      { group: 'Type', choice: 'Kebab', extra: 1500 },
      { group: 'Sauce', choice: 'Mayo', extra: 300 },
    ]);
  });

  it('same product with different options stays two lines; the same options merge', async () => {
    const { shop, p, type, pick } = await makloub();
    const body = {
      shopId: String(shop._id),
      items: [
        { productId: p.id, quantity: 1, options: [pick(type, 'Thon')] },
        { productId: p.id, quantity: 1, options: [pick(type, 'Kebab')] },
        { productId: p.id, quantity: 2, options: [pick(type, 'Thon')] },
      ],
      customer: guest,
    };
    const o = await placeOrder(app, body);
    const doc = await Order.findById(o.id);
    expect(doc.items.map((i) => [i.options[0].choice, i.quantity, i.unitPrice])).toEqual([
      ['Thon', 3, 8000],
      ['Kebab', 1, 9500],
    ]);
    expect(doc.itemsTotal).toBe(33500);
  });

  it('refuses a missing required choice, two choices in one group, and unknown choices', async () => {
    const { shop, p, type, sauce, pick } = await makloub();
    const post = (options) => request(app).post('/api/orders').send(order(shop, p, options));
    expect((await post([])).body.error).toBe('invalid_options');
    expect((await post([pick(sauce, 'Mayo')])).body.error).toBe('invalid_options');
    expect((await post([pick(type, 'Thon'), pick(type, 'Kebab')])).body.error).toBe('invalid_options');
    expect((await post([{ groupId: type.id, choiceId: sauce.choices[0].id }])).body.error).toBe('invalid_options');
    expect((await post([pick(type, 'Thon')])).status).toBe(201);
  });

  it('refuses a price sent by the client for an option', async () => {
    const { shop, p, type } = await makloub();
    const kebab = type.choices.find((c) => c.name === 'Kebab');
    const res = await request(app)
      .post('/api/orders')
      .send(order(shop, p, [{ groupId: type.id, choiceId: kebab.id, extra: 0 }]));
    expect(res.status).toBe(400);
  });

  it('reorder finds the options again by name, or counts the line missing', async () => {
    const { shop, owner, p, type, pick } = await makloub();
    const o = await placeOrder(app, order(shop, p, [pick(type, 'Kebab')]));
    const driver = await createUser({ role: 'livreur' });
    for (const status of ['accepted', 'preparing', 'ready', 'on_the_way', 'delivered']) {
      await request(app).patch(`/api/orders/${o.id}/status`).set(auth(driver.token)).send({ status });
    }
    const again = await request(app).get(`/api/track/${o.trackingToken}/reorder`);
    expect(again.body.missing).toBe(0);
    expect(again.body.lines[0].options).toEqual([{ groupId: type.id, choiceId: pick(type, 'Kebab').choiceId, group: 'Type', choice: 'Kebab', extra: 1500 }]);

    // Kebab is gone: the line cannot be rebuilt.
    await request(app)
      .patch(`/api/shop/products/${p.id}`)
      .set(auth(owner.token))
      .send({ optionGroups: [{ id: type.id, name: 'Type', required: true, choices: type.choices.filter((c) => c.name !== 'Kebab').concat({ name: 'Escalope', extra: 500 }) }] });
    expect((await Product.findById(p.id)).optionGroups[0].choices.map((c) => c.name)).toEqual(['Thon', 'Escalope']);
    const gone = await request(app).get(`/api/track/${o.trackingToken}/reorder`);
    expect(gone.body).toMatchObject({ missing: 1, lines: [] });
  });
});
