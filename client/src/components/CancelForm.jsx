import { useState } from 'react';
import { t } from '../text.js';

const REASONS = ['shop_closed', 'product_unavailable', 'client_not_answering', 'other'];

/** Cancel with a required reason. */
export default function CancelForm({ onCancel, busy }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-danger w-full">
        {t.livreur.cancelOrder}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-2xl border-2 border-red-200 p-3">
      <p className="font-bold">{t.livreur.reason}</p>
      {REASONS.map((r) => (
        <label key={r} className="flex min-h-11 items-center gap-3">
          <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="h-5 w-5" />
          {t.cancelReasons[r]}
        </label>
      ))}
      <div className="flex gap-2">
        <button disabled={!reason || busy} onClick={() => onCancel(reason)} className="btn-danger flex-1">
          {t.livreur.cancelOrder}
        </button>
        <button onClick={() => setOpen(false)} className="btn-outline">
          {t.close}
        </button>
      </div>
    </div>
  );
}
