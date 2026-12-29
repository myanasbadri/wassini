import { useCallback, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { useAuth } from '../auth.jsx';
import { newOrderAlert, soundReady, unlockSound } from '../lib/alert.js';
import PushPrompt from '../components/PushPrompt.jsx';
import ProductManager from '../components/ProductManager.jsx';
import StaffOrder from '../components/StaffOrder.jsx';
import { ErrorBox, Loading } from '../components/ui.jsx';
import { t } from '../text.js';

export default function ShopDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('orders');
  const [shop, setShop] = useState(null);
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [sound, setSound] = useState(soundReady());
  const seen = useRef(null); // order ids already shown; null before the first load

  const load = useCallback(async () => {
    try {
      const [s, o] = await Promise.all([api('/api/shop/me'), api('/api/shop/orders')]);
      // Beep when an order we have not seen yet arrives (not on the first load).
      const fresh = o.orders.filter((x) => !['delivered', 'cancelled'].includes(x.status) && seen.current && !seen.current.has(x.id));
      if (fresh.length) newOrderAlert();
      seen.current = new Set(o.orders.map((x) => x.id));
      setShop(s.shop);
      setOrders(o.orders);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);
  useLiveRefetch('orders:changed', load);

  if (!user?.shopId) return <p className="card">{t.shopDash.noShop}</p>;
  if (!shop) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;

  const patchShop = async (body) => {
    try {
      setShop((await api('/api/shop/me', { method: 'PATCH', body })).shop);
      setError(null);
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  };
  const tabCls = (k) => `btn flex-1 ${tab === k ? 'bg-brand text-white' : 'bg-white text-slate-700'}`;
  const closedByHours = shop.manualOpen && !shop.isOpen;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{shop.name}</h1>
      <button onClick={() => patchShop({ isOpen: !shop.manualOpen })} className={`btn-big ${shop.manualOpen ? '' : '!bg-slate-500'}`}>
        {shop.manualOpen ? `🟢 ${t.shopDash.isOpen} · ${t.shopDash.closeIt}` : `⚫ ${t.shopDash.isClosed} · ${t.shopDash.openIt}`}
      </button>
      {closedByHours && <p className="rounded-xl bg-amber-50 p-3 font-semibold text-amber-900">🕒 {t.shopDash.closedByHours}</p>}
      <PushPrompt />
      {!sound && (
        <button
          onClick={() => {
            unlockSound();
            setSound(true);
            newOrderAlert();
          }}
          className="btn-outline w-full"
        >
          🔔 {t.shopDash.sound}
        </button>
      )}
      {sound && <p className="text-center text-slate-600">{t.shopDash.soundOn}</p>}
      {error && <ErrorBox error={error} onRetry={load} />}

      <div className="flex gap-2">
        <button onClick={() => setTab('orders')} className={tabCls('orders')}>
          {t.shopDash.orders}
        </button>
        <button onClick={() => setTab('products')} className={tabCls('products')}>
          {t.shopDash.products}
        </button>
        <button onClick={() => setTab('hours')} className={tabCls('hours')}>
          {t.shopDash.hours}
        </button>
      </div>

      {tab === 'orders' && (
        <section className="space-y-3">
          {orders.length === 0 && <p className="text-slate-500">{t.shopDash.noOrders}</p>}
          {orders.map((o) => (
            <StaffOrder key={o.id} order={o} role="shop" onChanged={load} />
          ))}
        </section>
      )}
      {tab === 'products' && (
        <ProductManager listUrl="/api/shop/products" createUrl="/api/shop/products" patchUrl={(id) => `/api/shop/products/${id}`} />
      )}
      {tab === 'hours' && <HoursForm hours={shop.hours} onSave={(hours) => patchShop({ hours })} />}
    </div>
  );
}

/** Opening hours (Tunisian time). Empty = only the manual switch decides. */
export function HoursForm({ hours, onSave }) {
  const [open, setOpen] = useState(hours?.open ?? '08:00');
  const [close, setClose] = useState(hours?.close ?? '20:00');
  const [saved, setSaved] = useState(false);
  const save = async (value) => {
    setSaved(false);
    if (await onSave(value)) setSaved(true);
  };
  return (
    <form
      className="card space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save({ open, close });
      }}
    >
      <p className="text-slate-600">{t.shopDash.hoursHelp}</p>
      {!hours && <p className="font-semibold">{t.shopDash.noHours}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="opens">{t.shopDash.opens}</label>
          <input id="opens" className="input" type="time" dir="ltr" required value={open} onChange={(e) => setOpen(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="closes">{t.shopDash.closes}</label>
          <input id="closes" className="input" type="time" dir="ltr" required value={close} onChange={(e) => setClose(e.target.value)} />
        </div>
      </div>
      {saved && <p className="font-semibold text-green-700">{t.saved} ✓</p>}
      <button className="btn-big">{t.save}</button>
      {hours && (
        <button type="button" onClick={() => save(null)} className="btn-outline w-full">
          {t.shopDash.removeHours}
        </button>
      )}
    </form>
  );
}
