import { useState } from 'react';
import { t } from '../text.js';

const round = (n) => Math.round(n * 1e6) / 1e6;

/**
 * "Use my GPS position" for checkout. The point goes only to our API (driver and admin map link),
 * never to an outside service. value: { lat, lng, accuracy } | null.
 */
export default function LocationPicker({ value, onChange }) {
  const [state, setState] = useState('idle'); // idle | locating | error
  const [error, setError] = useState('');

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setState('error');
      setError(t.cart.gpsUnsupported);
      return;
    }
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange({ lat: round(coords.latitude), lng: round(coords.longitude), accuracy: Math.round(coords.accuracy) });
        setState('idle');
      },
      (err) => {
        setState('error');
        setError(err.code === err.PERMISSION_DENIED ? t.cart.gpsDenied : t.cart.gpsUnavailable);
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 },
    );
  };

  if (value) {
    return (
      <div role="status" className="space-y-1 rounded-xl border-2 border-green-300 bg-green-50 p-3 text-green-900">
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold">{t.cart.gpsSaved}</p>
          <button type="button" onClick={() => onChange(null)} className="btn-outline min-h-10 shrink-0 px-3 text-base">
            {t.cart.gpsRemove}
          </button>
        </div>
        {value.accuracy > 0 && <p className="text-sm">{t.cart.gpsAccuracy.replace('{m}', value.accuracy)}</p>}
        <p className="text-sm">{t.cart.gpsHintAfter}</p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button type="button" onClick={locate} disabled={state === 'locating'} className="btn-outline w-full">
        📍 {state === 'locating' ? t.cart.gpsLocating : t.cart.gps}
      </button>
      {state === 'error' && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
