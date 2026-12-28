// Order status → Figma tracking steps and motorbike position (docs/design.md).
export const STEPS = ['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered'];

/** Index of the status in STEPS, or -1 (cancelled / unknown). */
export const stepIndex = (status) => STEPS.indexOf(status);

/** Done, current or next, for the step at index i. Delivered marks every step done. */
export function stepState(i, status) {
  const current = stepIndex(status);
  if (status === 'delivered' || i < current) return 'done';
  return i === current ? 'current' : 'next';
}

const BIKE = { pending: 0, accepted: 10, preparing: 20, ready: 30, on_the_way: 65, delivered: 100 };
/** Motorbike position on the route line, in % from the shop. null = hide the line. */
export const bikePosition = (status) => BIKE[status] ?? null;

export const isActiveOrder = (status) => stepIndex(status) >= 0 && status !== 'delivered';

/** Last time the order reached this status. */
export function timeOfStatus(history, status) {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].status === status) return history[i].at;
  return null;
}
