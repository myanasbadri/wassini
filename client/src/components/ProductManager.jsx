import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { millimesToInput, parseDinars } from '../lib/money.js';
import { t } from '../text.js';
import { ErrorBox, Loading, Money, Toggle } from './ui.jsx';
import ProductImage from './ProductImage.jsx';
import { uploadProductPhoto } from '../lib/upload.js';
import OptionGroupsField, { groupsFromForm, groupsToForm } from './OptionGroupsField.jsx';

/** Product list with price edit and availability switch. Used by shops and admins. */
export default function ProductManager({ listUrl, createUrl, patchUrl, withOptions = true }) {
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
      <ProductForm onSubmit={create} submitLabel={t.products.add} withOptions={withOptions} />
      {products.map((p) =>
        editing === p.id ? (
          <ProductForm
            key={p.id}
            initial={p}
            withOptions={withOptions}
            submitLabel={t.save}
            onCancel={() => setEditing(null)}
            onSubmit={async (body) => (await patch(p.id, body)) && setEditing(null)}
          />
        ) : (
          <div key={p.id} className={`card flex flex-wrap items-center gap-3 ${p.isAvailable ? '' : 'opacity-70'}`}>
            <ProductImage url={p.imageUrl} size={56} />
            <div className="flex-1">
              <p className="font-bold">{p.name}</p>
              <p>
                <Money value={p.price} /> / {t.units[p.unit]}
              </p>
              {p.optionGroups?.length > 0 && (
                <p className="text-sm text-slate-500">{p.optionGroups.map((g) => g.name).join('، ')}</p>
              )}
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

function ProductForm({ initial, onSubmit, onCancel, submitLabel, withOptions }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(initial ? millimesToInput(initial.price) : '');
  const [unit, setUnit] = useState(initial?.unit ?? 'piece');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [open, setOpen] = useState(Boolean(initial));
  const [invalid, setInvalid] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [groups, setGroups] = useState(() => groupsToForm(initial?.optionGroups));
  const [groupsInvalid, setGroupsInvalid] = useState(false);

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
    if (!imageUrl.trim()) return setPhotoError(t.products.photoRequired);
    const optionGroups = groupsFromForm(groups);
    setGroupsInvalid(optionGroups === null);
    if (optionGroups === null) return;
    const ok = await onSubmit({ name: name.trim(), price: millimes, unit, imageUrl: imageUrl.trim(), ...(withOptions && { optionGroups }) });
    if (ok && !initial) {
      setName('');
      setPrice('');
      setImageUrl('');
      setGroups([]);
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
      <PhotoField imageUrl={imageUrl} setImageUrl={setImageUrl} error={photoError} setError={setPhotoError} />
      {withOptions && <OptionGroupsField groups={groups} setGroups={setGroups} invalid={groupsInvalid} />}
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

/** Every product has a picture: take or pick a photo (uploaded to Cloudinary), or paste a link. */
function PhotoField({ imageUrl, setImageUrl, error, setError }) {
  const input = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [showLink, setShowLink] = useState(false);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError(t.products.photoNotImage);
    setError('');
    setUploading(true);
    try {
      setImageUrl(await uploadProductPhoto(file));
    } catch (err) {
      if (err.code === 'uploads_disabled') {
        setShowLink(true);
        setError(t.products.uploadsDisabled);
      } else setError(err.status === 0 ? t.offline : t.products.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <span className="label">{t.products.photo}</span>
      <div className="flex items-center gap-3">
        <ProductImage url={imageUrl} size={88} />
        <div className="flex flex-1 flex-col gap-2">
          <button type="button" onClick={() => input.current?.click()} disabled={uploading} className="btn-outline">
            📷 {uploading ? t.products.uploading : imageUrl ? t.products.changePhoto : t.products.addPhoto}
          </button>
          <input ref={input} type="file" accept="image/*" onChange={pick} className="hidden" />
          {!showLink && (
            <button type="button" onClick={() => setShowLink(true)} className="text-start text-sm text-slate-500 underline">
              {t.products.orLink}
            </button>
          )}
        </div>
      </div>
      {showLink && (
        <input
          className="input"
          dir="ltr"
          type="url"
          aria-label={t.products.imageUrl}
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="https://"
        />
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
