import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Motorbike, PackageOpen, Search, ShoppingBasket } from 'lucide-react';
import { api } from '../lib/api.js';
import { cacheSettings, getRecentOrders } from '../lib/storage.js';
import { isActiveOrder } from '../lib/orderProgress.js';
import { CATEGORIES, filterShops } from '../lib/shopCategory.js';
import { ErrorBox, Loading } from '../components/ui.jsx';
import RouteLine from '../components/client/RouteLine.jsx';
import Photo from '../components/client/Photo.jsx';
import OpenPill from '../components/client/OpenPill.jsx';
import { TILE_ICONS, shopIcon } from '../components/client/shopIcons.js';
import { useOpenErrand } from '../components/client/useOpenErrand.js';
import { useLiveRefetch } from '../lib/socket.js';
import { t } from '../text.js';

/** Live status of the latest orders saved on this phone, for the active-order card. */
function useRecentOrders() {
  const recent = useMemo(() => getRecentOrders().slice(0, 5), []);
  const [statuses, setStatuses] = useState({});
  const load = useCallback(async () => {
    const results = await Promise.allSettled(recent.map((o) => api(`/api/track/${o.trackingToken}`)));
    const next = {};
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') next[recent[i].trackingToken] = r.value.order.status;
    });
    setStatuses(next);
  }, [recent]);
  useEffect(() => {
    if (recent.length) load();
  }, [recent, load]);
  const active = recent.find((o) => isActiveOrder(statuses[o.trackingToken]));
  useLiveRefetch('order:changed', recent.length ? load : () => {}, active ? { trackingToken: active.trackingToken } : undefined);
  return { recent, statuses, active };
}

/** Shop card: cover photo with the white info panel overlapping its bottom edge (just the panel when there is no photo). */
function ShopCard({ shop }) {
  const Icon = shopIcon(shop.category);
  return (
    <Link to={`/shops/${shop.id}`} className="focus-ring flex flex-col rounded-(--radius-photo)">
      {shop.coverUrl && (
        <span className={`block aspect-[16/9] w-full overflow-hidden rounded-(--radius-photo) ${shop.isOpen ? '' : 'grayscale-[60%]'}`}>
          <Photo url={shop.coverUrl} width={600} height={338} Icon={Icon} />
        </span>
      )}
      <span className={`relative flex items-center gap-(--space-12) rounded-(--radius-card) bg-(--surface) p-(--space-16) shadow-(--shadow-soft) ${shop.coverUrl ? 'mx-(--space-12) -mt-(--space-32)' : ''}`}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--tint) text-(--brand)">
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="type-heading truncate">{shop.name}</span>
          <span className="type-caption truncate text-(--muted)">{shop.category}</span>
        </span>
        <OpenPill open={shop.isOpen} />
      </span>
    </Link>
  );
}

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [tile, setTile] = useState(null);
  const { statuses, active } = useRecentOrders();
  const openErrand = useOpenErrand();

  const load = useCallback(async () => {
    setError(null);
    try {
      const [{ shops }, { settings }, ramadan] = await Promise.all([
        api('/api/shops'),
        api('/api/settings'),
        api('/api/ramadan').catch(() => null),
      ]);
      cacheSettings(settings);
      setData({ shops, settings, hasRamadan: Boolean(ramadan?.products?.length) });
    } catch (err) {
      setError(err);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shops = data ? filterShops(data.shops, { query, tile }) : [];
  const activeStatus = active && statuses[active.trackingToken];

  return (
    <>
      <header className="mx-auto flex max-w-[640px] flex-col gap-(--space-16) px-(--space-20) pt-(--space-20)">
        <div className="flex items-center gap-(--space-8) text-(--brand)">
          <Motorbike size={28} strokeWidth={1.75} className="-scale-x-100" aria-hidden />
          <p className="type-title">{t.appName}</p>
        </div>
        <h1 className="type-display">{t.client.hero}</h1>

        <label className="focus-within:outline-2 focus-within:outline-(--sky) flex items-center gap-(--space-12) rounded-(--radius-pill) bg-(--surface) px-(--space-20) py-(--space-12) shadow-(--shadow-float)">
          <Search size={22} strokeWidth={2} aria-hidden className="shrink-0 text-(--sky)" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.client.search}
            aria-label={t.client.search}
            className="type-body min-w-0 flex-1 bg-transparent text-(--ink) placeholder:text-(--muted) focus:outline-none"
          />
        </label>

        {activeStatus && (
          <Link
            to={`/track/${active.trackingToken}`}
            className="focus-ring flex flex-col gap-(--space-12) rounded-(--radius-card) bg-(--accent) p-(--space-16) text-(--ink)"
          >
            <span className="flex items-center gap-(--space-12)">
              <span className="type-heading flex-1">{t.client.headline[activeStatus]}</span>
              <span className="type-label underline">{t.client.follow}</span>
            </span>
            <RouteLine status={activeStatus} tone="accent" />
          </Link>
        )}
      </header>

      <main className="mx-auto flex max-w-[640px] flex-col gap-(--space-24) px-(--space-20) py-(--space-24)">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!data && !error && <Loading />}

        {data && (
          <>
            {!data.settings.isServiceOpen && (
              <p role="status" className="type-label rounded-(--radius-card) bg-(--accent) p-(--space-16) text-(--ink)">
                {t.home.serviceClosed}
              </p>
            )}

            <section aria-label={t.client.categoriesTitle}>
              <ul className="grid grid-cols-5 gap-(--space-8)">
                {CATEGORIES.map((key) => {
                  const Icon = TILE_ICONS[key];
                  const on = tile === key;
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setTile(on ? null : key)}
                        className="focus-ring flex w-full flex-col items-center gap-(--space-8) rounded-(--radius-control)"
                      >
                        <span
                          className={`flex aspect-square w-full max-w-[64px] items-center justify-center rounded-full ${on ? 'bg-(--sky) text-(--onbrand) shadow-(--shadow-float)' : 'bg-(--tint) text-(--brand)'}`}
                        >
                          <Icon size={28} strokeWidth={1.75} aria-hidden />
                        </span>
                        <span className={`type-label ${on ? 'text-(--brand)' : ''}`}>{t.client.categories[key]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className={`grid gap-(--space-12) ${data.hasRamadan ? 'grid-cols-2' : ''}`}>
              {data.hasRamadan && (
                <Link to="/ramadan" className="focus-ring flex flex-col gap-(--space-8) rounded-(--radius-card) bg-(--brand) p-(--space-16) text-(--onbrand)">
                  <ShoppingBasket size={28} strokeWidth={1.75} className="text-(--accent)" aria-hidden />
                  <span className="type-heading">{t.client.ramadanTitle}</span>
                  <span className="type-caption text-(--onbrand-muted)">{t.client.ramadanText}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={openErrand}
                className="focus-ring flex flex-col items-start gap-(--space-8) rounded-(--radius-card) bg-(--surface) p-(--space-16) text-start shadow-(--shadow-soft)"
              >
                <PackageOpen size={28} strokeWidth={1.75} className="text-(--sky)" aria-hidden />
                <span className="type-heading">{t.home.errandTitle}</span>
                <span className="type-caption text-(--muted)">{t.home.errandText}</span>
              </button>
            </div>

            <section className="flex flex-col gap-(--space-16)">
              <h2 className="type-title">{t.client.shopsTitle}</h2>
              {shops.length === 0 && <p className="text-(--muted)">{t.home.noShops}</p>}
              <ul className="grid gap-(--space-24) md:grid-cols-2">
                {shops.map((s) => (
                  <li key={s.id}>
                    <ShopCard shop={s} />
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </>
  );
}
