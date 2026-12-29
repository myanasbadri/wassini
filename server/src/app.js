import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './routes/auth.js';
import { catalogRouter } from './routes/catalog.js';
import { ordersRouter } from './routes/orders.js';
import { trackRouter } from './routes/track.js';
import { livreurRouter } from './routes/livreur.js';
import { shopRouter } from './routes/shop.js';
import { adminRouter } from './routes/admin.js';
import { pushRouter } from './routes/push.js';
import { uploadsRouter } from './routes/uploads.js';
import { createGoogleVerifier } from './lib/google.js';

/**
 * Build the Express app. `verifyGoogleCredential` can be passed in tests;
 * in production it always verifies with Google.
 */
export function createApp(config, { verifyGoogleCredential } = {}) {
  const app = express();
  const verify = verifyGoogleCredential ?? createGoogleVerifier(config.googleClientId);

  // Render puts exactly one proxy in front of the app (needed for per-IP rate limits).
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin: config.clientUrl,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
      maxAge: 86400,
    }),
  );
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', (_req, res) => res.status(200).json({ status: 'ok' }));

  app.use('/api', authenticate(config.jwtSecret));
  app.use('/api/auth', authRouter({ config, verifyGoogleCredential: verify }));
  app.use('/api', catalogRouter());
  app.use('/api/orders', ordersRouter());
  app.use('/api/track', trackRouter());
  app.use('/api/livreur', livreurRouter());
  app.use('/api/shop', shopRouter());
  app.use('/api/admin', adminRouter());
  app.use('/api/push', pushRouter());
  app.use('/api/uploads', uploadsRouter(config));

  app.use(notFoundHandler);
  app.use(errorHandler(config.isProd));
  return app;
}
