import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { AppError } from '../lib/errors.js';

export const notFoundHandler = (_req, res) => res.status(404).json({ error: 'not_found' });

/** Single error handler. Never sends stack traces, never logs request bodies. */
export const errorHandler = (isProd) => (err, req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.code });
  }
  if (err instanceof ZodError) {
    const details = isProd ? undefined : err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return res.status(400).json({ error: 'validation_error', details });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: 'invalid_id' });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'duplicate' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid_json' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'payload_too_large' });
  }
  // Log only method, route path and message: no body, headers or query (tokens, phones, addresses).
  console.error(`[error] ${req.method} ${req.route?.path ?? ''} ${err?.name}: ${err?.message}`);
  if (!isProd && err?.stack) console.error(err.stack);
  return res.status(500).json({ error: 'server_error' });
};
