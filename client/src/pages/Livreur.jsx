import { useCallback, useState } from 'react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import PushPrompt from '../components/PushPrompt.jsx';
import StaffOrder from '../components/StaffOrder.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { formatMillimes } from '../lib/money.js';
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

  const setOnline = async () => {
    try {
      const { user } = await api('/api/livreur/me', { method: 'PATCH', body: { isOnline: !mine.isOnline } });
      setMine((m) => ({ ...m, isOnline: user.isOnline }));
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-5">
      <PushPrompt />
      {error && <ErrorBox error={error} onRetry={load} />}

      <button onClick={setOnline} className={`btn-big ${mine.isOnline ? '' : '!bg-slate-500'}`}>
        {mine.isOnline ? `🟢 ${t.livreur.online} · ${t.livreur.goOffline}` : `⚫ ${t.livreur.offline} · ${t.livreur.goOnline}`}
      </button>

      <section className="card space-y-3 bg-teal-50">
        {[
          ['today', t.livreur.today],
          ['week', t.livreur.week],
        ].map(([k, label]) => (
          <div key={k} className="grid grid-cols-[auto_1fr_1fr_1fr] items-center gap-3 text-center">
            <p className="text-start font-bold">{label}</p>
            <div>
              <p className="text-2xl font-bold">{mine[k].delivered}</p>
              <p className="text-sm text-slate-600">{t.livreur.deliveredCount}</p>
            </div>
            <div>
              <Money value={mine[k].fees} className="text-xl font-bold" />
              <p className="text-sm text-slate-600">{t.livreur.earned}</p>
            </div>
            <div>
              <Money value={mine[k].cash} className="text-xl font-bold" />
              <p className="text-sm text-slate-600">{t.livreur.cash}</p>
            </div>
          </div>
        ))}
        {mine.unsettledCash > 0 && (
          <p className="rounded-xl bg-white p-3 font-semibold">💵 {t.livreur.unsettled.replace('{amount}', formatMillimes(mine.unsettledCash))}</p>
        )}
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
