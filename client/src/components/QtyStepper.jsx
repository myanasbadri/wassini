import { formatQty, qtyStep, maxQty } from '../lib/format.js';
import { t } from '../text.js';

/** Big +/− buttons. Pieces step by 1, kilos by 250 g. */
export default function QtyStepper({ unit, value, onChange, disabled }) {
  const step = qtyStep(unit);
  const max = maxQty(unit);
  const set = (v) => onChange(Math.max(0, Math.min(max, Math.round(v / step) * step)));
  if (!value) {
    return (
      <button type="button" disabled={disabled} onClick={() => set(unit === 'kg' ? 1 : 1)} className="btn-primary min-w-24">
        {t.shop.add}
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2" dir="ltr">
      <button type="button" aria-label="-" onClick={() => set(value - step)} className="btn-outline h-12 w-12 px-0 text-2xl">
        −
      </button>
      <span className="min-w-16 text-center font-bold" dir="rtl">
        {unit === 'kg' ? formatQty(value, unit) : value}
      </span>
      <button type="button" aria-label="+" disabled={value >= max} onClick={() => set(value + step)} className="btn-outline h-12 w-12 px-0 text-2xl">
        +
      </button>
    </div>
  );
}
