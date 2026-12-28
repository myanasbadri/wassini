import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { errorText } from '../lib/errors.js';
import { millimesToInput, parseDinars } from '../lib/money.js';
import PushPrompt from '../components/PushPrompt.jsx';
import ProductManager from '../components/ProductManager.jsx';
import StaffOrder from '../components/StaffOrder.jsx';
import { ErrorBox, Loading, Money, Toggle } from '../components/ui.jsx';
import { t } from '../text.js';

const TABS = ['orders', 'late', 'shops', 'users', 'settings', 'totals'];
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
                </p>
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
  const [f, setF] = useState({ name: initial.name, category: initial.category, phone: initial.phone, address: initial.address });
  const field = (k) => ({ value: f[k], onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value })) });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(initial.id ? f : { ...f, isOpen: initial.isOpen, isActive: initial.isActive });
      }}
      className="card space-y-3 border-brand"
    >
      <input className="input" placeholder={t.admin.shopName} required minLength={2} {...field('name')} />
      <input className="input" placeholder={t.admin.category} required minLength={2} {...field('category')} />
      <input className="input" placeholder={t.admin.phone} type="tel" dir="ltr" {...field('phone')} />
      <input className="input" placeholder={t.admin.address} {...field('address')} />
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
    if (shop === null || ramadan === null) return setError(t.products.invalidPrice);
    try {
      await api('/api/admin/settings', {
        method: 'PATCH',
        body: {
          deliveryFees: { shop, ramadan },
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

function Totals() {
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
