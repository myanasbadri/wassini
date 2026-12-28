import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api.js';
import { cacheSettings, getRecentOrders } from '../lib/storage.js';
import { ErrorBox, Loading } from '../components/ui.jsx';
import { t } from '../text.js';

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const recent = getRecentOrders();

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

  return (
    <div className="space-y-5">
      <section>
        <h1 className="text-2xl font-bold">{t.tagline}</h1>
      </section>

      {recent.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-bold">{t.home.recent}</h2>
          <ul className="flex flex-wrap gap-2">
            {recent.map((o) => (
              <li key={o.trackingToken}>
                <Link to={`/track/${o.trackingToken}`} className="btn-outline min-h-10 text-base" dir="ltr">
                  {o.code}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && <ErrorBox error={error} onRetry={load} />}
      {!data && !error && <Loading />}

      {data && (
        <>
          {!data.settings.isServiceOpen && <p className="rounded-2xl bg-amber-100 p-4 font-semibold text-amber-900">{t.home.serviceClosed}</p>}

          {data.hasRamadan && (
            <Link to="/ramadan" className="card block border-2 border-amber-300 bg-amber-50">
              <p className="text-xl font-bold">{t.home.ramadanTitle}</p>
              <p>{t.home.ramadanText}</p>
            </Link>
          )}

          <section className="space-y-3">
            <h2 className="text-xl font-bold">{t.home.title}</h2>
            {data.shops.length === 0 && <p>{t.home.noShops}</p>}
            {data.shops.map((s) => (
              <Link key={s.id} to={`/shops/${s.id}`} className={`card flex items-center justify-between gap-3 ${s.isOpen ? '' : 'opacity-60'}`}>
                <div>
                  <p className="text-lg font-bold">{s.name}</p>
                  <p className="text-slate-500">{s.category}</p>
                </div>
                <span className={`badge ${s.isOpen ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-600'}`}>
                  {s.isOpen ? t.home.open : t.home.closed}
                </span>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
