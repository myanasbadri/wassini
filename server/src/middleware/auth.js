import { User } from '../models/index.js';
import { verifyToken } from '../lib/jwt.js';
import { unauthorized, forbidden } from '../lib/errors.js';

/**
 * Reads an optional Bearer token. With a token, the user is loaded from the
 * database on every request so role changes and blocks apply immediately.
 * Without a token, req.user stays null (guest).
 */
export const authenticate = (jwtSecret) => async (req, _res, next) => {
  req.user = null;
  const header = req.get('authorization');
  if (!header) return next();

  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('invalid_token');

  const userId = verifyToken(token, jwtSecret);
  if (!userId) throw unauthorized('invalid_token');

  const user = await User.findById(userId);
  if (!user) throw unauthorized('invalid_token');
  if (user.isBlocked) throw forbidden('blocked');

  req.user = user;
  next();
};

export const requireAuth = (req, _res, next) => {
  if (!req.user) throw unauthorized('login_required');
  next();
};

/** Allow only the given roles. Implies requireAuth. */
export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw unauthorized('login_required');
  if (!roles.includes(req.user.role)) throw forbidden('wrong_role');
  next();
};
