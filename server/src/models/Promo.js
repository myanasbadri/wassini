import mongoose from 'mongoose';
import { PROMO_KINDS, millimes } from './constants.js';

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    kind: { type: String, enum: PROMO_KINDS, required: true },
    amount: millimes({ default: 0 }), // kind "amount" only
    minItemsTotal: millimes({ default: 0 }),
    firstOrderOnly: { type: Boolean, default: false },
    maxUses: { type: Number, min: 0, default: 0 }, // 0 = no limit
    uses: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Promo = mongoose.model('Promo', promoSchema);
