import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { millimesToInput, parseDinars } from '../lib/money.js';
import { t } from '../text.js';
import { ErrorBox, Loading, Money, Toggle } from './ui.jsx';

/** Product list with price edit and availability switch. Used by shops and admins. */
export default function ProductManager({ listUrl, createUrl, patchUrl }) {
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    api(listUrl).then((d) => setProducts(d.products), setError);
  }, [listUrl]);
  useEffect(load, [load]);

  const patch = async (id, body) => {
    setError(null);
    try {
      const { product } = await api(patchUrl(id), { method: 'PATCH', body });
      setProducts((ps) => ps.map((p) => (p.id === id ? product : p)));
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  };

  const create = async (body) => {
    setError(null);
    try {
      const { product } = await api(createUrl, { method: 'POST', body });
      setProducts((ps) => [...ps, product].sort((a, b) => a.name.localeCompare(b.name)));
      return true;
    } catch (err) {
      setError(err);
      return false;
    }
  };

  if (!products) return error ? <ErrorBox error={error} onRetry={load} /> : <Loading />;

  return (
    <div className="space-y-3">
      <ErrorBox error={error} />
      <ProductForm onSubmit={create} submitLabel={t.products.add} />
      {products.map((p) =>
        editing === p.id ? (
          <ProductForm
            key={p.id}
            initial={p}
            submitLabel={t.save}
            onCancel={() => setEditing(null)}
            onSubmit={async (body) => (await patch(p.id, body)) && setEditing(null)}
          />
        ) : (
          <div key={p.id} className={`card flex flex-wrap items-center justify-between gap-3 ${p.isAvailable ? '' : 'opacity-70'}`}>
            <div>
              <p className="font-bold">{p.name}</p>
              <p>
                <Money value={p.price} /> / {t.units[p.unit]}
              </p>
            </div>
            <div className="flex gap-2">
              <Toggle
                checked={p.isAvailable}
                onChange={(v) => patch(p.id, { isAvailable: v })}
                labelOn={t.products.available}
                labelOff={t.products.unavailable}
              />
              <button onClick={() => setEditing(p.id)} className="btn-outline">
                {t.products.edit}
              </button>
            </div>
          </div>
        ),
      )}
    </div>
  );
}

function ProductForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(initial ? millimesToInput(initial.price) : '');
  const [unit, setUnit] = useState(initial?.unit ?? 'piece');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [open, setOpen] = useState(Boolean(initial));
  const [invalid, setInvalid] = useState(false);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="btn-outline w-full">
        + {submitLabel}
      </button>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    const millimes = parseDinars(price);
    if (millimes === null || !name.trim()) return setInvalid(true);
    setInvalid(false);
    const ok = await onSubmit({ name: name.trim(), price: millimes, unit, imageUrl: imageUrl.trim() });
    if (ok && !initial) {
      setName('');
      setPrice('');
      setImageUrl('');
      setOpen(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-3 border-brand">
      <div>
        <label className="label">{t.products.name}</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </div>
      <div className="flex gap-3">
        <div className="flex-1">
          <label className="label">{t.products.price}</label>
          <input className="input" inputMode="decimal" dir="ltr" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1,500" required />
        </div>
        <div>
          <label className="label">{t.products.unit}</label>
          <select className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="piece">{t.units.piece}</option>
            <option value="kg">{t.units.kg}</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label">{t.products.imageUrl}</label>
        <input className="input" dir="ltr" type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://" />
      </div>
      {invalid && <p className="text-red-700">{t.products.invalidPrice}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1">{submitLabel}</button>
        <button type="button" onClick={() => (onCancel ? onCancel() : setOpen(false))} className="btn-outline">
          {t.close}
        </button>
      </div>
    </form>
  );
}
