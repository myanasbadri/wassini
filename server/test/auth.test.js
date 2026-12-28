import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { useTestDb, makeApp, createUser, testConfig } from './helpers.js';
import { User } from '../src/models/index.js';
import { authenticate, requireRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/error.js';

useTestDb();

// Fake Google verifier injected in tests only. "good-<id>-<email>" is valid.
const fakeVerify = async (credential) => {
  const m = /^good-(\w+)-(.+)$/.exec(credential);
  return m ? { googleId: m[1], email: m[2], name: 'Ali' } : null;
};
const app = () => makeApp({ verifyGoogleCredential: fakeVerify });

describe('POST /api/auth/google', () => {
  it('creates a new user with role client and returns a JWT', async () => {
    const res = await request(app()).post('/api/auth/google').send({ credential: 'good-111-ali@example.com' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: 'ali@example.com', role: 'client' });
    expect(res.body.user.googleId).toBeUndefined();
    const payload = jwt.verify(res.body.token, testConfig.jwtSecret);
    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.exp - payload.iat).toBe(7 * 24 * 3600);
  });

  it('upserts by googleId (second login does not create a second user)', async () => {
    await request(app()).post('/api/auth/google').send({ credential: 'good-222-a@example.com' });
    await request(app()).post('/api/auth/google').send({ credential: 'good-222-a@example.com' });
    expect(await User.countDocuments({ googleId: '222' })).toBe(1);
  });

  it('rejects an invalid Google credential', async () => {
    const res = await request(app()).post('/api/auth/google').send({ credential: 'bad-credential' });
    expect(res.status).toBe(401);
  });

  it('a user cannot give themselves a role at login', async () => {
    const res = await request(app())
      .post('/api/auth/google')
      .send({ credential: 'good-333-x@example.com', role: 'admin' });
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it("keeps an existing user's role on login (no reset, no upgrade)", async () => {
    await User.create({ googleId: '444', email: 'drv@example.com', role: 'livreur' });
    const res = await request(app()).post('/api/auth/google').send({ credential: 'good-444-drv@example.com' });
    expect(res.body.user.role).toBe('livreur');
  });

  it('emails in ADMIN_EMAILS become admin at login', async () => {
    const res = await request(app()).post('/api/auth/google').send({ credential: 'good-555-boss@example.com' });
    expect(res.body.user.role).toBe('admin');
  });

  it('blocked users cannot log in', async () => {
    await User.create({ googleId: '666', email: 'b@example.com', isBlocked: true });
    const res = await request(app()).post('/api/auth/google').send({ credential: 'good-666-b@example.com' });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/auth/me', () => {
  it('requires a token', async () => {
    expect((await request(app()).get('/api/auth/me')).status).toBe(401);
  });

  it('rejects a forged token', async () => {
    const { user } = await createUser();
    const forged = jwt.sign({ sub: user._id.toString() }, 'another-secret-another-secret-12345');
    const res = await request(app()).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('loads the user from the database on each request (role change and block apply immediately)', async () => {
    const { user, token } = await createUser();
    const me = () => request(app()).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect((await me()).body.user.role).toBe('client');
    await User.updateOne({ _id: user._id }, { role: 'livreur' });
    expect((await me()).body.user.role).toBe('livreur');
    await User.updateOne({ _id: user._id }, { isBlocked: true });
    expect((await me()).status).toBe(403);
  });
});

describe('requireRole', () => {
  const guarded = () => {
    const a = express();
    a.use(authenticate(testConfig.jwtSecret));
    a.get('/x', requireRole('admin', 'shop'), (_req, res) => res.json({ ok: true }));
    a.use(errorHandler(false));
    return a;
  };

  it('401 for guests, 403 for wrong role, 200 for allowed role', async () => {
    const { token: clientToken } = await createUser({ role: 'client' });
    const { token: shopToken } = await createUser({ role: 'shop' });
    expect((await request(guarded()).get('/x')).status).toBe(401);
    expect((await request(guarded()).get('/x').set('Authorization', `Bearer ${clientToken}`)).status).toBe(403);
    expect((await request(guarded()).get('/x').set('Authorization', `Bearer ${shopToken}`)).status).toBe(200);
  });
});
