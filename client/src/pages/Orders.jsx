import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api.js';
import { useAuth } from '../auth.jsx';
import { getRecentOrders } from '../lib/storage.js';
import { isActiveOrder } from '../lib/orderProgress.js';
import { formatDateTime } from '../lib/format.js';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { t } from '../text.js';

// Tracking calls for orders known only on this phone (the tracking route is rate limited).
const MAX_LOCAL_LOOKUPS = 10;

/**
 * Order history: the account's orders when logged in, plus the ones saved on this phone.
 * Each row links to its tracking page.
 */
export default function Orders() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const mine = user ? (await api('/api/orders/mine')).orders : [];
      const known = new Set(mine.map((o) => o.trackingToken));
      const local = getRecentOrders().filter((o) => !known.has(o.trackingToken));
      const looked = await Promise.allSettled(local.slice(0, MAX_LOCAL_LOOKUPS).map((o) => api(`/api/track/${o.trackingToken}`)));
      const fromPhone = local.map((o, i) => {
        const d = looked[i]?.status === 'fulfilled' ? looked[i].value.order : null;
        return {
          code: o.code,
          trackingToken: o.trackingToken,
          type: d?.type ?? 'shop',
          shopName: d?.shop?.name ?? null,
          status: d?.status ?? null,
          total: d?.total ?? null,
          createdAt: d?.createdAt ?? (o.at ? new Date(o.at).toISOString() : null),
        };
      });
      const all = [...mine, ...fromPhone].sort((a, b) => new Date(b.createdAt ?? 0) - new Date(a.createdAt ?? 0));
      setOrders(all);
    } catch (err) {
      setError(err);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  const title = (o) => o.shopName ?? (o.type === 'errand' ? t.orders.errand : o.type === 'ramadan' ? t.orders.ramadan : t.client.orderTitle);

  return (
    <main className="mx-auto flex max-w-[640px] flex-col gap-(--space-16) px-(--space-20) py-(--space-24)">
      <h1 className="type-display">{t.orders.title}</h1>

      {!user && !authLoading && (
        <p className="c-card type-caption flex items-center gap-(--space-12) text-(--muted)">
          <span className="flex-1">{t.orders.loginHint}</span>
          <Link to="/login" className="type-label shrink-0 rounded-(--radius-control) bg-(--tint) px-(--space-16) py-(--space-8) text-(--brand)">
            {t.orders.login}
          </Link>
        </p>
      )}

      {error && <ErrorBox error={error} onRetry={load} />}
      {!orders && !error && <Loading />}
      {orders?.length === 0 && <p className="text-(--muted)">{t.orders.empty}</p>}

      {orders?.length > 0 && (
        <ul className="flex flex-col gap-(--space-8)">
          {orders.map((o) => (
            <li key={o.trackingToken}>
              <Link to={`/track/${o.trackingToken}`} className="c-card flex items-center gap-(--space-12)">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-heading truncate">{title(o)}</span>
                  <span className="type-caption text-(--muted)">
                    <span dir="ltr">#{o.code}</span>
                    {o.createdAt && ` · ${formatDateTime(o.createdAt)}`}
                    {o.total != null && (
                      <>
                        {' · '}
                        <Money value={o.total} />
                      </>
                    )}
                  </span>
                </span>
                {o.status && (
                  <span
                    className={`type-caption shrink-0 rounded-(--radius-pill) px-(--space-12) py-(--space-4) ${isActiveOrder(o.status) ? 'bg-(--accent) text-(--ink)' : 'bg-(--ground) text-(--muted)'}`}
                  >
                    {t.status[o.status]}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
