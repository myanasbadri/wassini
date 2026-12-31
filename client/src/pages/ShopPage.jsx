import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { useCart } from '../cart.jsx';
import Photo from '../components/client/Photo.jsx';
import ProductSheet from '../components/client/ProductSheet.jsx';
import { shopIcon } from '../components/client/shopIcons.js';
import OpenPill from '../components/client/OpenPill.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { formatQty } from '../lib/format.js';
import { t } from '../text.js';

function ProductCard({ product, inCart, onOpen, Icon }) {
  const q = product.unit === 'kg' ? formatQty(inCart, 'kg') : `×${inCart}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`focus-ring flex w-full flex-col rounded-(--radius-photo) text-start ${product.isAvailable ? '' : 'opacity-60'}`}
    >
      <span className="block aspect-square w-full overflow-hidden rounded-(--radius-photo)">
        <Photo url={product.imageUrl} width={180} height={180} Icon={Icon} />
      </span>
      <span className="relative mx-(--space-8) -mt-(--space-24) flex flex-col items-center gap-(--space-4) rounded-(--radius-card) bg-(--surface) px-(--space-12) pt-(--space-20) pb-(--space-12) text-center shadow-(--shadow-soft)">
        <span
          className={`type-label absolute -top-(--space-16) rounded-(--radius-pill) px-(--space-16) py-(--space-4) font-bold ${inCart ? 'bg-(--sky) text-(--onbrand)' : 'bg-(--tint) text-(--brand)'}`}
        >
          {inCart ? q : product.isAvailable ? t.shop.add : t.shop.unavailable}
        </span>
        <span className="type-heading line-clamp-2">{product.name}</span>
        <span className="type-label text-(--ink)">
          <Money value={product.price} />
          {product.unit === 'kg' && <span className="type-caption text-(--muted)"> / {t.shop.perKg}</span>}
        </span>
      </span>
    </button>
  );
}

export default function ShopPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const { cart, quantityOf, setQuantity, addWithOptions } = useCart();
  const closeSheet = useCallback(() => setSelected(null), []);

  const load = useCallback(() => {
    setError(null);
    api(`/api/shops/${id}`).then(setData, setError);
  }, [id]);
  useEffect(load, [load]);

  if (error) {
    return (
      <main className="mx-auto max-w-[640px] p-(--space-20)">
        <ErrorBox error={error} onRetry={load} />
      </main>
    );
  }
  if (!data) return <Loading />;

  const { shop, products } = data;
  const Icon = shopIcon(shop.category);
  const cover = products.find((p) => p.isAvailable && p.imageUrl)?.imageUrl;
  const target = { type: 'shop', shopId: shop.id, shopName: shop.name };
  const inThisCart = cart.type === 'shop' && cart.shopId === shop.id;
  const inCart = (p) => (inThisCart ? quantityOf(p.id) : 0);

  // Another shop's cart is replaced only after the client agrees.
  const okToSwitch = (q) => !(q > 0 && !inThisCart && cart.lines.length > 0 && !window.confirm(t.shop.switchShop));
  const save = (product, q) => {
    if (!okToSwitch(q)) return;
    setQuantity(target, product, q);
    setSelected(null);
  };
  const add = (product, q, options) => {
    if (!okToSwitch(q)) return;
    addWithOptions(target, product, q, options);
    setSelected(null);
  };

  return (
    <>
      <header className="relative">
        <div className="h-52 overflow-hidden rounded-b-(--radius-header) md:h-64">
          <Photo url={cover} width={640} height={256} Icon={Icon} />
        </div>
        <Link
          to="/"
          aria-label={t.back}
          className="focus-ring absolute start-(--space-16) top-(--space-16) flex size-11 items-center justify-center rounded-full bg-(--surface) text-(--ink) shadow-(--shadow-soft)"
        >
          <ChevronRight size={22} strokeWidth={2} aria-hidden />
        </Link>
        <div className="relative mx-auto -mt-(--space-24) max-w-[600px] px-(--space-20)">
          <div className="flex items-center gap-(--space-12) rounded-(--radius-card) bg-(--surface) p-(--space-16) shadow-(--shadow-float)">
            <div className="flex min-w-0 flex-1 flex-col">
              <h1 className="type-title truncate">{shop.name}</h1>
              <p className="type-caption truncate text-(--muted)">{shop.address || shop.category}</p>
            </div>
            <OpenPill open={shop.isOpen} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[640px] flex-col gap-(--space-16) px-(--space-20) py-(--space-24)">
        {!shop.isOpen && (
          <p role="status" className="type-label rounded-(--radius-card) bg-(--accent) p-(--space-16) text-(--ink)">
            {t.shop.closedBanner}
          </p>
        )}
        <h2 className="type-title">{t.client.productsTitle}</h2>
        {products.length === 0 && <p className="text-(--muted)">{t.shop.empty}</p>}
        <ul className="grid grid-cols-2 gap-x-(--space-12) gap-y-(--space-24) sm:grid-cols-3">
          {products.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} inCart={inCart(p)} onOpen={() => setSelected(p)} Icon={Icon} />
            </li>
          ))}
        </ul>
      </main>

      {selected && (
        <ProductSheet
          product={selected}
          shopName={shop.name}
          shopOpen={shop.isOpen}
          inCart={inCart(selected)}
          onSave={(q) => save(selected, q)}
          onAdd={(q, options) => add(selected, q, options)}
          onClose={closeSheet}
          Icon={Icon}
        />
      )}
    </>
  );
}
