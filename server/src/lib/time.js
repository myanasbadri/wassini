// Africa/Tunis is UTC+1 all year (no daylight saving).
const TUNIS_OFFSET_MS = 60 * 60 * 1000;
export const TIMEZONE = 'Africa/Tunis';

/** Start of the current day in Tunisia, as a UTC Date. */
export function startOfTunisDay(now = new Date()) {
  const local = new Date(now.getTime() + TUNIS_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - TUNIS_OFFSET_MS);
}
