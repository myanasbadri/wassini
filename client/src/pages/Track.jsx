import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ChevronRight, Motorbike, Phone } from 'lucide-react';
import { api } from '../lib/api.js';
import { useLiveRefetch } from '../lib/socket.js';
import { getCachedSettings, getRecentOrders } from '../lib/storage.js';
import { trackWhatsappUrl } from '../lib/whatsapp.js';
import { formatDateTime, formatQty, telUrl } from '../lib/format.js';
import StatusTimeline from '../components/StatusTimeline.jsx';
import RouteLine from '../components/client/RouteLine.jsx';
import { ErrorBox, Loading, Money } from '../components/ui.jsx';
import { t } from '../text.js';

const pageCls = 'mx-auto flex max-w-[640px] flex-col gap-(--space-16) px-(--space-20) pb-(--space-24) pt-(--space-8)';
const ghostBtn = 'type-heading flex min-h-[50px] w-full items-center justify-center rounded-(--radius-control) px-(--space-20) py-(--space-12) disabled:opacity-50';

function TopBar({ code }) {
  return (
    <div className="mx-auto flex max-w-[640px] items-center gap-(--space-12) px-(--space-20) pb-(--space-12) pt-(--space-20)">
      <Link to="/" aria-label={t.client.back} className="-m-(--space-12) flex p-(--space-12)">
        <ChevronRight size={24} strokeWidth={2} aria-hidden />
      </Link>
      <h1 className="type-title flex-1">
        {t.client.orderTitle} {code && <span dir="ltr">#{code}</span>}
      </h1>
    </div>
  );
}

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

  if (error?.status === 404)
    return (
      <>
        <TopBar />
        <div className={pageCls}>
          <p className="c-card">{t.track.notFound}</p>
        </div>
      </>
    );
  if (!order) {
    const wa = getCachedSettings()?.whatsappNumber;
    const code = getRecentOrders().find((o) => o.trackingToken === token)?.code ?? '';
    return (
      <>
        <TopBar code={code} />
        <div className={pageCls}>
          {error ? (
            <>
              <ErrorBox error={error} onRetry={load} />
              {wa && (
                <a href={trackWhatsappUrl(wa, code)} target="_blank" rel="noreferrer" className={`${ghostBtn} bg-(--brand) text-(--onbrand)`}>
                  {t.track.whatsapp}
                </a>
              )}
            </>
          ) : (
            <Loading />
          )}
        </div>
      </>
    );
  }

  const isRamadan = order.type === 'ramadan';
  const shopName = order.shop?.name ?? t.client.market;
  const callPhone = order.livreur?.phone || order.servicePhone;
  const cancelled = order.status === 'cancelled';

  return (
    <>
      <TopBar code={order.code} />
      <div className={pageCls}>
        {error && <ErrorBox error={error} />}

        {!cancelled && (
          <section className="flex flex-col gap-(--space-12) rounded-(--radius-card) bg-(--brand) p-(--space-20) text-(--onbrand)" aria-live="polite">
            <h2 className="type-title">{t.client.headline[order.status]}</h2>
            <p className="text-(--onbrand-muted)">{t.client.subline[order.status].replace('{shop}', shopName)}</p>
            <RouteLine status={order.status} tone="brand" />
          </section>
        )}

        {order.isLate && (
          <section className="flex flex-col gap-(--space-12) rounded-(--radius-card) bg-(--accent) p-(--space-16)">
            <p className="type-label">{t.track.late}</p>
            <button disabled={busy} onClick={cancel} className={`${ghostBtn} bg-(--surface) text-(--danger)`}>
              {t.client.cancel}
            </button>
          </section>
        )}

        {isRamadan && order.priceStatus === 'awaiting_approval' && order.status === 'accepted' && (
          <section className="c-card flex flex-col gap-(--space-12) border-2 border-(--brand)">
            <h2 className="type-heading">{t.track.priceTitle}</h2>
            <p>
              {t.track.priceText} <Money value={order.estimatedItemsTotal} />
            </p>
            <p className="type-title">
              {t.track.priceReal} <Money value={order.itemsTotal} />
            </p>
            <button disabled={busy} onClick={() => act('price', { decision: 'approve' })} className={`${ghostBtn} bg-(--brand) text-(--onbrand)`}>
              {t.track.approve}
            </button>
            <button
              disabled={busy}
              onClick={() => window.confirm(t.track.refuseConfirm) && act('price', { decision: 'refuse' })}
              className={`${ghostBtn} bg-(--ground) text-(--danger)`}
            >
              {t.track.refuse}
            </button>
          </section>
        )}

        <StatusTimeline status={order.status} history={order.statusHistory} />

        {(order.livreur || callPhone) && !cancelled && (
          <section className="c-card flex items-center gap-(--space-12)">
            <span className="flex shrink-0 rounded-(--radius-pill) bg-(--tint) p-(--space-12) text-(--brand)">
              <Motorbike size={24} strokeWidth={1.75} className="-scale-x-100" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="type-heading">{order.livreur ? t.client.yourDriver : t.track.callService}</span>
              <span className="type-caption truncate text-(--muted)">
                {order.livreur ? [order.livreur.name, t.client.onMotorbike].filter(Boolean).join(' · ') : t.appName}
              </span>
            </span>
            {callPhone && (
            <a
              href={telUrl(callPhone)}
              className="type-label flex min-h-12 shrink-0 items-center gap-(--space-8) rounded-(--radius-control) bg-(--brand) px-(--space-16) py-(--space-12) text-(--onbrand)"
            >
              <Phone size={20} strokeWidth={1.75} aria-hidden />
              {order.livreur ? t.client.callHim : t.track.call}
            </a>
            )}
          </section>
        )}

        <section className="c-card flex flex-col gap-(--space-8)">
          <h2 className="type-heading">
            {t.client.summary}
            <span className="type-caption ms-(--space-8) text-(--muted)">· {shopName}</span>
          </h2>
          <ul className="flex flex-col gap-(--space-8)">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex items-center gap-(--space-12)">
                <span className="min-w-0 flex-1">
                  {i.name}، {formatQty(i.quantity, i.unit)}
                </span>
                <Money value={Math.round(i.unitPrice * i.quantity)} />
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-(--space-12) text-(--muted)">
            <span className="flex-1">{t.cart.delivery}</span>
            <Money value={order.deliveryFee} />
          </p>
          <hr className="border-(--line)" />
          <p className="type-heading flex items-center gap-(--space-12)">
            <span className="flex-1">
              {t.cart.total}
              {isRamadan && order.priceStatus !== 'approved' && (
                <span className="type-caption ms-(--space-8) rounded-(--radius-pill) bg-(--accent) px-(--space-8) py-(--space-4)">{t.cart.estimate}</span>
              )}
            </span>
            <Money value={order.total} />
          </p>
          <p className="type-caption text-(--muted)">{t.client.cash}</p>
          {order.requestedFor && (
            <p className="type-caption text-(--muted)">
              {t.track.requestedFor} {formatDateTime(order.requestedFor)}
            </p>
          )}
        </section>

        {order.canCancel && !order.isLate && (
          <button disabled={busy} onClick={cancel} className={`${ghostBtn} bg-(--ground) text-(--danger)`}>
            {t.client.cancel}
          </button>
        )}

        <p className="type-caption text-center text-(--muted)">{t.track.saveLink}</p>
        {order.whatsappNumber && (
          <a
            href={trackWhatsappUrl(order.whatsappNumber, order.code)}
            target="_blank"
            rel="noreferrer"
            className={`${ghostBtn} border border-(--line) bg-(--surface) text-(--brand)`}
          >
            {t.track.whatsapp}
          </a>
        )}
      </div>
    </>
  );
}
