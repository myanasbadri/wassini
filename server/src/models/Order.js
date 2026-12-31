import mongoose from 'mongoose';
import { ORDER_STATUSES, ORDER_TYPES, ROLES, UNITS, CANCEL_REASONS, SYSTEM_CANCEL_REASONS, PRICE_STATUSES, millimes } from './constants.js';

const { ObjectId } = mongoose.Schema.Types;

// Chosen option, copied by name and price like the product itself.
const itemOptionSchema = new mongoose.Schema(
  { group: { type: String, required: true }, choice: { type: String, required: true }, extra: millimes({ default: 0 }) },
  { _id: false },
);

const itemSchema = new mongoose.Schema(
  {
    productId: { type: ObjectId, ref: 'Product' },
    name: { type: String, required: true },
    unitPrice: millimes({ required: true }),
    unit: { type: String, enum: UNITS, required: true },
    quantity: { type: Number, required: true, min: 0 },
    // unitPrice already includes the extras of these options.
    options: { type: [itemOptionSchema], default: [] },
  },
  { _id: false },
);

// Exact delivery point from the customer's GPS (optional).
const locationSchema = new mongoose.Schema({ lat: { type: Number, required: true }, lng: { type: Number, required: true } }, { _id: false });

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    by: { type: ObjectId, ref: 'User', default: null }, // null for guests
    role: { type: String, enum: [...ROLES, 'guest', 'system'], required: true },
    at: { type: Date, default: Date.now },
    reason: { type: String, enum: [...CANCEL_REASONS, ...SYSTEM_CANCEL_REASONS, null], default: null },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    trackingToken: { type: String, required: true, unique: true },
    idempotencyKey: { type: String, default: undefined },
    type: { type: String, enum: ORDER_TYPES, default: 'shop' },
    clientId: { type: ObjectId, ref: 'User', default: null },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
      note: { type: String, trim: true, default: '' },
      location: { type: locationSchema, default: undefined },
    },
    shopId: { type: ObjectId, ref: 'Shop', default: null },
    livreurId: { type: ObjectId, ref: 'User', default: null },
    items: { type: [itemSchema], default: [] },
    itemsTotal: millimes({ required: true }),
    deliveryFee: millimes({ required: true }),
    total: millimes({ required: true }),
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    statusHistory: { type: [historySchema], default: [] },
    requestedFor: { type: Date, default: null },
    // Errand (special request) only: what the client wants done.
    request: { type: String, trim: true, default: '' },
    promoCode: { type: String, default: null },
    discount: millimes({ default: 0 }),
    // Delivered orders: when the admin received this cash from the driver.
    settledAt: { type: Date, default: null },
    // Set once when the order stayed pending too long (see lib/lateOrders.js).
    lateAt: { type: Date, default: null },
    // Ramadan and errand orders: the estimate shown at checkout, and the price approval state.
    estimatedItemsTotal: millimes({ default: null }),
    priceStatus: { type: String, enum: [...PRICE_STATUSES, null], default: null },
  },
  { timestamps: true },
);

// Pending list for livreurs, late-order check, admin filters by status.
orderSchema.index({ status: 1, createdAt: -1 });
// Livreur's active orders and daily cash total.
orderSchema.index({ livreurId: 1, status: 1, updatedAt: -1 });
// Shop's incoming orders.
orderSchema.index({ shopId: 1, status: 1, createdAt: -1 });
// First-order promo check and blocked numbers.
orderSchema.index({ 'customer.phone': 1 });
// Client's own orders.
orderSchema.index({ clientId: 1, createdAt: -1 });
// Idempotent creation: only enforce uniqueness when a key was sent.
orderSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Order = mongoose.model('Order', orderSchema);
