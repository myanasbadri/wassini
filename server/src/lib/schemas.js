import { z } from 'zod';
import mongoose from 'mongoose';
import { CANCEL_REASONS, ORDER_STATUSES, ROLES, UNITS } from '../models/index.js';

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

export const shopSchema = z
  .object({
    name: text(80).min(2),
    category: text(40).min(2),
    phone: optionalPhone.default(''),
    address: text(200).default(''),
    isOpen: z.boolean().default(false),
    isActive: z.boolean().default(true),
  })
  .strict();

export const productSchema = z
  .object({
    name: text(80).min(1),
    price: millimes,
    unit: z.enum(UNITS).default('piece'),
    imageUrl,
    isAvailable: z.boolean().default(true),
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
    deliveryFees: z.object({ shop: millimes, ramadan: millimes }).strict().optional(),
    servicePhone: optionalPhone.optional(),
    whatsappNumber: z.union([z.literal(''), z.string().trim().regex(/^\d{8,15}$/, 'digits only, with country code')]).optional(),
    isServiceOpen: z.boolean().optional(),
  })
  .strict();
