import { Minus, Plus, Trash2 } from 'lucide-react';
import { formatQty, maxQty, qtyStep } from '../../lib/format.js';
import { t } from '../../text.js';

/** Small − qty + control for cart lines. Going below one step removes the line (trash icon). */
export default function MiniStepper({ unit, value, onChange }) {
  const step = qtyStep(unit);
  const max = maxQty(unit);
  const set = (v) => onChange(Math.max(0, Math.min(max, Math.round(v / step) * step)));
  const last = value <= step;
  return (
    <div className="flex shrink-0 items-center gap-(--space-8)">
      <button
        type="button"
        onClick={() => set(value - step)}
        aria-label={last ? t.cart.remove : t.client.sheet.less}
        className={`focus-ring flex size-10 items-center justify-center rounded-full border border-(--line) ${last ? 'text-(--danger)' : 'text-(--ink)'}`}
      >
        {last ? <Trash2 size={18} strokeWidth={2} aria-hidden /> : <Minus size={18} strokeWidth={2} aria-hidden />}
      </button>
      <span className="type-heading min-w-8 text-center">{unit === 'kg' ? formatQty(value, unit) : value}</span>
      <button
        type="button"
        onClick={() => set(value + step)}
        disabled={value >= max}
        aria-label={t.client.sheet.more}
        className="focus-ring flex size-10 items-center justify-center rounded-full bg-(--sky) text-(--onbrand) disabled:opacity-40"
      >
        <Plus size={18} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}
