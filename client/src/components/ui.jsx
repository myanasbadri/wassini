import { t } from '../text.js';
import { errorText } from '../lib/errors.js';
import { formatMillimes } from '../lib/money.js';
import { formatQty, optionsText } from '../lib/format.js';

export const Loading = () => <p className="p-6 text-center text-slate-500">{t.loading}</p>;

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-red-800">
      <p className="font-semibold">{typeof error === 'string' ? error : errorText(error)}</p>
      {onRetry && (
        <button onClick={onRetry} className="btn-outline mt-3">
          {t.retry}
        </button>
      )}
    </div>
  );
}

export function Toggle({ checked, onChange, labelOn, labelOff, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`btn min-h-12 ${checked ? 'bg-green-600 text-white' : 'bg-slate-200 text-slate-700'}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full ${checked ? 'bg-white' : 'bg-slate-500'}`} />
      {checked ? labelOn : labelOff}
    </button>
  );
}

export const Money = ({ value, className = '' }) => (
  <span dir="ltr" className={`whitespace-nowrap ${className}`}>
    {formatMillimes(value)}
  </span>
);

/** Items with quantities and line totals. */
export function ItemsList({ items }) {
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((i, idx) => (
        <li key={idx} className="flex items-center justify-between gap-3 py-2">
          <span>
            {i.name} <span className="text-slate-500">{formatQty(i.quantity, i.unit)}</span>
            {i.options?.length > 0 && <span className="block text-sm font-semibold text-slate-700">{optionsText(i.options)}</span>}
          </span>
          <Money value={Math.round(i.unitPrice * i.quantity)} />
        </li>
      ))}
    </ul>
  );
}

/** errand: the items line is "what the driver buys", priced later. */
export function Totals({ itemsTotal, deliveryFee, total, estimate, discount = 0, errand = false }) {
  return (
    <dl className="space-y-1">
      <div className="flex justify-between">
        <dt>
          {errand ? t.cart.errandPrice : t.cart.products}
          {estimate && <span className="badge ms-2 bg-amber-100 text-amber-800">{errand ? t.cart.errandPriceLater : t.cart.estimate}</span>}
        </dt>
        <dd>
          <Money value={itemsTotal} />
        </dd>
      </div>
      <div className="flex justify-between">
        <dt>{t.cart.delivery}</dt>
        <dd>
          <Money value={deliveryFee} />
        </dd>
      </div>
      {discount > 0 && (
        <div className="flex justify-between text-green-700">
          <dt>{t.cart.discount}</dt>
          <dd>
            <Money value={-discount} />
          </dd>
        </div>
      )}
      <div className="flex justify-between border-t border-slate-200 pt-2 text-xl font-bold">
        <dt>{t.cart.total}</dt>
        <dd>
          <Money value={total} />
        </dd>
      </div>
    </dl>
  );
}

const STATUS_COLORS = {
  pending: 'bg-amber-100 text-amber-800',
  accepted: 'bg-sky-100 text-sky-800',
  preparing: 'bg-indigo-100 text-indigo-800',
  ready: 'bg-violet-100 text-violet-800',
  on_the_way: 'bg-teal-100 text-teal-800',
  delivered: 'bg-green-100 text-green-800',
  cancelled: 'bg-slate-200 text-slate-700',
};
export const StatusBadge = ({ status }) => <span className={`badge ${STATUS_COLORS[status]}`}>{t.status[status]}</span>;
