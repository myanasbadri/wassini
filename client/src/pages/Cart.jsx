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
import { promoDiscount } from '../lib/promo.js';
import { formatMillimes } from '../lib/money.js';
import { t } from '../text.js';

// Default delivery time for Ramadan: in 2 hours, rounded to the quarter.
function defaultRequestedFor() {
  const d = new Date(Date.now() + 2 * 3600 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Cart() {
  const { cart, itemsTotal, isEmpty, setQuantity, setRequest, clear, getCheckoutKey } = useCart();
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
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState(null);
  const [promoError, setPromoError] = useState('');
  const isRamadan = cart.type === 'ramadan';
  const isErrand = cart.type === 'errand';

  useEffect(() => {
    api('/api/settings')
      .then(({ settings: s }) => {
        setSettings(s);
        cacheSettings(s);
      })
      .catch(() => {});
  }, []);

  if (isEmpty) {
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
  const discount = promoDiscount(promo, { itemsTotal, deliveryFee });
  const total = itemsTotal + deliveryFee - discount;

  const applyPromo = async () => {
    setPromoError('');
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    try {
      const phone = customer.phone.trim();
      const { promo: p } = await api('/api/promos/check', { method: 'POST', body: { code, ...(phone.replace(/\D/g, '').length >= 8 && { phone }) } });
      setPromo(p);
    } catch (err) {
      setPromo(null);
      setPromoError(errorText(err));
    }
  };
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
        ...(isRamadan && { requestedFor: new Date(requestedFor).toISOString() }),
        ...(cart.type === 'shop' && { shopId: cart.shopId }),
        ...(isErrand ? { request: cart.request } : { items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })) }),
        customer: { ...customer, ...(gps && { location: gps }) },
        ...(promo && { promoCode: promo.code }),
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
        {isErrand ? t.cart.errandTitle : t.cart.title}
        {!isErrand && <span className="text-lg font-normal text-slate-500"> · {cart.shopName}</span>}
      </h1>

      {isErrand ? (
        <section className="card space-y-3">
          <label className="label" htmlFor="request">{t.cart.errandLabel}</label>
          <textarea
            id="request"
            className="input min-h-32 py-2"
            required
            minLength={5}
            maxLength={500}
            placeholder={t.cart.errandHint}
            value={cart.request}
            onChange={(e) => setRequest(e.target.value)}
          />
          <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{t.cart.errandNote}</p>
        </section>
      ) : (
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
      )}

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
        <div className="space-y-2">
          <label className="label" htmlFor="promo">{t.cart.promo}</label>
          {promo ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-green-50 p-3 text-green-800">
              <p className="min-w-48 flex-1 font-semibold" role="status">
                {t.cart.promoApplied.replace('{code}', promo.code)}
                {promo.kind === 'free_delivery' && ` · ${t.cart.promoFreeDelivery}`}
                {discount === 0 && promo.minItemsTotal > 0 && (
                  <span className="block font-normal">{t.cart.promoMin.replace('{amount}', formatMillimes(promo.minItemsTotal))}</span>
                )}
              </p>
              <button type="button" onClick={() => setPromo(null)} className="btn-outline min-h-11 shrink-0 text-base">
                {t.cart.promoRemove}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="promo"
                className="input uppercase"
                dir="ltr"
                maxLength={20}
                autoComplete="off"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyPromo())}
              />
              <button type="button" onClick={applyPromo} disabled={!promoInput.trim()} className="btn-outline shrink-0">
                {t.cart.promoApply}
              </button>
            </div>
          )}
          {promoError && <p className="font-semibold text-red-700">{promoError}</p>}
        </div>
        <Totals itemsTotal={itemsTotal} deliveryFee={deliveryFee} discount={discount} total={total} estimate={isRamadan || isErrand} errand={isErrand} />
        {isRamadan && <p className="rounded-xl bg-amber-50 p-3 text-amber-900">{t.cart.estimateNote}</p>}
        {cart.type === 'shop' && settings?.etaMinutes && <p className="text-slate-600">🛵 {t.cart.eta.replace('{m}', settings.etaMinutes)}</p>}
        <p className="text-slate-600">💵 {t.cart.cash}</p>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-red-800">
          <p className="font-semibold">{errorText(error)}</p>
          {offline && settings?.whatsappNumber && (
            <a
              href={orderWhatsappUrl(settings.whatsappNumber, {
                shopName: cart.shopName,
                lines: cart.lines,
                customer: { ...customer, location: gps },
                deliveryFee: deliveryFee - discount,
                request: isErrand ? cart.request : '',
                promoCode: promo?.code,
              })}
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
          {sending ? t.cart.sending : t.cart.confirm} · <Money value={total} />
        </button>
      </div>
    </form>
  );
}
