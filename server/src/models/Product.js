import mongoose from 'mongoose';
import { UNITS, millimes } from './constants.js';

const productSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    name: { type: String, required: true, trim: true },
    price: millimes({ required: true }),
    unit: { type: String, enum: UNITS, default: 'piece' },
    imageUrl: { type: String, trim: true, default: '' },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// Products of a shop (shop page, shop dashboard, order pricing).
productSchema.index({ shopId: 1, name: 1 });

export const Product = mongoose.model('Product', productSchema);
