import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useCart } from '../cart.jsx';
import ProductImage from '../components/ProductImage.jsx';
import QtyStepper from '../components/QtyStepper.jsx';
import CartBar from '../components/CartBar.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { t } from '../text.js';

export default function Ramadan() {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const { cart, quantityOf, setQuantity } = useCart();

  const load = useCallback(() => {
    setError(null);
    api('/api/ramadan').then((d) => setProducts(d.products), setError);
  }, []);
  useEffect(load, [load]);

  if (error) return error.status === 404 ? <p className="card">{t.ramadan.unavailable}</p> : <ErrorBox error={error} onRetry={load} />;
  if (!products) return <Loading />;
  const inThisCart = cart.type === 'ramadan';
  const target = { type: 'ramadan', shopId: null, shopName: t.ramadan.title };

  const change = (p, q) => {
    if (!inThisCart && cart.lines.length > 0 && !window.confirm(t.shop.switchShop)) return;
    setQuantity(target, p, q);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t.ramadan.title}</h1>
      <p className="card bg-amber-50">{t.ramadan.intro}</p>
      <ul className="space-y-3">
        {products.map((p) => (
          <li key={p.id} className="card flex items-center gap-3">
            <ProductImage url={p.imageUrl} size={56} />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold">{p.name}</p>
              <p className="text-slate-600">
                {t.ramadan.estimateLabel}: <Money value={p.price} /> {p.unit === 'kg' && `/ ${t.shop.perKg}`}
              </p>
            </div>
            <QtyStepper unit={p.unit} value={inThisCart ? quantityOf(p.id) : 0} onChange={(q) => change(p, q)} />
          </li>
        ))}
      </ul>
      <CartBar />
    </div>
  );
}
