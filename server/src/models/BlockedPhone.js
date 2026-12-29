import mongoose from 'mongoose';

// Numbers that ordered and never answered. Stored as the last 8 digits.
const blockedPhoneSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, match: /^\d{8}$/ },
    note: { type: String, trim: true, default: '' },
  },
  { timestamps: true },
);

export const BlockedPhone = mongoose.model('BlockedPhone', blockedPhoneSchema);
