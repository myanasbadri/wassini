import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { getCachedSettings, getRecentOrders } from '../lib/storage.js';
import { trackWhatsappUrl } from '../lib/whatsapp.js';
import { formatDateTime, telUrl } from '../lib/format.js';
import StatusTimeline from '../components/StatusTimeline.jsx';
import { ErrorBox, ItemsList, Loading, Money, Totals } from '../components/ui.jsx';
import { t } from '../text.js';

export default function Track() {
  const { token } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api(`/api/track/${token}`);
      setOrder(d.order);
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, [token]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefetch('order:changed', load, { trackingToken: token });

  const act = async (path, body) => {
    setBusy(true);
    try {
      const d = await api(`/api/track/${token}/${path}`, { method: 'POST', body });
      setOrder(d.order);
      setError(null);
    } catch (err) {
      setError(err);
      load();
    } finally {
      setBusy(false);
    }
  };
  const cancel = () => window.confirm(t.track.cancelConfirm) && act('cancel', { reason: 'other' });

  if (error?.status === 404) return <p className="card text-lg">{t.track.notFound}</p>;
  if (!order) {
    const wa = getCachedSettings()?.whatsappNumber;
    return error ? (
      <div className="space-y-3">
        <ErrorBox error={error} onRetry={load} />
        {wa && (
          <a href={trackWhatsappUrl(wa, getRecentOrders().find((o) => o.trackingToken === token)?.code ?? '')} target="_blank" rel="noreferrer" className="btn-green w-full">
            {t.track.whatsapp}
          </a>
        )}
      </div>
    ) : (
      <Loading />
    );
  }

  const phone = order.livreur?.phone || order.servicePhone;
  const isRamadan = order.type === 'ramadan';

  return (
    <div className="space-y-4">
      <div className="card flex items-center justify-between">
        <div>
          <p className="text-slate-500">{t.track.code}</p>
          <p className="text-3xl font-bold tracking-widest" dir="ltr">
            {order.code}
          </p>
        </div>
        {phone && (
          <a href={telUrl(phone)} className="btn-green">
            📞 {order.livreur?.phone ? t.track.callLivreur : t.track.callService}
          </a>
        )}
      </div>

      {error && <ErrorBox error={error} />}

      {order.isLate && (
        <div className="card space-y-3 border-2 border-amber-300 bg-amber-50">
          <p className="font-semibold">{t.track.late}</p>
          <button disabled={busy} onClick={cancel} className="btn-danger w-full">
            {t.track.cancel}
          </button>
        </div>
      )}

      {isRamadan && order.priceStatus === 'awaiting_approval' && order.status === 'accepted' && (
        <div className="card space-y-3 border-2 border-brand">
          <p className="text-lg font-bold">{t.track.priceTitle}</p>
          <p>
            {t.track.priceText} <Money value={order.estimatedItemsTotal} />
          </p>
          <p className="text-xl font-bold">
            {t.track.priceReal} <Money value={order.itemsTotal} />
          </p>
          <button disabled={busy} onClick={() => act('price', { decision: 'approve' })} className="btn-big">
            {t.track.approve}
          </button>
          <button disabled={busy} onClick={() => window.confirm(t.track.refuseConfirm) && act('price', { decision: 'refuse' })} className="btn-danger w-full">
            {t.track.refuse}
          </button>
        </div>
      )}

      <section className="card">
        <StatusTimeline status={order.status} history={order.statusHistory} />
        {order.requestedFor && (
          <p className="mt-2 text-slate-600">
            {t.track.requestedFor} {formatDateTime(order.requestedFor)}
          </p>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">
          {t.track.items} {order.shop && <span className="font-normal text-slate-500">· {order.shop.name}</span>}
        </h2>
        <ItemsList items={order.items} />
        <Totals
          itemsTotal={order.itemsTotal}
          deliveryFee={order.deliveryFee}
          total={order.total}
          estimate={isRamadan && order.priceStatus !== 'approved'}
        />
        <p className="text-slate-600">💵 {t.cart.cash}</p>
      </section>

      {order.canCancel && !order.isLate && (
        <button disabled={busy} onClick={cancel} className="btn-danger w-full">
          {t.track.cancel}
        </button>
      )}

      <p className="text-center text-sm text-slate-500">{t.track.saveLink}</p>
      {order.whatsappNumber && (
        <a href={trackWhatsappUrl(order.whatsappNumber, order.code)} target="_blank" rel="noreferrer" className="btn-outline w-full">
          {t.track.whatsapp}
        </a>
      )}
    </div>
  );
}
