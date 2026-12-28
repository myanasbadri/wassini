import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { beforeAll, afterAll, beforeEach, inject } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { signToken } from '../src/lib/jwt.js';
import { User } from '../src/models/index.js';

export const testConfig = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://unused',
  JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
  GOOGLE_CLIENT_ID: 'test-client-id',
  CLIENT_URL: 'http://localhost:5173',
  ADMIN_EMAILS: 'boss@example.com',
  VAPID_PUBLIC_KEY: 'test-public',
  VAPID_PRIVATE_KEY: 'test-private',
  VAPID_SUBJECT: 'mailto:test@example.com',
});

/** Connect to a fresh database for this test file and clean it between tests. */
export function useTestDb() {
  beforeAll(async () => {
    const dbName = `t_${crypto.randomBytes(6).toString('hex')}`;
    await mongoose.connect(inject('mongoUri'), { dbName });
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

export const makeApp = (opts) => createApp(testConfig, opts);

/** Create a user and a JWT signed directly for it (no login bypass in the app). */
export async function createUser(fields = {}) {
  const user = await User.create({
    googleId: `g-${crypto.randomBytes(6).toString('hex')}`,
    email: `${crypto.randomBytes(4).toString('hex')}@example.com`,
    name: 'Test',
    ...fields,
  });
  return { user, token: signToken(user._id, testConfig.jwtSecret) };
}

import { Shop, Product, Settings, RAMADAN_CATEGORY } from '../src/models/index.js';
import request from 'supertest';

export const auth = (token) => ({ Authorization: `Bearer ${token}` });

export const guest = { name: 'Salma', phone: '22 123 456', address: 'نهج الياسمين 5، المنزه' };

/** A shop with two products (1,500 DT piece and 2,000 DT/kg). */
export async function createShopWithProducts(fields = {}) {
  const shop = await Shop.create({ name: 'Shop', category: 'épicerie', isOpen: true, phone: '71000000', ...fields });
  const [p1, p2] = await Product.create([
    { shopId: shop._id, name: 'Lait', price: 1500, unit: 'piece' },
    { shopId: shop._id, name: 'Tomates', price: 2000, unit: 'kg' },
  ]);
  return { shop, p1, p2 };
}

export async function createRamadanCatalogue() {
  const shop = await Shop.create({ name: 'Ramadan', category: RAMADAN_CATEGORY, isOpen: true });
  const [p1] = await Product.create([{ shopId: shop._id, name: 'بطاطا', price: 1500, unit: 'kg' }]);
  return { shop, p1 };
}

/** Place a guest order through the API; returns { code, trackingToken, total, id }. */
export async function placeOrder(app, body, headers = {}) {
  const res = await request(app).post('/api/orders').set(headers).send(body);
  if (res.status >= 300) throw new Error(`placeOrder failed ${res.status} ${JSON.stringify(res.body)}`);
  const { Order } = await import('../src/models/index.js');
  const order = await Order.findOne({ trackingToken: res.body.order.trackingToken });
  return { ...res.body.order, id: String(order._id) };
}

export { Settings };
