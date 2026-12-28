import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, guest, placeOrder, createUser, auth } from './helpers.js';
import { Order } from '../src/models/index.js';
import { checkTransition, NEXT_STATUS } from '../src/lib/transitions.js';

useTestDb();
const app = makeApp();

let ctx;
beforeEach(async () => {
  const { shop, p1 } = await createShopWithProducts();
  const other = await createShopWithProducts({ name: 'Other shop' });
  const livreur = await createUser({ role: 'livreur', name: 'Driver', phone: '55000000' });
  const livreur2 = await createUser({ role: 'livreur', name: 'Driver 2' });
  const shopUser = await createUser({ role: 'shop', shopId: shop._id });
  const otherShopUser = await createUser({ role: 'shop', shopId: other.shop._id });
  const admin = await createUser({ role: 'admin' });
  const client = await createUser({ role: 'client' });
  const order = await placeOrder(app, { shopId: String(shop._id), items: [{ productId: String(p1._id), quantity: 1 }], customer: guest });
  ctx = { shop, livreur, livreur2, shopUser, otherShopUser, admin, client, order, other };
});

const setStatus = (orderId, token, body) => request(app).patch(`/api/orders/${orderId}/status`).set(auth(token)).send(body);

describe('order lifecycle', () => {
  it('each valid transition works and is recorded in statusHistory', async () => {
    const { order, livreur, shopUser } = ctx;
    expect((await setStatus(order.id, livreur.token, { status: 'accepted' })).status).toBe(200);
    expect((await setStatus(order.id, shopUser.token, { status: 'preparing' })).status).toBe(200);
    expect((await setStatus(order.id, shopUser.token, { status: 'ready' })).status).toBe(200);
    expect((await setStatus(order.id, livreur.token, { status: 'on_the_way' })).status).toBe(200);
    const res = await setStatus(order.id, livreur.token, { status: 'delivered' });
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('delivered');

    const doc = await Order.findById(order.id);
    expect(doc.statusHistory.map((h) => h.status)).toEqual(['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered']);
    expect(doc.statusHistory.map((h) => h.role)).toEqual(['guest', 'livreur', 'shop', 'shop', 'livreur', 'livreur']);
    expect(String(doc.statusHistory[1].by)).toBe(String(livreur.user._id));
  });

  it('the assigned livreur can make the shop transitions too (phone-only shops)', async () => {
    const { order, livreur } = ctx;
    for (const status of ['accepted', 'preparing', 'ready', 'on_the_way', 'delivered']) {
      expect((await setStatus(order.id, livreur.token, { status })).status).toBe(200);
    }
  });

  it('rejects invalid transitions with 409', async () => {
    const { order, livreur, admin } = ctx;
    expect((await setStatus(order.id, livreur.token, { status: 'ready' })).status).toBe(409); // skip
    expect((await setStatus(order.id, admin.token, { status: 'delivered' })).status).toBe(409);
    await setStatus(order.id, livreur.token, { status: 'accepted' });
    expect((await setStatus(order.id, livreur.token, { status: 'pending' })).status).toBe(409); // backwards
    expect((await setStatus(order.id, livreur.token, { status: 'accepted' })).status).toBe(409); // again
  });

  it('rejects wrong roles', async () => {
    const { order, shopUser, client, livreur } = ctx;
    expect((await setStatus(order.id, shopUser.token, { status: 'accepted' })).status).toBe(403);
    expect((await setStatus(order.id, client.token, { status: 'accepted' })).status).toBe(403);
    expect((await request(app).patch(`/api/orders/${order.id}/status`).send({ status: 'accepted' })).status).toBe(401);
    await setStatus(order.id, livreur.token, { status: 'accepted' });
    await setStatus(order.id, livreur.token, { status: 'preparing' });
    await setStatus(order.id, livreur.token, { status: 'ready' });
    expect((await setStatus(order.id, shopUser.token, { status: 'on_the_way' })).status).toBe(403);
  });

  it('two simultaneous accepts: exactly one succeeds', async () => {
    const { order, livreur, livreur2 } = ctx;
    const results = await Promise.all([
      setStatus(order.id, livreur.token, { status: 'accepted' }),
      setStatus(order.id, livreur2.token, { status: 'accepted' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const doc = await Order.findById(order.id);
    expect(doc.statusHistory.filter((h) => h.status === 'accepted')).toHaveLength(1);
  });

  it('a livreur cannot update an order assigned to someone else', async () => {
    const { order, livreur, livreur2 } = ctx;
    await setStatus(order.id, livreur.token, { status: 'accepted' });
    expect((await setStatus(order.id, livreur2.token, { status: 'preparing' })).status).toBe(403);
    expect((await setStatus(order.id, livreur2.token, { status: 'cancelled', reason: 'other' })).status).toBe(403);
    expect((await Order.findById(order.id)).status).toBe('accepted');
  });

  it('a shop cannot read or change another shop\'s orders', async () => {
    const { order, otherShopUser } = ctx;
    expect((await setStatus(order.id, otherShopUser.token, { status: 'cancelled', reason: 'shop_closed' })).status).toBe(404);
    expect((await request(app).get(`/api/shop/orders/${order.id}`).set(auth(otherShopUser.token))).status).toBe(404);
    const list = await request(app).get('/api/shop/orders').set(auth(otherShopUser.token));
    expect(list.body.orders).toHaveLength(0);
  });

  it('cancel rules: reason required; shop before ready; client only while pending', async () => {
    const { order, shopUser, livreur } = ctx;
    expect((await setStatus(order.id, shopUser.token, { status: 'cancelled' })).status).toBe(400);
    await setStatus(order.id, livreur.token, { status: 'accepted' });
    await setStatus(order.id, shopUser.token, { status: 'preparing' });
    await setStatus(order.id, shopUser.token, { status: 'ready' });
    expect((await setStatus(order.id, shopUser.token, { status: 'cancelled', reason: 'shop_closed' })).status).toBe(409);
    const res = await setStatus(order.id, livreur.token, { status: 'cancelled', reason: 'client_not_answering' });
    expect(res.status).toBe(200);
    const doc = await Order.findById(order.id);
    expect(doc.statusHistory.at(-1)).toMatchObject({ status: 'cancelled', role: 'livreur', reason: 'client_not_answering' });
    expect((await setStatus(order.id, ctx.admin.token, { status: 'cancelled', reason: 'other' })).status).toBe(409);
  });

  it('admin can make any valid forward transition, assigning a driver on accept', async () => {
    const { order, admin, livreur } = ctx;
    expect((await setStatus(order.id, admin.token, { status: 'accepted' })).body.error).toBe('livreur_required');
    const res = await setStatus(order.id, admin.token, { status: 'accepted', livreurId: String(livreur.user._id) });
    expect(res.status).toBe(200);
    expect(res.body.order.livreurId).toBe(String(livreur.user._id));
    for (const status of ['preparing', 'ready', 'on_the_way', 'delivered']) {
      expect((await setStatus(order.id, admin.token, { status })).status).toBe(200);
    }
  });

  it('only admins may pass livreurId', async () => {
    const { order, livreur, livreur2 } = ctx;
    const res = await setStatus(order.id, livreur.token, { status: 'accepted', livreurId: String(livreur2.user._id) });
    expect(res.status).toBe(403);
  });
});

describe('checkTransition (pure)', () => {
  const order = (status, extra = {}) => ({ status, type: 'shop', livreurId: 'L1', shopId: 'S1', clientId: 'C1', ...extra });
  const livreur = { role: 'livreur', id: 'L1' };
  it('follows the documented chain', () => {
    expect(NEXT_STATUS).toEqual({ pending: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'on_the_way', on_the_way: 'delivered' });
  });
  it('client cancels only while pending', () => {
    const client = { role: 'client', id: 'C1' };
    expect(checkTransition(order('pending'), 'cancelled', client, { reason: 'other' })).toBeNull();
    expect(checkTransition(order('accepted'), 'cancelled', client, { reason: 'other' })).toBe('invalid_transition');
  });
  it('ramadan orders cannot move to preparing before the price is approved', () => {
    expect(checkTransition(order('accepted', { type: 'ramadan', priceStatus: 'awaiting_approval' }), 'preparing', livreur)).toBe('price_not_approved');
    expect(checkTransition(order('accepted', { type: 'ramadan', priceStatus: 'approved' }), 'preparing', livreur)).toBeNull();
  });
});
