import { useCallback, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import PushPrompt from '../components/PushPrompt.jsx';
import StaffOrder from '../components/StaffOrder.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { t } from '../text.js';

export default function Livreur() {
  const [pending, setPending] = useState(null);
  const [mine, setMine] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [p, m] = await Promise.all([api('/api/livreur/orders/pending'), api('/api/livreur/orders/mine')]);
      setPending(p.orders);
      setMine(m);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);
  useLiveRefetch('orders:changed', load);

  if (!mine) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;

  return (
    <div className="space-y-5">
      <PushPrompt />
      {error && <ErrorBox error={error} onRetry={load} />}

      <section className="card grid grid-cols-2 gap-3 bg-teal-50 text-center">
        <div>
          <p className="text-slate-600">{t.livreur.cashToday}</p>
          <Money value={mine.today.cash} className="text-2xl font-bold" />
        </div>
        <div>
          <p className="text-slate-600">{t.livreur.deliveredToday}</p>
          <p className="text-2xl font-bold">{mine.today.delivered}</p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">
          {t.livreur.myOrders} ({mine.orders.length})
        </h2>
        {mine.orders.length === 0 && <p className="text-slate-500">{t.livreur.noMine}</p>}
        {mine.orders.map((o) => (
          <StaffOrder key={o.id} order={o} role="livreur" onChanged={load} />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">
          {t.livreur.newOrders} ({pending.length})
        </h2>
        {pending.length === 0 && <p className="text-slate-500">{t.livreur.noNew}</p>}
        {pending.map((o) => (
          <StaffOrder key={o.id} order={o} role="livreur" onChanged={load} />
        ))}
      </section>
    </div>
  );
}
