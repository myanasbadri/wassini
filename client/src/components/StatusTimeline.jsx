import { t } from '../text.js';
import { formatTime } from '../lib/format.js';

const STEPS = ['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered'];

export default function StatusTimeline({ status, history }) {
  const timeOf = (s) => history.findLast?.((h) => h.status === s)?.at ?? [...history].reverse().find((h) => h.status === s)?.at;
  if (status === 'cancelled') {
    const last = history.at(-1);
    return (
      <div className="rounded-2xl bg-slate-200 p-4 text-lg font-bold">
        {t.status.cancelled} · {formatTime(last?.at)}
        {last?.reason && (
          <p className="mt-1 text-base font-normal">
            {t.track.cancelledBecause} {t.cancelReasons[last.reason]}
          </p>
        )}
      </div>
    );
  }
  const current = STEPS.indexOf(status);
  return (
    <ol className="space-y-0">
      {STEPS.map((s, i) => {
        const done = i <= current;
        const isCurrent = i === current;
        return (
          <li key={s} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={`mt-1 h-5 w-5 rounded-full border-4 ${done ? 'border-brand bg-brand' : 'border-slate-300 bg-white'} ${isCurrent ? 'ring-4 ring-teal-200' : ''}`}
              />
              {i < STEPS.length - 1 && <span className={`w-1 flex-1 ${i < current ? 'bg-brand' : 'bg-slate-200'}`} style={{ minHeight: 28 }} />}
            </div>
            <div className={`pb-3 ${done ? '' : 'text-slate-400'} ${isCurrent ? 'text-lg font-bold' : ''}`}>
              {t.status[s]}
              {done && <span className="ms-2 text-sm font-normal text-slate-500">{formatTime(timeOf(s))}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
