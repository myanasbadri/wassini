import mongoose from 'mongoose';
import { millimes } from './constants.js';

// Single document, identified by key "main".
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    deliveryFees: {
      shop: millimes({ default: 3000 }),
      ramadan: millimes({ default: 5000 }),
      errand: millimes({ default: 4000 }),
    },
    servicePhone: { type: String, trim: true, default: '' },
    whatsappNumber: { type: String, trim: true, default: '' },
    isServiceOpen: { type: Boolean, default: true },
  },
  { timestamps: true },
);

settingsSchema.statics.getMain = async function getMain() {
  return this.findOneAndUpdate(
    { key: 'main' },
    { $setOnInsert: { key: 'main' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
};

export const Settings = mongoose.model('Settings', settingsSchema);
