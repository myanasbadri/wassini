import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import Photo from './Photo.jsx';
import { Money } from '../ui.jsx';
import { formatQty, maxQty, qtyStep } from '../../lib/format.js';
import { lineTotal } from '../../lib/money.js';
import { t } from '../../text.js';

/**
 * Bottom sheet for one product: photo, price, quantity and total, then "add to cart".
 * inCart: the quantity already in the cart (0 if none). onSave(q) sets it (0 removes).
 */
export default function ProductSheet({ product, shopName, shopOpen, inCart, onSave, onClose, Icon }) {
  const titleId = useId();
  const closeRef = useRef(null);
  const step = qtyStep(product.unit);
  const max = maxQty(product.unit);
  const [qty, setQty] = useState(inCart || (product.unit === 'kg' ? 1 : 1));
  const canOrder = shopOpen && product.isAvailable;

  // Focus the close button, close on Escape, keep the page behind from scrolling, give focus back on close.
  useEffect(() => {
    const before = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [onClose]);

  const set = (v) => setQty(Math.max(step, Math.min(max, Math.round(v / step) * step)));
  const shown = product.unit === 'kg' ? formatQty(qty, 'kg') : qty;
  const label = !inCart ? t.client.sheet.addToCart : t.client.sheet.update;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <button type="button" tabIndex={-1} aria-hidden onClick={onClose} className="sheet-backdrop absolute inset-0 bg-(--ink)/40" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet-panel relative flex max-h-[90dvh] w-full max-w-[640px] flex-col rounded-t-(--radius-sheet) bg-(--surface) shadow-(--shadow-float)"
      >
        <div className="flex flex-col gap-(--space-16) overflow-y-auto p-(--space-20)">
          <div className="flex justify-end">
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label={t.client.sheet.close}
              className="focus-ring flex size-10 items-center justify-center rounded-full border border-(--line) text-(--ink)"
            >
              <X size={20} strokeWidth={2} aria-hidden />
            </button>
          </div>

          <div className="flex items-start gap-(--space-16)">
            <span className="block size-32 shrink-0 overflow-hidden rounded-(--radius-card)">
              <Photo url={product.imageUrl} width={128} height={128} Icon={Icon} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-(--space-4)">
              <h2 id={titleId} className="type-title">
                {product.name}
              </h2>
              <p className="type-label text-(--brand)">{shopName}</p>
              <p className="type-heading">
                <Money value={product.price} />
                {product.unit === 'kg' && <span className="type-caption text-(--muted)"> / {t.shop.perKg}</span>}
              </p>
              {inCart > 0 && (
                <p className="type-caption text-(--muted)">
                  {t.client.sheet.inCart}: {product.unit === 'kg' ? formatQty(inCart, 'kg') : inCart}
                </p>
              )}
            </div>
          </div>

          {!canOrder && (
            <p role="status" className="type-label rounded-(--radius-control) bg-(--danger-tint) p-(--space-12) text-(--danger)">
              {product.isAvailable ? t.client.sheet.closed : t.client.sheet.unavailable}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-(--space-12) border-t border-(--line) px-(--space-20) pt-(--space-16) pb-[max(var(--space-16),env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <span className="type-heading">{t.client.sheet.total}</span>
            <Money value={lineTotal(product.price, qty)} className="type-title text-(--brand)" />
          </div>
          <div className="flex items-center gap-(--space-12)">
            <div className="flex shrink-0 items-center gap-(--space-8)">
              <button
                type="button"
                onClick={() => set(qty - step)}
                disabled={!canOrder || qty <= step}
                aria-label={t.client.sheet.less}
                className="focus-ring flex size-11 items-center justify-center rounded-full border border-(--line) text-(--ink) disabled:opacity-40"
              >
                <Minus size={20} strokeWidth={2} aria-hidden />
              </button>
              <span className="type-heading min-w-14 text-center" aria-live="polite">
                {shown}
              </span>
              <button
                type="button"
                onClick={() => set(qty + step)}
                disabled={!canOrder || qty >= max}
                aria-label={t.client.sheet.more}
                className="focus-ring flex size-11 items-center justify-center rounded-full bg-(--sky) text-(--onbrand) disabled:opacity-40"
              >
                <Plus size={20} strokeWidth={2} aria-hidden />
              </button>
            </div>
            <button type="button" disabled={!canOrder} onClick={() => onSave(qty)} className="c-btn focus-ring flex-1">
              {label}
            </button>
          </div>
          {inCart > 0 && (
            <button type="button" onClick={() => onSave(0)} className="type-label focus-ring self-center text-(--danger) underline">
              {t.client.sheet.remove}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
