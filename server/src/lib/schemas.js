import { z } from 'zod';
import mongoose from 'mongoose';
import { CANCEL_REASONS, ORDER_STATUSES, PROMO_KINDS, ROLES, UNITS } from '../models/index.js';

export const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'invalid id');
export const idParams = z.object({ id: objectId });

const text = (max) => z.string().trim().max(max);
// Tunisian numbers: 8 digits, optional +216 / 00216 prefix, spaces allowed.
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.-]/g, ''))
  .refine((v) => /^(\+216|00216)?\d{8}$/.test(v), 'invalid phone');
const optionalPhone = z.union([z.literal(''), phone]);
export const millimes = z.number().int().min(0).max(10_000_000);
// Every product has a picture (an https URL, usually from the Cloudinary upload).
const imageUrl = z.string().trim().url().max(500).refine((u) => /^https:\/\//.test(u), 'https only');
// Exact delivery point from the phone's GPS (optional).
const location = z
  .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
  .strict();

export const customerSchema = z.object({
  name: text(60).min(2),
  phone,
  address: text(200).min(5),
  note: text(300).default(''),
  location: location.optional(),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM');
// Opening hours, or null for "no hours: only the manual switch".
export const hoursSchema = z.union([z.object({ open: hhmm, close: hhmm }).strict(), z.null()]);

export const shopSchema = z
  .object({
    name: text(80).min(2),
    category: text(40).min(2),
    phone: optionalPhone.default(''),
    address: text(200).default(''),
    isOpen: z.boolean().default(false),
    isActive: z.boolean().default(true),
    hours: hoursSchema.default(null),
  })
  .strict();

// Ids are sent back when a group is edited, so the choices keep their ids (carts on phones refer to them).
const withId = ({ id, ...rest }) => (id ? { _id: id, ...rest } : rest);
const optionChoiceSchema = z.object({ id: objectId.optional(), name: text(40).min(1), extra: millimes }).strict();
export const optionGroupSchema = z
  .object({
    id: objectId.optional(),
    name: text(40).min(1),
    required: z.boolean().default(false),
    choices: z.array(optionChoiceSchema).min(2).max(12),
  })
  .strict()
  .transform((g) => withId({ ...g, choices: g.choices.map(withId) }));

export const productSchema = z
  .object({
    name: text(80).min(1),
    price: millimes,
    unit: z.enum(UNITS).default('piece'),
    imageUrl,
    isAvailable: z.boolean().default(true),
    optionGroups: z.array(optionGroupSchema).max(5).default([]),
  })
  .strict();

export const statusChangeSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
    reason: z.enum(CANCEL_REASONS).optional(),
    livreurId: objectId.optional(), // admin only, when accepting on behalf of a driver
  })
  .strict();

export const cancelSchema = z.object({ reason: z.enum(CANCEL_REASONS) }).strict();

export const userUpdateSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    shopId: z.union([objectId, z.null()]).optional(),
    isBlocked: z.boolean().optional(),
    phone: optionalPhone.optional(),
  })
  .strict();

export const settingsSchema = z
  .object({
    deliveryFees: z.object({ shop: millimes, ramadan: millimes, errand: millimes }).strict().optional(),
    servicePhone: optionalPhone.optional(),
    whatsappNumber: z.union([z.literal(''), z.string().trim().regex(/^\d{8,15}$/, 'digits only, with country code')]).optional(),
    isServiceOpen: z.boolean().optional(),
  })
  .strict();

export const promoCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, 'invalid code');

export const promoSchema = z
  .object({
    code: promoCode,
    kind: z.enum(PROMO_KINDS),
    amount: millimes.default(0),
    minItemsTotal: millimes.default(0),
    firstOrderOnly: z.boolean().default(false),
    maxUses: z.number().int().min(0).max(100_000).default(0),
    isActive: z.boolean().default(true),
    expiresAt: z.union([z.null(), z.coerce.date()]).default(null),
  })
  .strict()
  .refine((p) => p.kind !== 'amount' || p.amount > 0, { message: 'amount required', path: ['amount'] });

export const promoUpdateSchema = z
  .object({ isActive: z.boolean().optional(), maxUses: z.number().int().min(0).max(100_000).optional(), expiresAt: z.union([z.null(), z.coerce.date()]).optional() })
  .strict();

export const blockedPhoneSchema = z.object({ phone, note: text(100).default('') }).strict();
