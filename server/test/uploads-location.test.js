import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { useTestDb, makeApp, testConfig, createShopWithProducts, createUser, auth, placeOrder } from './helpers.js';

useTestDb();

const cloudinary = { cloudName: 'demo', apiKey: '123', apiSecret: 'shh-secret' };
const appWithUploads = createApp({ ...testConfig, cloudinary });

describe('product photo upload signature', () => {
  it('only shops and admins can get a signature', async () => {
    for (const role of ['client', 'livreur']) {
      const { token } = await createUser({ role });
      expect((await request(appWithUploads).post('/api/uploads/signature').set(auth(token))).status).toBe(403);
    }
    expect((await request(appWithUploads).post('/api/uploads/signature')).status).toBe(401);
  });

  it('signs folder, formats and timestamp without sending the secret', async () => {
    const { shop } = await createShopWithProducts();
    const { token } = await createUser({ role: 'shop', shopId: shop._id });
    const res = await request(appWithUploads).post('/api/uploads/signature').set(auth(token));
    expect(res.status).toBe(200);
    const u = res.body.upload;
    expect(u).toMatchObject({ cloudName: 'demo', apiKey: '123', folder: 'wassini/products', allowed_formats: 'jpg,jpeg,png,webp' });
    expect(JSON.stringify(res.body)).not.toContain('shh-secret');
    const expected = crypto
      .createHash('sha1')
      .update(`allowed_formats=${u.allowed_formats}&folder=${u.folder}&timestamp=${u.timestamp}shh-secret`)
      .digest('hex');
    expect(u.signature).toBe(expected);
  });

  it('answers 503 when Cloudinary is not configured', async () => {
    const { token } = await createUser({ role: 'admin' });
    const res = await request(makeApp()).post('/api/uploads/signature').set(auth(token));
    expect(res.status).toBe(503);
    expect(res.body.error).toBe('uploads_disabled');
  });
});

describe('GPS delivery point', () => {
  const app = makeApp();
  const body = (shopId, productId, location) => ({
    shopId: String(shopId),
    items: [{ productId: String(productId), quantity: 1 }],
    customer: { name: 'Ali', phone: '22123456', address: 'Rue 1, 2e étage', ...(location && { location }) },
  });

  it('is saved with the order and shown to admins and drivers, not to shops or tracking', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const order = await placeOrder(app, body(shop._id, p1._id, { lat: 35.0381, lng: 9.4858 }));

    const admin = await createUser({ role: 'admin' });
    const list = await request(app).get('/api/admin/orders').set(auth(admin.token));
    expect(list.body.orders[0].customer.location).toEqual({ lat: 35.0381, lng: 9.4858 });

    const shopUser = await createUser({ role: 'shop', shopId: shop._id });
    const shopView = await request(app).get('/api/shop/orders').set(auth(shopUser.token));
    expect(shopView.body.orders[0].customer.location).toBeUndefined();

    const track = await request(app).get(`/api/track/${order.trackingToken}`);
    expect(JSON.stringify(track.body)).not.toContain('35.0381');
  });

  it('is optional and validated', async () => {
    const { shop, p1 } = await createShopWithProducts();
    const without = await placeOrder(app, body(shop._id, p1._id));
    expect(without.code).toBeTruthy();
    for (const bad of [{ lat: 200, lng: 9 }, { lat: '35', lng: 9 }, { lat: 35, lng: 9, extra: 1 }]) {
      const res = await request(app).post('/api/orders').send(body(shop._id, p1._id, bad));
      expect(res.status).toBe(400);
    }
  });
});
