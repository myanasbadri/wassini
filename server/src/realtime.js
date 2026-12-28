import { Server } from 'socket.io';
import { Order, User } from './models/index.js';
import { verifyToken } from './lib/jwt.js';
import { TRACKING_TOKEN_RE } from './lib/ids.js';
import { bus } from './events.js';

const same = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * Socket.io is only a signal ("something changed, refetch"). The database is the truth.
 * Rooms: order:<id> (tracking token or authorised user), shop:<id>, drivers, admins.
 */
export function attachRealtime(httpServer, config) {
  const io = new Server(httpServer, {
    cors: { origin: config.clientUrl },
    serveClient: false,
  });

  io.use(async (socket, next) => {
    socket.data.user = null;
    const token = socket.handshake.auth?.token;
    if (token) {
      const userId = verifyToken(token, config.jwtSecret);
      const user = userId ? await User.findById(userId).catch(() => null) : null;
      if (user && !user.isBlocked) socket.data.user = user;
    }
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (user?.role === 'livreur') socket.join('drivers');
    if (user?.role === 'admin') socket.join('admins');
    if (user?.role === 'shop' && user.shopId) socket.join(`shop:${user.shopId}`);

    // Join one order's room: with its tracking token, or as a user allowed to see it.
    socket.on('order:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        let order = null;
        if (typeof payload?.trackingToken === 'string' && TRACKING_TOKEN_RE.test(payload.trackingToken)) {
          order = await Order.findOne({ trackingToken: payload.trackingToken }).select('_id');
        } else if (user && typeof payload?.orderId === 'string') {
          const o = await Order.findById(payload.orderId).select('_id clientId livreurId shopId').catch(() => null);
          const allowed =
            o &&
            (user.role === 'admin' ||
              same(o.clientId, user._id) ||
              (user.role === 'livreur' && same(o.livreurId, user._id)) ||
              (user.role === 'shop' && same(o.shopId, user.shopId)));
          if (allowed) order = o;
        }
        if (!order) return reply({ ok: false });
        socket.join(`order:${order._id}`);
        return reply({ ok: true });
      } catch {
        return reply({ ok: false });
      }
    });
  });

  bus.on('order', ({ order, kind }) => {
    const signal = { orderId: String(order._id), status: order.status, kind };
    // The order room may contain guests: send no identifiers there.
    io.to(`order:${order._id}`).emit('order:changed', { kind });
    io.to('drivers').emit('orders:changed', signal);
    io.to('admins').emit('orders:changed', signal);
    if (order.shopId) io.to(`shop:${order.shopId}`).emit('orders:changed', signal);
  });

  return io;
}
