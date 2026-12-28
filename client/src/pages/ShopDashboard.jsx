import { useCallback, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { useAuth } from '../auth.jsx';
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

  const load = useCallback(async () => {
    try {
      const [s, o] = await Promise.all([api('/api/shop/me'), api('/api/shop/orders')]);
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

  const setOpen = async () => {
    try {
      setShop((await api('/api/shop/me', { method: 'PATCH', body: { isOpen: !shop.isOpen } })).shop);
    } catch (err) {
      setError(err);
    }
  };
  const tabCls = (k) => `btn flex-1 ${tab === k ? 'bg-brand text-white' : 'bg-white text-slate-700'}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{shop.name}</h1>
      <button onClick={setOpen} className={`btn-big ${shop.isOpen ? '' : '!bg-slate-500'}`}>
        {shop.isOpen ? `🟢 ${t.shopDash.isOpen} · ${t.shopDash.closeIt}` : `⚫ ${t.shopDash.isClosed} · ${t.shopDash.openIt}`}
      </button>
      <PushPrompt />
      {error && <ErrorBox error={error} onRetry={load} />}

      <div className="flex gap-2">
        <button onClick={() => setTab('orders')} className={tabCls('orders')}>
          {t.shopDash.orders}
        </button>
        <button onClick={() => setTab('products')} className={tabCls('products')}>
          {t.shopDash.products}
        </button>
      </div>

      {tab === 'orders' ? (
        <section className="space-y-3">
          {orders.length === 0 && <p className="text-slate-500">{t.shopDash.noOrders}</p>}
          {orders.map((o) => (
            <StaffOrder key={o.id} order={o} role="shop" onChanged={load} />
          ))}
        </section>
      ) : (
        <ProductManager listUrl="/api/shop/products" createUrl="/api/shop/products" patchUrl={(id) => `/api/shop/products/${id}`} />
      )}
    </div>
  );
}
