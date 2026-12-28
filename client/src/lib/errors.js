import { t } from '../text.js';

export const errorText = (err) => t.errors[err?.code] ?? t.errors.generic;
