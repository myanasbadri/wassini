import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../lib/api.js';
import { useCart } from '../cart.jsx';
import { addRecentOrder, cacheSettings, getCachedSettings, getCustomer, saveCustomer } from '../lib/storage.js';
import { orderWhatsappUrl } from '../lib/whatsapp.js';
import { errorText } from '../lib/errors.js';
import QtyStepper from '../components/QtyStepper.jsx';
import LocationPicker from '../components/LocationPicker.jsx';
import ProductImage from '../components/ProductImage.jsx';
import { Money, Totals } from '../components/ui.jsx';
import { t } from '../text.js';

// Default delivery time for Ramadan: in 2 hours, rounded to the quarter.
function defaultRequestedFor() {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Cart() {
  const { cart, itemsTotal, setQuantity, clear, getCheckoutKey } = useCart();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(getCachedSettings());
  const [customer, setCustomer] = useState(getCustomer);
  // GPS point for this order only (never saved on the phone: it changes from one order to the next).
  const [location, setLocation] = useState(null);
  const gps = location ? { lat: location.lat, lng: location.lng } : undefined;
  const [requestedFor, setRequestedFor] = useState(defaultRequestedFor);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false);
  const isRamadan = cart.type === 'ramadan';

  useEffect(() => {
    api('/api/settings')
      .then(({ settings: s }) => {
        setSettings(s);
        cacheSettings(s);
      })
      .catch(() => {});
  }, []);

  if (cart.lines.length === 0) {
    return (
      <div className="card space-y-3 text-center">
        <p className="text-lg">{t.cart.empty}</p>
        <Link to="/" className="btn-primary">
          {t.cart.backToShops}
        </Link>
      </div>
    );
  }

  const deliveryFee = settings?.deliveryFees?.[cart.type] ?? 0;
  const target = { type: cart.type, shopId: cart.shopId, shopName: cart.shopName };
  const field = (k) => ({ value: customer[k], onChange: (e) => setCustomer((c) => ({ ...c, [k]: e.target.value })) });

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setOffline(false);
    try {
      const body = {
        type: cart.type,
        ...(isRamadan ? { requestedFor: new Date(requestedFor).toISOString() } : { shopId: cart.shopId }),
        items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        customer: { ...customer, ...(gps && { location: gps }) },
      };
      const { order } = await api('/api/orders', { method: 'POST', body, headers: { 'Idempotency-Key': getCheckoutKey() } });
      saveCustomer(customer);
      addRecentOrder({ code: order.code, trackingToken: order.trackingToken });
      clear();
      navigate(`/track/${order.trackingToken}`, { replace: true });
    } catch (err) {
      setError(err);
      if (err.status === 0 || err.status >= 500) setOffline(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-bold">
        {t.cart.title} <span className="text-lg font-normal text-slate-500">· {cart.shopName}</span>
      </h1>

      <ul className="card space-y-3">
        {cart.lines.map((l) => (
          <li key={l.productId} className="flex flex-wrap items-center gap-3">
            <ProductImage url={l.imageUrl} size={56} />
            <div className="flex-1">
              <p className="font-bold">{l.name}</p>
              <Money value={Math.round(l.price * l.quantity)} className="text-slate-600" />
            </div>
            <QtyStepper unit={l.unit} value={l.quantity} onChange={(q) => setQuantity(target, l, q)} />
          </li>
        ))}
      </ul>

      <section className="card space-y-3">
        <h2 className="text-lg font-bold">{t.cart.yourInfo}</h2>
        <p className="text-sm text-slate-500">{t.cart.guestNote}</p>
        <div>
          <label className="label" htmlFor="name">{t.cart.name}</label>
          <input id="name" className="input" autoComplete="name" required minLength={2} maxLength={60} {...field('name')} />
        </div>
        <div>
          <label className="label" htmlFor="phone">{t.cart.phone}</label>
          <input id="phone" className="input" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" required placeholder="22 123 456" {...field('phone')} />
        </div>
        <LocationPicker value={location} onChange={setLocation} />
        <div>
          <label className="label" htmlFor="address">{t.cart.address}</label>
          <textarea id="address" className="input min-h-24 py-2" required minLength={5} maxLength={200} placeholder={t.cart.addressHint} {...field('address')} />
        </div>
        <div>
          <label className="label" htmlFor="note">{t.cart.note}</label>
          <textarea id="note" className="input min-h-16 py-2" maxLength={300} {...field('note')} />
        </div>
        {isRamadan && (
          <div>
            <label className="label" htmlFor="when">{t.cart.requestedFor}</label>
            <input id="when" className="input" type="datetime-local" dir="ltr" required value={requestedFor} onChange={(e) => setRequestedFor(e.target.value)} />
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <Totals itemsTotal={itemsTotal} deliveryFee={deliveryFee} total={itemsTotal + deliveryFee} estimate={isRamadan} />
        {isRamadan && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{t.cart.estimateNote}</p>}
        <p className="text-slate-600">💵 {t.cart.cash}</p>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-red-800">
          <p className="font-semibold">{errorText(error)}</p>
          {offline && settings?.whatsappNumber && (
            <a
              href={orderWhatsappUrl(settings.whatsappNumber, { shopName: cart.shopName, lines: cart.lines, customer: { ...customer, location: gps }, deliveryFee })}
              target="_blank"
              rel="noreferrer"
              className="btn-green mt-3 w-full"
            >
              {t.cart.whatsappFallback}
            </a>
          )}
        </div>
      )}

      <div className="sticky bottom-0 bg-slate-50 py-3">
        <button disabled={sending} className="btn-big">
          {sending ? t.cart.sending : t.cart.confirm} · <Money value={itemsTotal + deliveryFee} />
        </button>
      </div>
    </form>
  );
}
