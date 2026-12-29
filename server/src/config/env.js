import { z } from 'zod';

const required = (name) => z.string({ required_error: `${name} is required` }).trim().min(1, `${name} is required`);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: required('MONGODB_URI'),
  JWT_SECRET: required('JWT_SECRET').min(32, 'JWT_SECRET must be at least 32 characters'),
  GOOGLE_CLIENT_ID: required('GOOGLE_CLIENT_ID'),
  CLIENT_URL: required('CLIENT_URL').url('CLIENT_URL must be a URL'),
  ADMIN_EMAILS: z.string().default(''),
  VAPID_PUBLIC_KEY: required('VAPID_PUBLIC_KEY'),
  VAPID_PRIVATE_KEY: required('VAPID_PRIVATE_KEY'),
  VAPID_SUBJECT: required('VAPID_SUBJECT').refine((v) => /^(mailto:|https:\/\/)/.test(v), 'VAPID_SUBJECT must start with mailto: or https://'),
  // Optional: product photo uploads (signed, see routes/uploads.js). All three, or none.
  CLOUDINARY_CLOUD_NAME: z.string().trim().default(''),
  CLOUDINARY_API_KEY: z.string().trim().default(''),
  CLOUDINARY_API_SECRET: z.string().trim().default(''),
}).refine(
  (e) => [e.CLOUDINARY_CLOUD_NAME, e.CLOUDINARY_API_KEY, e.CLOUDINARY_API_SECRET].every(Boolean) ||
    ![e.CLOUDINARY_CLOUD_NAME, e.CLOUDINARY_API_KEY, e.CLOUDINARY_API_SECRET].some(Boolean),
  { message: 'Set all of CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, or none of them' },
);

/** Parse env vars. Throws with a readable message listing every problem. */
export function parseEnv(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  const e = result.data;
  return {
    nodeEnv: e.NODE_ENV,
    isProd: e.NODE_ENV === 'production',
    port: e.PORT,
    mongoUri: e.MONGODB_URI,
    jwtSecret: e.JWT_SECRET,
    googleClientId: e.GOOGLE_CLIENT_ID,
    clientUrl: e.CLIENT_URL.replace(/\/$/, ''),
    adminEmails: e.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    vapid: { publicKey: e.VAPID_PUBLIC_KEY, privateKey: e.VAPID_PRIVATE_KEY, subject: e.VAPID_SUBJECT },
    cloudinary: e.CLOUDINARY_CLOUD_NAME
      ? { cloudName: e.CLOUDINARY_CLOUD_NAME, apiKey: e.CLOUDINARY_API_KEY, apiSecret: e.CLOUDINARY_API_SECRET }
      : null,
  };
}
