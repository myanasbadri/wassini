import { Check, Motorbike } from 'lucide-react';
import { t } from '../text.js';
import { formatTime } from '../lib/format.js';
import { STEPS, stepState, timeOfStatus } from '../lib/orderProgress.js';
import { STEP_ICONS } from './client/stepIcons.js';

/** Figma "Order step" list (docs/design.md). Cancelled orders show a box with the reason. */
export default function StatusTimeline({ status, history }) {
  if (status === 'cancelled') {
    const last = history.at(-1);
    return (
      <div className="c-card flex flex-col gap-(--space-4)">
        <p className="type-heading">
          {t.status.cancelled} · {formatTime(last?.at)}
        </p>
        {last?.reason && (
          <p className="text-(--muted)">
            {t.track.cancelledBecause} {t.cancelReasons[last.reason]}
          </p>
        )}
      </div>
    );
  }
  return (
    <ol className="c-card flex flex-col">
      {STEPS.map((s, i) => {
        const state = stepState(i, status);
        const Icon = STEP_ICONS[s];
        const at = state === 'next' ? null : timeOfStatus(history, s);
        const isLast = i === STEPS.length - 1;
        return (
          <li key={s} className="flex items-start gap-(--space-12)" aria-current={state === 'current' ? 'step' : undefined}>
            <span className="flex shrink-0 flex-col items-center">
              <span
                className={`flex size-[28px] items-center justify-center rounded-(--radius-pill) ${
                  state === 'done'
                    ? 'bg-(--brand) text-(--onbrand)'
                    : state === 'current'
                      ? 'bg-(--accent) text-(--brand)'
                      : 'border border-(--line) bg-(--surface)'
                }`}
              >
                {state === 'done' && <Check size={16} strokeWidth={2.5} aria-hidden />}
                {state === 'current' && <Icon size={16} strokeWidth={2} aria-hidden className={Icon === Motorbike ? '-scale-x-100' : ''} />}
              </span>
              {!isLast && <span className={`h-[28px] w-[2px] ${state === 'done' ? 'bg-(--brand)' : 'bg-(--line)'}`} />}
            </span>
            <span
              className={`flex-1 ${state === 'current' ? 'type-heading' : 'type-body'} ${state === 'next' ? 'text-(--muted)' : 'text-(--ink)'}`}
            >
              {t.client.steps[s]}
            </span>
            <span className="type-caption shrink-0 text-(--muted)">{at ? formatTime(at) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
