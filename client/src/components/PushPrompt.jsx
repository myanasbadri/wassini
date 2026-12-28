import { useState } from 'react';
import { enablePush, pushState } from '../lib/push.js';
import { t } from '../text.js';

/** Asks for notifications only after a tap, with a short explanation. */
export default function PushPrompt() {
  const [state, setState] = useState(() => pushState());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (state === 'granted') return <p className="text-sm text-green-700">{t.push.enabled}</p>;

  const onClick = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setState(await enablePush());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card border-sky-200 bg-sky-50">
      <p className="font-bold">🔔 {t.push.title}</p>
      {state === 'ios_needs_install' ? (
        <p className="mt-1">{t.push.ios}</p>
      ) : state === 'unsupported' ? (
        <p className="mt-1">{t.push.unsupported}</p>
      ) : state === 'denied' ? (
        <p className="mt-1">{t.push.denied}</p>
      ) : (
        <>
          <p className="mt-1">{t.push.explain}</p>
          <button onClick={onClick} disabled={busy} className="btn-primary mt-3">
            {t.push.enable}
          </button>
        </>
      )}
      {failed && <p className="mt-2 text-red-700">{t.push.failed}</p>}
    </div>
  );
}
