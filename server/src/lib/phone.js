/** Last 8 digits of a Tunisian number: "+216 22 123 456" -> "22123456". */
export const phone8 = (p) => String(p ?? '').replace(/\D/g, '').slice(-8);

/** The ways the same number can be stored on an order (the schema strips spaces only). */
export const phoneVariants = (p) => {
  const n = phone8(p);
  return [n, `+216${n}`, `00216${n}`];
};
