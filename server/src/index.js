import fs from 'node:fs';
import http from 'node:http';
import { parseEnv } from './config/env.js';
import { connectDb } from './db.js';
import { createApp } from './app.js';
import { attachRealtime } from './realtime.js';
import { createPushSender } from './lib/push.js';
import { startLateOrderChecker } from './lib/lateOrders.js';
import { bus } from './events.js';

// Local development: load server/.env if present (Render injects real env vars).
if (fs.existsSync('.env')) process.loadEnvFile('.env');

let config;
try {
  config = parseEnv();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

try {
  await connectDb(config.mongoUri);
  console.log('MongoDB connected');
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  process.exit(1);
}

let onPush;
try {
  onPush = createPushSender(config.vapid);
} catch (err) {
  console.error(`Invalid VAPID configuration: ${err.message}`);
  process.exit(1);
}
bus.on('order', onPush);

const server = http.createServer(createApp(config));
attachRealtime(server, config);
const lateTimer = startLateOrderChecker();
server.listen(config.port, () => console.log(`Server listening on port ${config.port}`));

const shutdown = () => {
  clearInterval(lateTimer);
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
