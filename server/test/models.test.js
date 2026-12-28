import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { useTestDb } from './helpers.js';
import { Shop, Product, Order, Settings } from '../src/models/index.js';

useTestDb();

const baseOrder = (extra = {}) => ({
  code: `C${Math.random().toString(36).slice(2, 8)}`,
  trackingToken: Math.random().toString(36),
  customer: { name: 'A', phone: '20000000', address: 'X' },
  itemsTotal: 1000,
  deliveryFee: 3000,
  total: 4000,
  ...extra,
});

describe('models', () => {
  it('rejects non-integer millimes', async () => {
    const shop = await Shop.create({ name: 'S', category: 'c' });
    await expect(Product.create({ shopId: shop._id, name: 'P', price: 1.5 })).rejects.toThrow(/millimes/);
  });

  it('idempotency key is unique, but orders without a key are allowed', async () => {
    await Order.create(baseOrder({ idempotencyKey: 'k1' }));
    await expect(Order.create(baseOrder({ idempotencyKey: 'k1' }))).rejects.toMatchObject({ code: 11000 });
    await Order.create(baseOrder());
    await Order.create(baseOrder());
    expect(await Order.countDocuments()).toBe(3);
  });

  it('Settings.getMain returns a single document with defaults', async () => {
    const a = await Settings.getMain();
    const b = await Settings.getMain();
    expect(a._id.equals(b._id)).toBe(true);
    expect(a.deliveryFees.shop).toBe(3000);
    expect(await Settings.countDocuments()).toBe(1);
  });

  it('defines the indexes used by queries', async () => {
    const idx = await mongoose.connection.collection('orders').indexes();
    const keys = idx.map((i) => Object.keys(i.key).join(','));
    expect(keys).toEqual(expect.arrayContaining(['status,createdAt', 'livreurId,status,updatedAt', 'shopId,status,createdAt', 'trackingToken', 'code']));
  });
});
