import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronRight, Banknote, Bike } from 'lucide-react';
import { api } from '../lib/api.js';
import { useCart } from '../cart.jsx';
import { addRecentOrder, cacheSettings, getCachedSettings, getCustomer, saveCustomer } from '../lib/storage.js';
import { orderWhatsappUrl } from '../lib/whatsapp.js';
import { errorText } from '../lib/errors.js';
import MiniStepper from '../components/client/MiniStepper.jsx';
import Photo from '../components/client/Photo.jsx';
import LocationPicker from '../components/LocationPicker.jsx';
import { Money, Totals } from '../components/ui.jsx';
import { promoDiscount } from '../lib/promo.js';
import { formatMillimes } from '../lib/money.js';
import { optionsText } from '../lib/format.js';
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
      <main className="mx-auto flex max-w-[640px] flex-col items-center gap-(--space-16) px-(--space-20) py-(--space-32) text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-(--tint) text-(--brand)">
          <Bike size={36} strokeWidth={1.75} aria-hidden />
        </span>
        <p className="type-title">{t.cart.empty}</p>
        <Link to="/" className="c-btn focus-ring">
          {t.cart.backToShops}
        </Link>
      </main>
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
        ...(isErrand ? { request: cart.request } : {
              items: cart.lines.map((l) => ({
                productId: l.productId,
                quantity: l.quantity,
                options: (l.options ?? []).map((o) => ({ groupId: o.groupId, choiceId: o.choiceId })),
              })),
            }),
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
    <form onSubmit={submit} className="mx-auto flex max-w-[640px] flex-col gap-(--space-16) px-(--space-20) pt-(--space-20)">
      <header className="flex items-center gap-(--space-12)">
        <Link
          to={cart.type === 'shop' && cart.shopId ? `/shops/${cart.shopId}` : '/'}
          aria-label={t.back}
          className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-full bg-(--surface) text-(--ink) shadow-(--shadow-soft)"
        >
          <ChevronRight size={22} strokeWidth={2} aria-hidden />
        </Link>
        <div className="flex min-w-0 flex-col">
          <h1 className="type-title">{isErrand ? t.cart.errandTitle : t.cart.title}</h1>
          {!isErrand && <p className="type-caption truncate text-(--muted)">{cart.shopName}</p>}
        </div>
      </header>

      {isErrand ? (
        <section className="c-card flex flex-col gap-(--space-12) shadow-(--shadow-soft)">
          <label className="c-label" htmlFor="request">{t.cart.errandLabel}</label>
          <textarea
            id="request"
            className="c-input min-h-32"
            required
            minLength={5}
            maxLength={500}
            placeholder={t.cart.errandHint}
            value={cart.request}
            onChange={(e) => setRequest(e.target.value)}
          />
          <p className="type-caption rounded-(--radius-control) bg-(--tint) p-(--space-12)">{t.cart.errandNote}</p>
        </section>
      ) : (
      <ul className="c-card flex flex-col divide-y divide-(--line) py-(--space-4) shadow-(--shadow-soft)">
        {cart.lines.map((l) => (
          <li key={l.key ?? l.productId} className="flex items-center gap-(--space-12) py-(--space-12)">
            <span className="block size-14 shrink-0 overflow-hidden rounded-(--radius-control)">
              <Photo url={l.imageUrl} width={56} height={56} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="type-heading">{l.name}</p>
              {l.options?.length > 0 && <p className="type-caption text-(--muted)">{optionsText(l.options)}</p>}
              <Money value={Math.round(l.price * l.quantity)} className="type-label text-(--brand)" />
            </div>
            <MiniStepper unit={l.unit} value={l.quantity} onChange={(q) => setQuantity(target, l, q)} />
          </li>
        ))}
      </ul>
      )}

      <section className="c-card flex flex-col gap-(--space-16) shadow-(--shadow-soft)">
        <div>
          <h2 className="type-heading">{t.cart.yourInfo}</h2>
          <p className="type-caption text-(--muted)">{t.cart.guestNote}</p>
        </div>
        <div>
          <label className="c-label" htmlFor="name">{t.cart.name}</label>
          <input id="name" className="c-input" autoComplete="name" required minLength={2} maxLength={60} {...field('name')} />
        </div>
        <div>
          <label className="c-label" htmlFor="phone">{t.cart.phone}</label>
          <input id="phone" className="c-input" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" required placeholder="22 123 456" {...field('phone')} />
        </div>
        <LocationPicker value={location} onChange={setLocation} />
        <div>
          <label className="c-label" htmlFor="address">{t.cart.address}</label>
          <textarea id="address" className="c-input min-h-24" required minLength={5} maxLength={200} placeholder={t.cart.addressHint} {...field('address')} />
        </div>
        <div>
          <label className="c-label" htmlFor="note">{t.cart.note}</label>
          <textarea id="note" className="c-input min-h-16" maxLength={300} {...field('note')} />
        </div>
        {isRamadan && (
          <div>
            <label className="c-label" htmlFor="when">{t.cart.requestedFor}</label>
            <input id="when" className="c-input" type="datetime-local" dir="ltr" required value={requestedFor} onChange={(e) => setRequestedFor(e.target.value)} />
          </div>
        )}
      </section>

      <section className="c-card flex flex-col gap-(--space-16) shadow-(--shadow-soft)">
        <div className="flex flex-col gap-(--space-8)">
          <label className="c-label" htmlFor="promo">{t.cart.promo}</label>
          {promo ? (
            <div className="flex flex-wrap items-center gap-(--space-8) rounded-(--radius-control) bg-(--tint) p-(--space-12) text-(--brand)">
              <p className="type-label min-w-48 flex-1" role="status">
                {t.cart.promoApplied.replace('{code}', promo.code)}
                {promo.kind === 'free_delivery' && ` · ${t.cart.promoFreeDelivery}`}
                {discount === 0 && promo.minItemsTotal > 0 && (
                  <span className="block font-normal">{t.cart.promoMin.replace('{amount}', formatMillimes(promo.minItemsTotal))}</span>
                )}
              </p>
              <button type="button" onClick={() => setPromo(null)} className="c-btn-ghost focus-ring shrink-0">
                {t.cart.promoRemove}
              </button>
            </div>
          ) : (
            <div className="flex gap-(--space-8)">
              <input
                id="promo"
                className="c-input uppercase"
                dir="ltr"
                maxLength={20}
                autoComplete="off"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), applyPromo())}
              />
              <button type="button" onClick={applyPromo} disabled={!promoInput.trim()} className="c-btn-ghost focus-ring shrink-0">
                {t.cart.promoApply}
              </button>
            </div>
          )}
          {promoError && <p className="type-label text-(--danger)">{promoError}</p>}
        </div>
        <Totals itemsTotal={itemsTotal} deliveryFee={deliveryFee} discount={discount} total={total} estimate={isRamadan || isErrand} errand={isErrand} />
        {isRamadan && <p className="type-caption rounded-(--radius-control) bg-(--accent)/40 p-(--space-12)">{t.cart.estimateNote}</p>}
        {cart.type === 'shop' && settings?.etaMinutes && (
          <p className="type-label flex items-center gap-(--space-8) text-(--muted)">
            <Bike size={18} strokeWidth={1.75} className="text-(--sky)" aria-hidden />
            {t.cart.eta.replace('{m}', settings.etaMinutes)}
          </p>
        )}
        <p className="type-label flex items-center gap-(--space-8) text-(--muted)">
          <Banknote size={18} strokeWidth={1.75} className="text-(--sky)" aria-hidden />
          {t.cart.cash}
        </p>
      </section>

      {error && (
        <div role="alert" className="rounded-(--radius-card) bg-(--danger-tint) p-(--space-16) text-(--danger)">
          <p className="type-label">{errorText(error)}</p>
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

      <div className="sticky bottom-0 -mx-(--space-20) rounded-t-(--radius-sheet) bg-(--surface) px-(--space-20) pt-(--space-16) pb-[max(var(--space-16),env(safe-area-inset-bottom))] shadow-(--shadow-float)">
        <div className="mb-(--space-12) flex items-center justify-between">
          <span className="type-heading">{t.cart.total}</span>
          <Money value={total} className="type-title text-(--brand)" />
        </div>
        <button disabled={sending} className="c-btn focus-ring w-full">
          {sending ? t.cart.sending : t.cart.confirm}
        </button>
      </div>
    </form>
  );
}
