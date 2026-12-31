import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import Photo from './Photo.jsx';
import { Money } from '../ui.jsx';
import { formatQty, maxQty, qtyStep } from '../../lib/format.js';
import { lineTotal } from '../../lib/money.js';
import { t } from '../../text.js';

/**
 * Bottom sheet for one product: photo, price, options, quantity and total, then "add to cart".
 * inCart: the quantity already in the cart (0 if none).
 * Without options, onSave(q) sets that quantity (0 removes). With options, onAdd(q, options) adds a line
 * (the same options again add to it); options are { groupId, choiceId, group, choice, extra }.
 */
export default function ProductSheet({ product, shopName, shopOpen, inCart, onSave, onAdd, onClose, Icon }) {
  const groups = product.optionGroups ?? [];
  const hasOptions = groups.length > 0;
  const titleId = useId();
  const closeRef = useRef(null);
  const step = qtyStep(product.unit);
  const max = maxQty(product.unit);
  const [qty, setQty] = useState(hasOptions ? 1 : inCart || 1);
  const [picked, setPicked] = useState({}); // groupId -> choiceId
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

  const options = groups.flatMap((g) => {
    const c = g.choices.find((x) => x.id === picked[g.id]);
    return c ? [{ groupId: g.id, choiceId: c.id, group: g.name, choice: c.name, extra: c.extra }] : [];
  });
  const unitPrice = product.price + options.reduce((sum, o) => sum + o.extra, 0);
  const missing = groups.find((g) => g.required && !picked[g.id]);
  const label = missing
    ? t.client.sheet.choose.replace('{group}', missing.name)
    : hasOptions || !inCart
      ? t.client.sheet.addToCart
      : t.client.sheet.update;
  const submit = () => (hasOptions ? onAdd(qty, options) : onSave(qty));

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

          {groups.map((g) => (
            <OptionGroup
              key={g.id}
              group={g}
              value={picked[g.id]}
              disabled={!canOrder}
              onChange={(choiceId) => setPicked((p) => ({ ...p, [g.id]: choiceId }))}
            />
          ))}

          {!canOrder && (
            <p role="status" className="type-label rounded-(--radius-control) bg-(--danger-tint) p-(--space-12) text-(--danger)">
              {product.isAvailable ? t.client.sheet.closed : t.client.sheet.unavailable}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-(--space-12) border-t border-(--line) px-(--space-20) pt-(--space-16) pb-[max(var(--space-16),env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <span className="type-heading">{t.client.sheet.total}</span>
            <Money value={lineTotal(unitPrice, qty)} className="type-title text-(--brand)" />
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
            <button type="button" disabled={!canOrder || Boolean(missing)} onClick={submit} className="c-btn focus-ring min-w-0 flex-1">
              {label}
            </button>
          </div>
          {inCart > 0 && !hasOptions && (
            <button type="button" onClick={() => onSave(0)} className="type-label focus-ring self-center text-(--danger) underline">
              {t.client.sheet.remove}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const SHOWN = 4;

/** One "choose one" group as radio buttons. An optional group can be cleared by tapping its choice again. */
function OptionGroup({ group, value, disabled, onChange }) {
  const name = useId();
  const [all, setAll] = useState(group.choices.length <= SHOWN + 1);
  // Keep a chosen choice visible even when the list is folded.
  const shown = all ? group.choices : group.choices.filter((c, i) => i < SHOWN || c.id === value);
  const hidden = group.choices.length - shown.length;

  return (
    <fieldset className="flex flex-col gap-(--space-4) rounded-(--radius-card) border border-(--line) p-(--space-16)">
      <legend className="sr-only">{group.name}</legend>
      <div className="flex items-start justify-between gap-(--space-12)">
        <div className="flex flex-col">
          <span className="type-heading" aria-hidden>
            {group.name}
          </span>
          <span className="type-caption text-(--brand)">{t.client.sheet.chooseOne}</span>
        </div>
        <span
          className={`type-caption shrink-0 rounded-(--radius-pill) px-(--space-8) py-(--space-4) ${
            group.required ? 'bg-(--danger-tint) text-(--danger)' : 'bg-(--tint) text-(--brand)'
          }`}
        >
          {group.required ? t.client.sheet.required : t.client.sheet.optional}
        </span>
      </div>
      <ul className="flex flex-col">
        {shown.map((c) => {
          const checked = value === c.id;
          return (
            <li key={c.id}>
              <label className={`flex min-h-12 cursor-pointer items-center gap-(--space-12) ${disabled ? 'opacity-50' : ''}`}>
                <input
                  type="radio"
                  name={name}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onChange(c.id)}
                  onClick={() => checked && !group.required && onChange(undefined)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--sky) ${
                    checked ? 'border-(--sky)' : 'border-(--muted)'
                  }`}
                >
                  {checked && <span className="size-3 rounded-full bg-(--sky)" />}
                </span>
                <span className={`type-body min-w-0 flex-1 ${checked ? 'font-medium text-(--ink)' : 'text-(--muted)'}`}>{c.name}</span>
                <span className="type-caption shrink-0 text-(--muted)" dir="ltr">
                  {c.extra > 0 ? <>+<Money value={c.extra} /></> : null}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="type-label focus-ring flex min-h-11 items-center gap-(--space-4) self-start text-(--brand)"
        >
          <ChevronDown size={18} strokeWidth={2} aria-hidden />
          {t.client.sheet.moreChoices.replace('{n}', hidden)}
        </button>
      )}
    </fieldset>
  );
}
