import mongoose from 'mongoose';

const shopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    isOpen: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    // Optional opening hours, Tunisian time "HH:MM". close < open means it closes after midnight.
    hours: {
      type: new mongoose.Schema({ open: { type: String, required: true }, close: { type: String, required: true } }, { _id: false }),
      default: null,
    },
  },
  { timestamps: true },
);

// Public shop list: active shops.
shopSchema.index({ isActive: 1, name: 1 });

export const Shop = mongoose.model('Shop', shopSchema);
