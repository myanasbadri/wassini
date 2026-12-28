import jwt from 'jsonwebtoken';

const TTL = '7d';

export function signToken(userId, secret) {
  return jwt.sign({ sub: userId.toString() }, secret, { expiresIn: TTL, algorithm: 'HS256' });
}

/** Returns the user id, or null when the token is invalid or expired. */
export function verifyToken(token, secret) {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
