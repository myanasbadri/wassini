import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../lib/api.js';
import { useCart } from '../cart.jsx';
import QtyStepper from '../components/QtyStepper.jsx';
import CartBar from '../components/CartBar.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { t } from '../text.js';

export default function ShopPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const { cart, quantityOf, setQuantity } = useCart();

  const load = useCallback(() => {
    setError(null);
    api(`/api/shops/${id}`).then(setData, setError);
  }, [id]);
  useEffect(load, [load]);

  if (error) return <ErrorBox error={error} onRetry={load} />;
  if (!data) return <Loading />;
  const { shop, products } = data;
  const target = { type: 'shop', shopId: shop.id, shopName: shop.name };
  const inThisCart = cart.type === 'shop' && cart.shopId === shop.id;

  const change = (product, q) => {
    if (!inThisCart && cart.lines.length > 0 && !window.confirm(t.shop.switchShop)) return;
    setQuantity(target, product, q);
  };

  return (
    <div className="space-y-4">
      <Link to="/" className="text-brand">
        → {t.back}
      </Link>
      <h1 className="text-2xl font-bold">{shop.name}</h1>
      {!shop.isOpen && <p className="rounded-2xl bg-slate-200 p-4 font-semibold">{t.shop.closedBanner}</p>}
      {products.length === 0 && <p>{t.shop.empty}</p>}
      <ul className="space-y-3">
        {products.map((p) => (
          <li key={p.id} className={`card flex items-center gap-3 ${p.isAvailable ? '' : 'opacity-60'}`}>
            {p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
            <div className="flex-1">
              <p className="text-lg font-bold">{p.name}</p>
              <p>
                <Money value={p.price} /> {p.unit === 'kg' && <span className="text-slate-500">/ {t.shop.perKg}</span>}
              </p>
            </div>
            {p.isAvailable ? (
              <QtyStepper unit={p.unit} value={inThisCart ? quantityOf(p.id) : 0} onChange={(q) => change(p, q)} disabled={!shop.isOpen} />
            ) : (
              <span className="badge bg-slate-200">{t.shop.unavailable}</span>
            )}
          </li>
        ))}
      </ul>
      <CartBar />
    </div>
  );
}
