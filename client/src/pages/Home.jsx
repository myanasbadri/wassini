import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Motorbike, Search, ShoppingBasket } from 'lucide-react';
import { api } from '../lib/api.js';
import { cacheSettings, getRecentOrders } from '../lib/storage.js';
import { isActiveOrder } from '../lib/orderProgress.js';
import { CATEGORIES, filterShops } from '../lib/shopCategory.js';
import { ErrorBox, Loading } from '../components/ui.jsx';
import RouteLine from '../components/client/RouteLine.jsx';
import { TILE_ICONS, shopIcon } from '../components/client/shopIcons.js';
import { useLiveRefetch } from '../lib/socket.js';
import { t } from '../text.js';

/** Live status of the orders saved on this phone (newest first). */
function useRecentOrders() {
  const recent = useMemo(() => getRecentOrders(), []);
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

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [tile, setTile] = useState(null);
  const { recent, statuses, active } = useRecentOrders();
  const { hash } = useLocation();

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

  // Bottom nav "كومونداتي" → /#orders.
  useEffect(() => {
    if (hash === '#orders') document.getElementById('orders')?.scrollIntoView({ behavior: 'smooth' });
  }, [hash, data]);

  const shops = data ? filterShops(data.shops, { query, tile }) : [];
  const activeStatus = active && statuses[active.trackingToken];

  return (
    <>
      <header className="rounded-b-(--radius-header) bg-(--brand) px-(--space-20) py-(--space-24) text-(--onbrand)">
        <div className="mx-auto flex max-w-[600px] flex-col gap-(--space-16)">
          <div className="flex items-center gap-(--space-8)">
            <Motorbike size={28} strokeWidth={1.75} className="-scale-x-100 text-(--accent)" aria-hidden />
            <p className="type-title text-(--accent)">{t.appName}</p>
          </div>
          <h1 className="type-display">{t.client.hero}</h1>

          <label className="flex items-center gap-(--space-12) rounded-(--radius-control) bg-(--surface) px-(--space-16) py-(--space-12) text-(--muted)">
            <Search size={20} strokeWidth={1.75} aria-hidden className="shrink-0" />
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
              className="flex flex-col gap-(--space-12) rounded-(--radius-card) bg-(--accent) p-(--space-16) text-(--ink)"
            >
              <span className="flex items-center gap-(--space-12)">
                <span className="type-heading flex-1">{t.client.headline[activeStatus]}</span>
                <span className="type-label underline">{t.client.follow}</span>
              </span>
              <RouteLine status={activeStatus} tone="accent" />
            </Link>
          )}
        </div>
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

            {data.hasRamadan && (
              <Link to="/ramadan" className="flex flex-col gap-(--space-8) rounded-(--radius-card) bg-(--tint) p-(--space-16)">
                <ShoppingBasket size={28} strokeWidth={1.75} className="text-(--brand)" aria-hidden />
                <span className="type-heading">{t.client.ramadanTitle}</span>
                <span className="type-caption text-(--muted)">{t.client.ramadanText}</span>
              </Link>
            )}

            <section className="flex flex-col gap-(--space-12)">
              <h2 className="type-title">{t.client.categoriesTitle}</h2>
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
                        className="flex w-full flex-col items-center gap-(--space-8)"
                      >
                        <span
                          className={`flex aspect-square w-full max-w-[64px] items-center justify-center rounded-(--radius-card) border ${on ? 'border-(--brand) bg-(--brand) text-(--accent)' : 'border-(--line) bg-(--surface) text-(--brand)'}`}
                        >
                          <Icon size={28} strokeWidth={1.75} aria-hidden />
                        </span>
                        <span className="type-label">{t.client.categories[key]}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="flex flex-col gap-(--space-12)">
              <h2 className="type-title">{t.client.shopsTitle}</h2>
              {shops.length === 0 && <p className="text-(--muted)">{t.home.noShops}</p>}
              <ul className="grid gap-(--space-12) md:grid-cols-2">
                {shops.map((s) => {
                  const Icon = shopIcon(s.category);
                  return (
                    <li key={s.id}>
                      <Link to={`/shops/${s.id}`} className="c-card flex h-full items-center gap-(--space-12)">
                        <span className="flex shrink-0 rounded-(--radius-control) bg-(--tint) p-(--space-12) text-(--brand)">
                          <Icon size={24} strokeWidth={1.75} aria-hidden />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="type-heading truncate">{s.name}</span>
                          <span className="type-caption truncate text-(--muted)">{s.category}</span>
                        </span>
                        <span
                          className={`type-caption shrink-0 rounded-(--radius-pill) px-(--space-12) py-(--space-4) ${s.isOpen ? 'bg-(--tint) text-(--brand)' : 'bg-(--ground) text-(--muted)'}`}
                        >
                          {s.isOpen ? t.home.open : t.home.closed}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          </>
        )}

        {recent.length > 0 && (
          <section id="orders" className="flex scroll-mt-(--space-16) flex-col gap-(--space-12)">
            <h2 className="type-title">{t.home.recent}</h2>
            <ul className="flex flex-col gap-(--space-8)">
              {recent.map((o) => {
                const status = statuses[o.trackingToken];
                return (
                  <li key={o.trackingToken}>
                    <Link to={`/track/${o.trackingToken}`} className="c-card flex items-center gap-(--space-12)">
                      <span className="type-heading flex-1">
                        {t.client.orderTitle} <span dir="ltr">#{o.code}</span>
                      </span>
                      {status && (
                        <span
                          className={`type-caption rounded-(--radius-pill) px-(--space-12) py-(--space-4) ${isActiveOrder(status) ? 'bg-(--accent) text-(--ink)' : 'bg-(--ground) text-(--muted)'}`}
                        >
                          {t.status[status]}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
