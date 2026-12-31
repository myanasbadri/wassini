import mongoose from 'mongoose';
import { UNITS, millimes } from './constants.js';

// "Choose one" option groups (e.g. Type: Thon, Kebab +1.5 DT). The choice ids stay the same when a group is edited.
const choiceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  extra: millimes({ default: 0 }),
});
const optionGroupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  required: { type: Boolean, default: false },
  choices: { type: [choiceSchema], default: [] },
});

const productSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    name: { type: String, required: true, trim: true },
    price: millimes({ required: true }),
    unit: { type: String, enum: UNITS, default: 'piece' },
    imageUrl: { type: String, trim: true, default: '' },
    isAvailable: { type: Boolean, default: true },
    optionGroups: { type: [optionGroupSchema], default: [] },
  },
  { timestamps: true },
);

// Products of a shop (shop page, shop dashboard, order pricing).
productSchema.index({ shopId: 1, name: 1 });

export const Product = mongoose.model('Product', productSchema);
