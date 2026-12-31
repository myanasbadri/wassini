import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { errorText } from '../lib/errors.js';
import { formatMillimes, millimesToInput, parseDinars } from '../lib/money.js';
import { formatDateTime } from '../lib/format.js';
import PushPrompt from '../components/PushPrompt.jsx';
import ProductManager from '../components/ProductManager.jsx';
import StaffOrder from '../components/StaffOrder.jsx';
import { ErrorBox, Loading, Money, Toggle } from '../components/ui.jsx';
import { t } from '../text.js';

const TABS = ['orders', 'late', 'shops', 'users', 'cash', 'promos', 'blocked', 'settings', 'totals'];
const STATUSES = ['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered', 'cancelled'];

export default function Admin() {
  const [tab, setTab] = useState('orders');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t.admin.title}</h1>
      <PushPrompt />
      <nav className="flex flex-wrap gap-2">
        {TABS.map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`btn min-h-11 text-base ${tab === k ? 'bg-brand text-white' : 'bg-white'}`}>
            {t.admin.tabs[k]}
          </button>
        ))}
      </nav>
      {tab === 'orders' && <Orders />}
      {tab === 'late' && <Orders lateOnly />}
      {tab === 'shops' && <Shops />}
      {tab === 'users' && <Users />}
      {tab === 'cash' && <Cash />}
      {tab === 'promos' && <Promos />}
      {tab === 'blocked' && <Blocked />}
      {tab === 'settings' && <Settings />}
      {tab === 'totals' && <Totals />}
    </div>
  );
}

function Orders({ lateOnly = false }) {
  const [filters, setFilters] = useState({ status: '', date: '', q: '' });
  const [orders, setOrders] = useState(null);
  const [livreurs, setLivreurs] = useState([]);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (lateOnly) params.set('late', '1');
    else Object.entries(filters).forEach(([k, v]) => v && params.set(k, v));
    try {
      setOrders((await api(`/api/admin/orders?${params}`)).orders);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [filters, lateOnly]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch('orders:changed', load);
  useEffect(() => {
    api('/api/admin/livreurs').then((d) => setLivreurs(d.livreurs), () => {});
  }, []);

  return (
    <section className="space-y-3">
      {!lateOnly && (
        <div className="card grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select className="input" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
            <option value="">{t.admin.allStatuses}</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.status[s]}
              </option>
            ))}
          </select>
          <input className="input" type="date" aria-label={t.admin.date} value={filters.date} onChange={(e) => setFilters((f) => ({ ...f, date: e.target.value }))} />
          <input
            className="input"
            dir="ltr"
            placeholder={t.admin.search}
            value={filters.q}
            maxLength={10}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value.trim() }))}
          />
        </div>
      )}
      {error && <ErrorBox error={error} onRetry={load} />}
      {!orders ? (
        <Loading />
      ) : orders.length === 0 ? (
        <p className="text-slate-500">{t.admin.noOrders}</p>
      ) : (
        orders.map((o) => <StaffOrder key={o.id} order={o} role="admin" livreurs={livreurs} onChanged={load} />)
      )}
    </section>
  );
}

const emptyShop = { name: '', category: '', phone: '', address: '', isOpen: false, isActive: true };

function Shops() {
  const [shops, setShops] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // shop id, 'new' or null
  const [productsOf, setProductsOf] = useState(null);

  const load = useCallback(() => {
    api('/api/admin/shops').then((d) => setShops(d.shops), setError);
  }, []);
  useEffect(load, [load]);

  const save = async (id, body) => {
    setError(null);
    try {
      if (id === 'new') await api('/api/admin/shops', { method: 'POST', body });
      else await api(`/api/admin/shops/${id}`, { method: 'PATCH', body });
      setEditing(null);
      load();
    } catch (err) {
      setError(err);
    }
  };

  if (!shops) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;
  if (productsOf) {
    return (
      <section className="space-y-3">
        <button onClick={() => setProductsOf(null)} className="text-brand">
          → {t.back}
        </button>
        <h2 className="text-xl font-bold">
          {t.admin.manageProducts} · {productsOf.name}
        </h2>
        <ProductManager
          listUrl={`/api/admin/shops/${productsOf.id}/products`}
          createUrl={`/api/admin/shops/${productsOf.id}/products`}
          patchUrl={(id) => `/api/admin/products/${id}`}
          withOptions={productsOf.category !== 'ramadan'}
        />
      </section>
    );
  }

  return (
    <section className="space-y-3">
      {error && <ErrorBox error={error} />}
      {editing === 'new' ? (
        <ShopForm initial={emptyShop} onSave={(b) => save('new', b)} onCancel={() => setEditing(null)} />
      ) : (
        <button onClick={() => setEditing('new')} className="btn-outline w-full">
          + {t.admin.addShop}
        </button>
      )}
      {shops.map((s) =>
        editing === s.id ? (
          <ShopForm key={s.id} initial={s} onSave={(b) => save(s.id, b)} onCancel={() => setEditing(null)} />
        ) : (
          <div key={s.id} className={`card space-y-2 ${s.isActive ? '' : 'opacity-60'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-lg font-bold">{s.name}</p>
                <p className="text-slate-500">
                  {s.category} · {s.phone}
                  {s.hours && (
                    <span dir="ltr" className="ms-2">
                      🕒 {s.hours.open}–{s.hours.close}
                    </span>
                  )}
                </p>
                {s.isOpen && !s.isOpenNow && <p className="text-sm font-semibold text-amber-700">{t.admin.closedNow}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Toggle checked={s.isOpen} onChange={(v) => save(s.id, { isOpen: v })} labelOn={t.admin.open} labelOff={t.admin.closed} />
                <Toggle checked={s.isActive} onChange={(v) => save(s.id, { isActive: v })} labelOn={t.admin.active} labelOff={t.admin.inactive} />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setProductsOf(s)} className="btn-outline flex-1">
                {t.admin.manageProducts}
              </button>
              <button onClick={() => setEditing(s.id)} className="btn-outline">
                {t.products.edit}
              </button>
            </div>
          </div>
        ),
      )}
    </section>
  );
}

function ShopForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState({
    name: initial.name,
    category: initial.category,
    phone: initial.phone,
    address: initial.address,
    open: initial.hours?.open ?? '',
    close: initial.hours?.close ?? '',
  });
  const field = (k) => ({ value: f[k], onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value })) });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const { open, close, ...rest } = f;
        const body = { ...rest, hours: open && close ? { open, close } : null };
        onSave(initial.id ? body : { ...body, isOpen: initial.isOpen, isActive: initial.isActive });
      }}
      className="card space-y-3 border-brand"
    >
      <input className="input" placeholder={t.admin.shopName} required minLength={2} {...field('name')} />
      <input className="input" placeholder={t.admin.category} required minLength={2} {...field('category')} />
      <input className="input" placeholder={t.admin.phone} type="tel" dir="ltr" {...field('phone')} />
      <input className="input" placeholder={t.admin.address} {...field('address')} />
      <div className="grid grid-cols-2 gap-2">
        <label className="label">
          {t.admin.hoursOpen}
          <input className="input" type="time" dir="ltr" {...field('open')} />
        </label>
        <label className="label">
          {t.admin.hoursClose}
          <input className="input" type="time" dir="ltr" {...field('close')} />
        </label>
      </div>
      <p className="text-sm text-slate-500">{t.shopDash.hoursHelp}</p>
      <div className="flex gap-2">
        <button className="btn-primary flex-1">{t.save}</button>
        <button type="button" onClick={onCancel} className="btn-outline">
          {t.close}
        </button>
      </div>
    </form>
  );
}

function Users() {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState(null);
  const [shops, setShops] = useState([]);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api(`/api/admin/users?q=${encodeURIComponent(q)}`).then((d) => setUsers(d.users), setError);
  }, [q]);
  useEffect(() => {
    const id = setTimeout(load, 300);
    return () => clearTimeout(id);
  }, [load]);
  useEffect(() => {
    api('/api/admin/shops').then((d) => setShops(d.shops), () => {});
  }, []);

  const patch = async (id, body) => {
    setError(null);
    try {
      const { user } = await api(`/api/admin/users/${id}`, { method: 'PATCH', body });
      setUsers((us) => us.map((u) => (u.id === id ? user : u)));
    } catch (err) {
      setError(err);
    }
  };

  return (
    <section className="space-y-3">
      <input className="input" placeholder={t.admin.searchUsers} value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <ErrorBox error={error} />}
      {!users ? (
        <Loading />
      ) : (
        users.map((u) => (
          <div key={u.id} className={`card space-y-2 ${u.isBlocked ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold">{u.name || '—'}</p>
                <p className="text-sm text-slate-500" dir="ltr">
                  {u.email}
                </p>
              </div>
              {u.isBlocked && <span className="badge bg-red-100 text-red-800">{t.admin.blocked}</span>}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                className="input"
                aria-label={t.admin.role}
                value={u.role}
                onChange={(e) => {
                  const role = e.target.value;
                  if (role === 'shop') {
                    const shopId = u.shopId ?? shops[0]?.id;
                    if (shopId) patch(u.id, { role, shopId });
                  } else patch(u.id, { role });
                }}
              >
                {Object.entries(t.roles).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              {u.role === 'shop' && (
                <select className="input" aria-label={t.admin.linkedShop} value={u.shopId ?? ''} onChange={(e) => patch(u.id, { shopId: e.target.value })}>
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <button onClick={() => patch(u.id, { isBlocked: !u.isBlocked })} className={u.isBlocked ? 'btn-outline' : 'btn-danger'}>
                {u.isBlocked ? t.admin.unblock : t.admin.block}
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );
}

function Settings() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api('/api/admin/settings').then(({ settings: s }) => {
      setForm({
        feeShop: millimesToInput(s.deliveryFees.shop),
        feeRamadan: millimesToInput(s.deliveryFees.ramadan),
        feeErrand: millimesToInput(s.deliveryFees.errand ?? 0),
        servicePhone: s.servicePhone,
        whatsappNumber: s.whatsappNumber,
        isServiceOpen: s.isServiceOpen,
      });
    }, setError);
  }, []);
  if (!form) return error ? <ErrorBox error={error} /> : <Loading />;

  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const submit = async (e) => {
    e.preventDefault();
    setSaved(false);
    setError(null);
    const shop = parseDinars(form.feeShop);
    const ramadan = parseDinars(form.feeRamadan);
    const errand = parseDinars(form.feeErrand);
    if (shop === null || ramadan === null || errand === null) return setError(t.products.invalidPrice);
    try {
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: {
          deliveryFees: { shop, ramadan, errand },
          servicePhone: form.servicePhone.trim(),
          whatsappNumber: form.whatsappNumber.replace(/\D/g, ''),
          isServiceOpen: form.isServiceOpen,
        },
      });
      setSaved(true);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-3">
      <Toggle checked={form.isServiceOpen} onChange={(v) => setForm((f) => ({ ...f, isServiceOpen: v }))} labelOn={t.admin.serviceOpen} labelOff={t.home.closed} />
      <h2 className="font-bold">{t.admin.fees}</h2>
      <label className="label">{t.admin.feeShop}</label>
      <input className="input" inputMode="decimal" dir="ltr" {...field('feeShop')} />
      <label className="label">{t.admin.feeRamadan}</label>
      <input className="input" inputMode="decimal" dir="ltr" {...field('feeRamadan')} />
      <label className="label">{t.admin.feeErrand}</label>
      <input className="input" inputMode="decimal" dir="ltr" {...field('feeErrand')} />
      <label className="label">{t.admin.servicePhone}</label>
      <input className="input" type="tel" dir="ltr" {...field('servicePhone')} />
      <label className="label">{t.admin.whatsapp}</label>
      <input className="input" inputMode="numeric" dir="ltr" placeholder="21622123456" {...field('whatsappNumber')} />
      {error && <ErrorBox error={error} />}
      {saved && <p className="font-semibold text-green-700">{t.saved} ✓</p>}
      <button className="btn-big">{t.save}</button>
    </form>
  );
}

function Summary() {
  const [date, setDate] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setData(null);
    api(`/api/admin/stats/summary${date ? `?date=${date}` : ''}`).then((d) => setData(d.summary), setError);
  }, [date]);
  const stat = (label, value) => (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{t.admin.summary}</h2>
        <input className="input w-auto" type="date" aria-label={t.admin.date} value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      {error && <ErrorBox error={error} />}
      {!data ? (
        !error && <Loading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stat(t.admin.ordersCount, data.orders)}
            {stat(t.admin.delivered, data.delivered)}
            {stat(t.admin.cancelled, data.cancelled)}
            {stat(t.admin.late, data.late)}
            {stat(t.admin.revenue, <Money value={data.revenue} />)}
            {stat(t.admin.deliveryFees, <Money value={data.deliveryFees} />)}
            {stat(t.admin.discounts, <Money value={data.discounts} />)}
            {stat(t.admin.avgDelivery, data.avgDeliveryMinutes == null ? '—' : t.admin.minutes.replace('{m}', data.avgDeliveryMinutes))}
          </div>
          {data.topShops.length > 0 && (
            <div>
              <h3 className="font-bold">{t.admin.topShops}</h3>
              <ol className="list-inside list-decimal">
                {data.topShops.map((s) => (
                  <li key={s.name}>
                    {s.name} · {s.orders} · <Money value={s.total} />
                  </li>
                ))}
              </ol>
            </div>
          )}
          {Object.keys(data.cancelReasons).length > 0 && (
            <div>
              <h3 className="font-bold">{t.admin.cancelReasons}</h3>
              <ul>
                {Object.entries(data.cancelReasons).map(([r, n]) => (
                  <li key={r}>
                    {t.cancelReasons[r] ?? r}: {n}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Cash() {
  const [drivers, setDrivers] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    api('/api/admin/cash').then((d) => setDrivers(d.drivers), setError);
  }, []);
  useEffect(load, [load]);
  const settle = async (d) => {
    if (!window.confirm(t.admin.settleConfirm.replace('{amount}', formatMillimes(d.cash)).replace('{name}', d.name || d.phone))) return;
    setError(null);
    try {
      await api(`/api/admin/livreurs/${d.id}/settle`, { method: 'POST' });
      load();
    } catch (err) {
      setError(err);
    }
  };
  if (!drivers) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{t.admin.cashTitle}</h2>
      {error && <ErrorBox error={error} />}
      {drivers.length === 0 && <p className="text-slate-500">{t.admin.cashNone}</p>}
      {drivers.map((d) => (
        <div key={d.id} className="card flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <p className="font-bold">
              {d.name || '—'} <span className="font-normal text-slate-500" dir="ltr">{d.phone}</span>
            </p>
            <p className="text-slate-600">{t.admin.cashOrders.replace('{n}', d.orders).replace('{since}', formatDateTime(d.since))}</p>
          </div>
          <Money value={d.cash} className="text-2xl font-bold" />
          <button onClick={() => settle(d)} className="btn-primary w-full sm:w-auto">
            {t.admin.settle}
          </button>
        </div>
      ))}
    </section>
  );
}

const emptyPromo = { code: '', kind: 'free_delivery', amount: '', minItemsTotal: '', firstOrderOnly: false, maxUses: '0', expiresAt: '' };

function Promos() {
  const [promos, setPromos] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    api('/api/admin/promos').then((d) => setPromos(d.promos), setError);
  }, []);
  useEffect(load, [load]);

  const field = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) });
  const create = async (e) => {
    e.preventDefault();
    setError(null);
    const amount = form.kind === 'amount' ? parseDinars(form.amount) : 0;
    const minItemsTotal = form.minItemsTotal ? parseDinars(form.minItemsTotal) : 0;
    if (amount === null || minItemsTotal === null || (form.kind === 'amount' && !amount)) return setError(t.products.invalidPrice);
    try {
      await api('/api/admin/promos', {
        method: 'POST',
        body: {
          code: form.code.trim().toUpperCase(),
          kind: form.kind,
          amount,
          minItemsTotal,
          firstOrderOnly: form.firstOrderOnly,
          maxUses: Number(form.maxUses) || 0,
          // End of the chosen Tunisian day.
          expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59+01:00`).toISOString() : null,
        },
      });
      setForm(null);
      load();
    } catch (err) {
      setError(err);
    }
  };
  const toggle = async (p) => {
    try {
      const { promo } = await api(`/api/admin/promos/${p.id}`, { method: 'PATCH', body: { isActive: !p.isActive } });
      setPromos((ps) => ps.map((x) => (x.id === p.id ? promo : x)));
    } catch (err) {
      setError(err);
    }
  };

  if (!promos) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;
  return (
    <section className="space-y-3">
      {error && <ErrorBox error={error} />}
      {form ? (
        <form onSubmit={create} className="card space-y-3 border-brand">
          <label className="label">
            {t.admin.promoCode}
            <input className="input uppercase" dir="ltr" required pattern="[A-Za-z0-9_\-]{3,20}" {...field('code')} />
          </label>
          <label className="label">
            {t.admin.promoKind}
            <select className="input" {...field('kind')}>
              {Object.entries(t.admin.kinds).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {form.kind === 'amount' && (
            <label className="label">
              {t.admin.promoAmount}
              <input className="input" inputMode="decimal" dir="ltr" required {...field('amount')} />
            </label>
          )}
          <label className="label">
            {t.admin.promoMin}
            <input className="input" inputMode="decimal" dir="ltr" placeholder="0" {...field('minItemsTotal')} />
          </label>
          <label className="label">
            {t.admin.promoMaxUses}
            <input className="input" type="number" min="0" dir="ltr" {...field('maxUses')} />
          </label>
          <label className="label">
            {t.admin.promoExpires}
            <input className="input" type="date" dir="ltr" {...field('expiresAt')} />
          </label>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" className="h-6 w-6" checked={form.firstOrderOnly} onChange={(e) => setForm((f) => ({ ...f, firstOrderOnly: e.target.checked }))} />
            {t.admin.promoFirst}
          </label>
          <div className="flex gap-2">
            <button className="btn-primary flex-1">{t.save}</button>
            <button type="button" onClick={() => setForm(null)} className="btn-outline">
              {t.close}
            </button>
          </div>
        </form>
      ) : (
        <button onClick={() => setForm(emptyPromo)} className="btn-outline w-full">
          + {t.admin.addPromo}
        </button>
      )}
      {promos.map((p) => {
        const expired = p.expiresAt && new Date(p.expiresAt) < new Date();
        return (
          <div key={p.id} className={`card flex flex-wrap items-center gap-3 ${p.isActive && !expired ? '' : 'opacity-60'}`}>
            <div className="flex-1">
              <p className="text-lg font-bold tracking-wider" dir="ltr">
                {p.code}
              </p>
              <p className="text-slate-600">
                {p.kind === 'amount' ? `${t.admin.kinds.amount} ${formatMillimes(p.amount)}` : t.admin.kinds.free_delivery}
                {p.minItemsTotal > 0 && ` · ≥ ${formatMillimes(p.minItemsTotal)}`}
                {p.firstOrderOnly && ` · ${t.admin.promoFirst}`}
              </p>
              <p className="text-sm text-slate-500">
                {t.admin.promoUses.replace('{uses}', p.maxUses ? `${p.uses}/${p.maxUses}` : p.uses)}
                {p.expiresAt && ` · ${expired ? t.admin.promoExpired : ''} ${formatDateTime(p.expiresAt)}`}
              </p>
            </div>
            <Toggle checked={p.isActive} onChange={() => toggle(p)} labelOn={t.admin.active} labelOff={t.admin.inactive} />
          </div>
        );
      })}
    </section>
  );
}

function Blocked() {
  const [list, setList] = useState(null);
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    api('/api/admin/blocked-phones').then((d) => setList(d.phones), setError);
  }, []);
  useEffect(load, [load]);
  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/admin/blocked-phones', { method: 'POST', body: { phone, note } });
      setPhone('');
      setNote('');
      load();
    } catch (err) {
      setError(err);
    }
  };
  const remove = async (id) => {
    setError(null);
    try {
      await api(`/api/admin/blocked-phones/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err);
    }
  };
  if (!list) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{t.admin.blockedTitle}</h2>
      <p className="text-slate-600">{t.admin.blockedHelp}</p>
      <form onSubmit={add} className="card space-y-2">
        <input className="input" type="tel" dir="ltr" required placeholder="22 123 456" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input className="input" maxLength={100} placeholder={t.admin.blockNote} value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn-danger w-full">⛔ {t.admin.blockNumber}</button>
      </form>
      {error && <ErrorBox error={error} />}
      {list.length === 0 && <p className="text-slate-500">{t.admin.noBlocked}</p>}
      {list.map((b) => (
        <div key={b.id} className="card flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <p className="font-bold" dir="ltr">
              {b.phone}
            </p>
            {b.note && <p className="text-slate-600">{b.note}</p>}
          </div>
          <button onClick={() => remove(b.id)} className="btn-outline">
            {t.admin.unblockNumber}
          </button>
        </div>
      ))}
    </section>
  );
}

function Totals() {
  return (
    <div className="space-y-4">
      <Summary />
      <DailyTable />
    </div>
  );
}

function DailyTable() {
  const [days, setDays] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api('/api/admin/stats/daily?days=30').then((d) => setDays(d.days), setError);
  }, []);
  if (!days) return error ? <ErrorBox error={error} /> : <Loading />;
  if (days.length === 0) return <p className="text-slate-500">{t.admin.noData}</p>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-start text-base">
        <thead>
          <tr className="border-b text-slate-500">
            <th className="p-2 text-start">{t.admin.day}</th>
            <th className="p-2">{t.admin.ordersCount}</th>
            <th className="p-2">{t.admin.delivered}</th>
            <th className="p-2">{t.admin.cancelled}</th>
            <th className="p-2">{t.admin.deliveryFees}</th>
            <th className="p-2">{t.admin.total}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date} className="border-b last:border-0">
              <td className="p-2" dir="ltr">
                {d.date}
              </td>
              <td className="p-2 text-center">{d.orders}</td>
              <td className="p-2 text-center">{d.delivered}</td>
              <td className="p-2 text-center">{d.cancelled}</td>
              <td className="p-2 text-center">
                <Money value={d.deliveryFees} />
              </td>
              <td className="p-2 text-center font-bold">
                <Money value={d.total} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
