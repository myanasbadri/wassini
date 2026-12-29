import webpush from 'web-push';
import { User, Shop } from '../models/index.js';

/** Web Push (VAPID). Sockets do not reach a locked phone; push does. */
export function createPushSender(vapid) {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  async function sendToUsers(filter, payload) {
    const users = await User.find({ ...filter, isBlocked: false, 'pushSubscriptions.0': { $exists: true } });
    const body = JSON.stringify(payload);
    await Promise.all(
      users.flatMap((user) =>
        user.pushSubscriptions.map(async (sub) => {
          try {
            await webpush.sendNotification(sub.toObject ? sub.toObject() : sub, body, { TTL: 600, urgency: 'high' });
          } catch (err) {
            // Expired subscription: forget it.
            if (err.statusCode === 404 || err.statusCode === 410) {
              await User.updateOne({ _id: user._id }, { $pull: { pushSubscriptions: { endpoint: sub.endpoint } } });
            } else {
              console.error(`[push] send failed: ${err.statusCode ?? ''} ${err.message}`);
            }
          }
        }),
      ),
    );
  }

  /** Listener for bus "order" events. Payloads hold no phone numbers or addresses. */
  return async function onOrderEvent({ order, kind }) {
    try {
      if (kind === 'created') {
        const shop = order.shopId ? await Shop.findById(order.shopId).select('name') : null;
        await sendToUsers({ role: 'livreur', isOnline: { $ne: false } }, {
          title: 'طلب جديد',
          body: `${order.code}${shop ? ` · ${shop.name}` : order.type === 'ramadan' ? ' · قضية رمضان' : order.type === 'errand' ? ' · توصيلة' : ''}`,
          url: '/livreur',
          tag: `new-${order.code}`,
        });
      } else if (kind === 'status' && order.status === 'accepted' && order.shopId) {
        await sendToUsers({ role: 'shop', shopId: order.shopId }, {
          title: 'طلب مقبول، حضّرو',
          body: order.code,
          url: '/shop',
          tag: `accepted-${order.code}`,
        });
      } else if (kind === 'late') {
        await sendToUsers({ role: 'admin' }, {
          title: 'طلب متأخّر',
          body: `${order.code} مازال يستنّى أكثر من 5 دقائق`,
          url: '/admin',
          tag: `late-${order.code}`,
        });
      }
    } catch (err) {
      console.error(`[push] ${err.message}`);
    }
  };
}
