import { EventEmitter } from 'node:events';

/**
 * In-process signal bus. Routes emit; Socket.io and Web Push listen (wired in index.js).
 * Event "order": { order, kind } with kind = created | status | price | late
 */
export const bus = new EventEmitter();
bus.setMaxListeners(20);

export const emitOrder = (order, kind) => bus.emit('order', { order, kind });
