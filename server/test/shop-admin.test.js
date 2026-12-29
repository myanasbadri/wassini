import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { useTestDb, makeApp, createShopWithProducts, createUser, auth } from './helpers.js';
import { Product, User } from '../src/models/index.js';

useTestDb();
const app = makeApp();
const IMG = 'https://res.cloudinary.com/demo/image/upload/v1/wassini/products/pain.jpg';

describe('shop isolation', () => {
  it("a shop cannot read or change another shop's products", async () => {
    const mine = await createShopWithProducts();
    const theirs = await createShopWithProducts({ name: 'Theirs' });
    const { token } = await createUser({ role: 'shop', shopId: mine.shop._id });

    const list = await request(app).get('/api/shop/products').set(auth(token));
    expect(list.body.products.map((p) => p.id).sort()).toEqual([String(mine.p1._id), String(mine.p2._id)].sort());

    const res = await request(app).patch(`/api/shop/products/${theirs.p1._id}`).set(auth(token)).send({ price: 1 });
    expect(res.status).toBe(404);
    expect((await Product.findById(theirs.p1._id)).price).toBe(1500);
  });

  it('a shop manages its own products and availability; shopId in the body is rejected', async () => {
    const mine = await createShopWithProducts();
    const theirs = await createShopWithProducts({ name: 'Theirs' });
    const { token } = await createUser({ role: 'shop', shopId: mine.shop._id });

    const noPhoto = await request(app).post('/api/shop/products').set(auth(token)).send({ name: 'Pain', price: 200 });
    expect(noPhoto.status).toBe(400); // every product needs a picture
    const created = await request(app).post('/api/shop/products').set(auth(token)).send({ name: 'Pain', price: 200, imageUrl: IMG });
    expect(created.status).toBe(201);
    expect(created.body.product.imageUrl).toBe(IMG);
    const removePhoto = await request(app).patch(`/api/shop/products/${created.body.product.id}`).set(auth(token)).send({ imageUrl: '' });
    expect(removePhoto.status).toBe(400);
    expect(String((await Product.findById(created.body.product.id)).shopId)).toBe(String(mine.shop._id));

    const sneaky = await request(app).post('/api/shop/products').set(auth(token)).send({ name: 'X', price: 1, imageUrl: IMG, shopId: String(theirs.shop._id) });
    expect(sneaky.status).toBe(400);

    const off = await request(app).patch(`/api/shop/products/${mine.p1._id}`).set(auth(token)).send({ isAvailable: false });
    expect(off.body.product.isAvailable).toBe(false);
    const price = await request(app).patch(`/api/shop/products/${mine.p1._id}`).set(auth(token)).send({ price: 1.5 });
    expect(price.status).toBe(400); // millimes must be integers

    const closed = await request(app).patch('/api/shop/me').set(auth(token)).send({ isOpen: false });
    expect(closed.body.shop.isOpen).toBe(false);
  });

  it('non-shop roles cannot use shop routes', async () => {
    const { token } = await createUser({ role: 'livreur' });
    expect((await request(app).get('/api/shop/products').set(auth(token))).status).toBe(403);
  });
});

describe('roles', () => {
  it('a user cannot give themselves a role', async () => {
    const { user, token } = await createUser({ role: 'client' });
    const res = await request(app).patch(`/api/admin/users/${user._id}`).set(auth(token)).send({ role: 'admin' });
    expect(res.status).toBe(403);
    const shopUser = await createUser({ role: 'shop' });
    expect((await request(app).patch(`/api/admin/users/${shopUser.user._id}`).set(auth(shopUser.token)).send({ role: 'admin' })).status).toBe(403);
    expect((await User.findById(user._id)).role).toBe('client');
  });

  it('an admin changes roles; shop role needs a shop; admin cannot demote or block themselves', async () => {
    const { shop } = await createShopWithProducts();
    const admin = await createUser({ role: 'admin' });
    const { user } = await createUser();

    expect((await request(app).patch(`/api/admin/users/${user._id}`).set(auth(admin.token)).send({ role: 'shop' })).body.error).toBe('shop_required');
    const ok = await request(app).patch(`/api/admin/users/${user._id}`).set(auth(admin.token)).send({ role: 'shop', shopId: String(shop._id) });
    expect(ok.body.user).toMatchObject({ role: 'shop', shopId: String(shop._id) });

    const back = await request(app).patch(`/api/admin/users/${user._id}`).set(auth(admin.token)).send({ role: 'livreur' });
    expect(back.body.user).toMatchObject({ role: 'livreur', shopId: null });

    expect((await request(app).patch(`/api/admin/users/${admin.user._id}`).set(auth(admin.token)).send({ role: 'client' })).status).toBe(400);
    expect((await request(app).patch(`/api/admin/users/${admin.user._id}`).set(auth(admin.token)).send({ isBlocked: true })).status).toBe(400);
  });

  it('admin updates fees; the next order uses them', async () => {
    const admin = await createUser({ role: 'admin' });
    const res = await request(app).patch('/api/admin/settings').set(auth(admin.token)).send({ deliveryFees: { shop: 2500, ramadan: 4000, errand: 3500 } });
    expect(res.body.settings.deliveryFees).toEqual({ shop: 2500, ramadan: 4000, errand: 3500 });
    expect((await request(app).get('/api/settings')).body.settings.deliveryFees.shop).toBe(2500);
  });
});
