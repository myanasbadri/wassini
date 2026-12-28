import crypto from 'node:crypto';

// No 0/O, 1/I/L: easy to read over the phone.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Short readable order code, e.g. "K7Q2MX". Not secret: never use it for lookup alone. */
export function generateCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/** Public tracking token: 256 random bits, URL-safe (43 chars). */
export function generateTrackingToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export const TRACKING_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
