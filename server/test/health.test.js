import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeApp } from './helpers.js';
import { parseEnv } from '../src/config/env.js';

describe('GET /health', () => {
  it('is public and returns 200', async () => {
    const res = await request(makeApp()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('unknown routes return 404 json', async () => {
    const res = await request(makeApp()).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('not_found');
  });

  it('rejects other origins via CORS', async () => {
    const res = await request(makeApp()).get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});

describe('env config', () => {
  it('lists every missing required variable', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI is required[\s\S]*JWT_SECRET is required[\s\S]*GOOGLE_CLIENT_ID is required[\s\S]*CLIENT_URL is required/);
  });
});
