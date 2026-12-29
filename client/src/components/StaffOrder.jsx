import { useState } from 'react';
import { api } from '../lib/api.js';
import { errorText } from '../lib/errors.js';
import { formatDateTime, formatTime, mapsUrl, minutesSince, telUrl } from '../lib/format.js';
import { parseDinars } from '../lib/money.js';
import CancelForm from './CancelForm.jsx';
import { ItemsList, Money, StatusBadge, Totals } from './ui.jsx';
import { t } from '../text.js';

const NEXT = { pending: 'accepted', accepted: 'preparing', preparing: 'ready', ready: 'on_the_way', on_the_way: 'delivered' };
const SHOP_STEPS = ['preparing', 'ready'];

/**
 * One order card for staff. `role` decides which actions show (the server checks again).
 * onChanged(order) is called after a successful change.
 */
export default function StaffOrder({ order, role, onChanged, livreurs }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [price, setPrice] = useState('');
  const [assignTo, setAssignTo] = useState('');

  const call = async (path, body) => {
    setBusy(true);
    setError(null);
    try {
      const d = await api(`/api/orders/${order.id}/${path}`, { method: 'PATCH', body });
      onChanged?.(d.order);
    } catch (err) {
      setError(err);
      if (err.status === 409) onChanged?.(null);
    } finally {
      setBusy(false);
    }
  };

  const next = NEXT[order.status];
  const isRamadan = order.type === 'ramadan';
  const needsPrice = isRamadan && order.status === 'accepted' && order.priceStatus !== 'approved';
  const canNext =
    next &&
    (role === 'admin'
      ? next !== 'accepted' || assignTo
      : role === 'shop'
        ? SHOP_STEPS.includes(next)
        : next !== 'preparing' || !needsPrice);
  const canCancel =
    order.status !== 'delivered' &&
    order.status !== 'cancelled' &&
    (role !== 'shop' || ['pending', 'accepted', 'preparing'].includes(order.status));
  const isActive = !['delivered', 'cancelled'].includes(order.status);

  return (
    <article className={`card space-y-3 ${order.isLate ? 'border-2 border-amber-400' : ''}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold tracking-wider" dir="ltr">
            {order.code}
          </span>
          <StatusBadge status={order.status} />
          {isRamadan && <span className="badge bg-amber-100 text-amber-800">{t.livreur.ramadan}</span>}
          {order.isLate && <span className="badge bg-amber-400 text-amber-950">{t.livreur.late}</span>}
        </div>
        <span className="text-sm text-slate-500">
          {formatTime(order.createdAt)} · {minutesSince(order.createdAt)} min
        </span>
      </header>

      {order.shop && (
        <p className="font-semibold">
          🏪 {order.shop.name} {order.shop.address && <span className="font-normal text-slate-500">· {order.shop.address}</span>}
        </p>
      )}
      {order.requestedFor && <p>🕒 {formatDateTime(order.requestedFor)}</p>}

      <div>
        <p className="font-semibold">👤 {order.customer.name}</p>
        {order.customer.address && <p>📍 {order.customer.address}</p>}
        {order.customer.note && <p className="rounded-xl bg-slate-100 p-2">📝 {order.customer.note}</p>}
      </div>

      {role !== 'shop' && isActive && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {order.customer.phone && (
            <a href={telUrl(order.customer.phone)} className="btn-green">
              📞 {t.livreur.callClient}
            </a>
          )}
          {order.shop?.phone && (
            <a href={telUrl(order.shop.phone)} className="btn-outline">
              📞 {t.livreur.callShop}
            </a>
          )}
          {(order.customer.address || order.customer.location) && (
            <a href={mapsUrl(order.customer.address, order.customer.location)} target="_blank" rel="noreferrer" className="btn-outline">
              🗺️ {order.customer.location ? t.livreur.mapsGps : t.livreur.maps}
            </a>
          )}
        </div>
      )}

      <details open={role === 'shop' || order.status === 'pending'}>
        <summary className="cursor-pointer font-semibold">
          {t.track.items} ({order.items.length}) · <Money value={order.total} />
        </summary>
        <ItemsList items={order.items} />
        <Totals
          itemsTotal={order.itemsTotal}
          deliveryFee={order.deliveryFee}
          total={order.total}
          estimate={isRamadan && order.priceStatus !== 'approved'}
        />
      </details>

      {role === 'livreur' && isActive && order.status !== 'pending' && (
        <p className="text-lg">
          💵 {t.livreur.collect}: <Money value={order.total} className="font-bold" />
        </p>
      )}

      {/* Ramadan: the driver enters the real price, then waits for the client. */}
      {needsPrice && role !== 'shop' && (
        <div className="space-y-2 rounded-2xl bg-amber-50 p-3">
          {order.priceStatus === 'awaiting_approval' && <p className="font-semibold">{t.livreur.waitingApproval}</p>}
          <label className="label">{t.livreur.enterPrice}</label>
          <div className="flex gap-2">
            <input className="input" inputMode="decimal" dir="ltr" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="25,400" />
            <button
              disabled={busy || parseDinars(price) === null}
              onClick={() => call('price', { itemsTotal: parseDinars(price) })}
              className="btn-primary shrink-0"
            >
              {t.livreur.sendPrice}
            </button>
          </div>
        </div>
      )}

      {role === 'admin' && order.status === 'pending' && (
        <select className="input" value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
          <option value="">{t.admin.chooseLivreur}</option>
          {(livreurs ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.name} {l.phone}
            </option>
          ))}
        </select>
      )}

      {canNext && (
        <button
          disabled={busy}
          onClick={() => call('status', { status: next, ...(role === 'admin' && next === 'accepted' ? { livreurId: assignTo } : {}) })}
          className="btn-big"
        >
          {role === 'admin' && next === 'accepted' ? t.admin.assign : t.nextAction[next]}
        </button>
      )}
      {role === 'shop' && order.status === 'pending' && <p className="text-slate-500">{t.shopDash.waitingDriver}</p>}

      {error && <p className="font-semibold text-red-700">{errorText(error)}</p>}
      {canCancel && role !== 'livreur' && <CancelForm busy={busy} onCancel={(reason) => call('status', { status: 'cancelled', reason })} />}
      {canCancel && role === 'livreur' && order.status !== 'pending' && (
        <CancelForm busy={busy} onCancel={(reason) => call('status', { status: 'cancelled', reason })} />
      )}
    </article>
  );
}
