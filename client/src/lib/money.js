/** Format an integer amount of millimes as "12,500 DT". */
export function formatMillimes(millimes) {
  const n = Number.isInteger(millimes) ? millimes : 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  const dinars = Math.floor(abs / 1000);
  const rest = String(abs % 1000).padStart(3, '0');
  return `${sign}${dinars},${rest} DT`;
}

/** Parse "12,5" / "12.500" / "3" (dinars) into integer millimes, or null if invalid. */
export function parseDinars(input) {
  const s = String(input ?? '').trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,3})?$/.test(s)) return null;
  return Math.round(Number(s) * 1000);
}

/** Millimes -> editable dinars string ("12,5"). */
export function millimesToInput(m) {
  return (m / 1000).toString().replace('.', ',');
}

/** Line total in millimes, same rounding as the server. */
export const lineTotal = (unitPrice, quantity) => Math.round(unitPrice * quantity);
