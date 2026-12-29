// THE order lifecycle. Every route that changes an order's status goes through here.
import { Order, User, CANCEL_REASONS, PRICED_LATER } from '../models/index.js';
import { AppError, badRequest, conflict, forbidden, notFound } from './errors.js';
import { emitOrder } from '../events.js';

export const NEXT_STATUS = {
  pending: 'accepted',
  accepted: 'preparing',
  preparing: 'ready',
  ready: 'on_the_way',
  on_the_way: 'delivered',
};
const TERMINAL = ['delivered', 'cancelled'];
const SHOP_CAN_CANCEL = ['pending', 'accepted', 'preparing']; // "before ready"

const same = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * Build the actor for permission checks.
 * user: the logged-in User (or null). viaTrackingToken: the caller proved they hold the order's token.
 */
export function actorFrom(user, { viaTrackingToken = false } = {}) {
  if (user) return { role: user.role, id: user._id, shopId: user.shopId ?? null, viaTrackingToken };
  return { role: 'guest', id: null, shopId: null, viaTrackingToken };
}

/**
 * Pure check. Returns null when allowed, else an error code:
 * invalid_transition | price_not_approved (409), reason_required (400), forbidden (403).
 */
export function checkTransition(order, to, actor, { reason } = {}) {
  const from = order.status;
  const isAdmin = actor.role === 'admin';
  const isAssignedLivreur = actor.role === 'livreur' && same(order.livreurId, actor.id);
  const isOwnShop = actor.role === 'shop' && same(order.shopId, actor.shopId);
  const isOrderOwner = actor.viaTrackingToken || same(order.clientId, actor.id);

  if (to === 'cancelled') {
    if (TERMINAL.includes(from)) return 'invalid_transition';
    if (!CANCEL_REASONS.includes(reason)) return 'reason_required';
    if (isAdmin || isAssignedLivreur) return null; // before delivered
    if (isOwnShop) return SHOP_CAN_CANCEL.includes(from) ? null : 'invalid_transition';
    if (isOrderOwner) return from === 'pending' ? null : 'invalid_transition';
    return 'forbidden';
  }

  if (NEXT_STATUS[from] !== to) return 'invalid_transition';

  switch (to) {
    case 'accepted':
      return actor.role === 'livreur' || isAdmin ? null : 'forbidden';
    case 'preparing':
    case 'ready':
      if (!(isAdmin || isAssignedLivreur || isOwnShop)) return 'forbidden';
      if (to === 'preparing' && PRICED_LATER.includes(order.type) && order.priceStatus !== 'approved') return 'price_not_approved';
      return null;
    default: // on_the_way, delivered
      return isAdmin || isAssignedLivreur ? null : 'forbidden';
  }
}

const ERRORS = {
  invalid_transition: () => conflict('invalid_transition'),
  price_not_approved: () => conflict('price_not_approved'),
  reason_required: () => badRequest('reason_required'),
  forbidden: () => forbidden('not_allowed'),
};

export const historyEntry = (status, actor, reason = null) => ({
  status,
  by: actor.id ?? null,
  role: actor.role,
  at: new Date(),
  reason,
});

/**
 * Check and apply a transition atomically: the update only matches if the order is still
 * in the status we checked (and, for accept, still unassigned). Otherwise 409.
 */
export async function applyTransition(orderId, to, actor, { reason, livreurId } = {}) {
  const order = await Order.findById(orderId);
  if (!order) throw notFound();
  // A shop must not even learn that another shop's order exists.
  if (actor.role === 'shop' && !same(order.shopId, actor.shopId)) throw notFound();

  const error = checkTransition(order, to, actor, { reason });
  if (error) throw ERRORS[error]();

  const filter = { _id: order._id, status: order.status };
  const set = { status: to };

  if (to === 'accepted') {
    filter.livreurId = null;
    if (actor.role === 'admin') {
      if (!livreurId) throw badRequest('livreur_required');
      const driver = await User.findOne({ _id: livreurId, role: 'livreur', isBlocked: false });
      if (!driver) throw badRequest('invalid_livreur');
      set.livreurId = driver._id;
    } else {
      set.livreurId = actor.id;
    }
  }
  if (to === 'preparing' && PRICED_LATER.includes(order.type)) filter.priceStatus = 'approved';

  const updated = await Order.findOneAndUpdate(
    filter,
    { $set: set, $push: { statusHistory: historyEntry(to, actor, to === 'cancelled' ? reason : null) } },
    { new: true },
  );
  if (!updated) throw conflict(to === 'accepted' ? 'already_taken' : 'order_changed');

  emitOrder(updated, 'status');
  return updated;
}

export { AppError };
