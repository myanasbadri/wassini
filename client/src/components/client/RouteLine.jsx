import { House, Motorbike, Store } from 'lucide-react';
import { bikePosition } from '../../lib/orderProgress.js';

const TONES = {
  // On the accent card (home).
  accent: { icon: 'text-(--ink)', line: 'border-(--ink)/60', bike: 'bg-(--brand) text-(--accent)' },
  // On the brand card (tracking).
  brand: { icon: 'text-(--onbrand)', line: 'border-(--onbrand)/70', bike: 'bg-(--accent) text-(--brand)' },
};

/** Shop (start) → dashed line → house (end). The motorbike faces the house. */
export default function RouteLine({ status, tone = 'accent' }) {
  const pos = bikePosition(status);
  if (pos === null) return null;
  const c = TONES[tone];
  return (
    <div className="flex h-[32px] w-full items-center gap-(--space-8)" aria-hidden>
      <Store size={24} strokeWidth={1.75} className={`shrink-0 ${c.icon}`} />
      <div className="relative h-[32px] flex-1">
        <span className={`absolute inset-x-0 top-1/2 border-t-2 border-dashed ${c.line}`} />
        <span
          className={`absolute top-0 flex size-[32px] items-center justify-center rounded-(--radius-pill) transition-[inset-inline-start] duration-700 ${c.bike} ${status === 'pending' ? 'opacity-50' : ''}`}
          style={{ insetInlineStart: `calc((100% - 32px) * ${pos / 100})` }}
        >
          {/* lucide draws the motorbike facing right: mirror it so it faces left, toward the house. */}
          <Motorbike size={20} strokeWidth={2} className="-scale-x-100" />
        </span>
      </div>
      <House size={24} strokeWidth={1.75} className={`shrink-0 ${c.icon}`} />
    </div>
  );
}
