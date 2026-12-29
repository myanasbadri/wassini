import mongoose from 'mongoose';
import { ROLES } from './constants.js';

const pushSubscriptionSchema = new mongoose.Schema(
  {
    endpoint: { type: String, required: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, enum: ROLES, default: 'client' },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', default: null },
    isBlocked: { type: Boolean, default: false },
    // Drivers only: offline drivers get no push for new orders.
    isOnline: { type: Boolean, default: true },
    pushSubscriptions: { type: [pushSubscriptionSchema], default: [] },
  },
  { timestamps: true },
);

// Find livreurs/admins to notify, shop staff of a shop.
userSchema.index({ role: 1 });
userSchema.index({ shopId: 1 });

/** Safe public shape: never expose googleId or push subscriptions. */
userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    email: this.email,
    name: this.name,
    phone: this.phone,
    role: this.role,
    shopId: this.shopId ? this.shopId.toString() : null,
    ...(this.role === 'livreur' && { isOnline: this.isOnline !== false }),
  };
};

export const User = mongoose.model('User', userSchema);
