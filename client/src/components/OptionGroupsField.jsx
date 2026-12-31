import { millimesToInput, parseDinars } from '../lib/money.js';
import { t } from '../text.js';

const MAX_GROUPS = 5;
const MAX_CHOICES = 12;
const newChoice = () => ({ name: '', extra: '' });
const newGroup = () => ({ name: '', required: true, choices: [newChoice(), newChoice()] });

/** Product option groups as the form edits them: prices as typed dinars. Ids are kept so carts stay valid. */
export const groupsToForm = (groups = []) =>
  groups.map((g) => ({
    id: g.id,
    name: g.name,
    required: g.required,
    choices: g.choices.map((c) => ({ id: c.id, name: c.name, extra: c.extra ? millimesToInput(c.extra) : '' })),
  }));

/** Form groups -> API body, or null when something is missing (a name, 2 choices, a valid extra price). */
export function groupsFromForm(groups) {
  const out = [];
  for (const g of groups) {
    const choices = [];
    for (const c of g.choices) {
      const extra = c.extra.trim() === '' ? 0 : parseDinars(c.extra);
      if (!c.name.trim() || extra === null) return null;
      choices.push({ ...(c.id && { id: c.id }), name: c.name.trim(), extra });
    }
    if (!g.name.trim() || choices.length < 2) return null;
    out.push({ ...(g.id && { id: g.id }), name: g.name.trim(), required: g.required, choices });
  }
  return out;
}

/** "Choose one" groups of a product (e.g. Type: Thon, Kebab +1,5). */
export default function OptionGroupsField({ groups, setGroups, invalid }) {
  const tx = t.products.options;
  const setGroup = (gi, patch) => setGroups(groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const setChoice = (gi, ci, patch) => setGroup(gi, { choices: groups[gi].choices.map((c, i) => (i === ci ? { ...c, ...patch } : c)) });

  return (
    <fieldset className="space-y-2">
      <legend className="label">{tx.title}</legend>
      <p className="text-sm text-slate-500">{tx.hint}</p>
      {groups.map((g, gi) => (
        <div key={g.id ?? `new-${gi}`} className="space-y-2 rounded-xl border-2 border-slate-200 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <label className="label" htmlFor={`og-${gi}`}>
                {tx.groupName}
              </label>
              <input
                id={`og-${gi}`}
                className="input"
                value={g.name}
                maxLength={40}
                placeholder={tx.groupPlaceholder}
                onChange={(e) => setGroup(gi, { name: e.target.value })}
              />
            </div>
            <label className="flex min-h-12 items-center gap-2">
              <input type="checkbox" className="size-5" checked={g.required} onChange={(e) => setGroup(gi, { required: e.target.checked })} />
              {tx.required}
            </label>
          </div>
          <ul className="space-y-2">
            {g.choices.map((c, ci) => (
              <li key={c.id ?? `new-${ci}`} className="flex items-center gap-2">
                <input
                  className="input min-w-0 flex-1"
                  aria-label={`${tx.choiceName} ${ci + 1}`}
                  placeholder={tx.choiceName}
                  value={c.name}
                  maxLength={40}
                  onChange={(e) => setChoice(gi, ci, { name: e.target.value })}
                />
                <input
                  className="input w-28"
                  aria-label={`${tx.extra} ${ci + 1}`}
                  placeholder={tx.extra}
                  inputMode="decimal"
                  dir="ltr"
                  value={c.extra}
                  onChange={(e) => setChoice(gi, ci, { extra: e.target.value })}
                />
                <button
                  type="button"
                  aria-label={tx.removeChoice}
                  disabled={g.choices.length <= 2}
                  onClick={() => setGroup(gi, { choices: g.choices.filter((_, i) => i !== ci) })}
                  className="btn-outline min-h-12 px-3 disabled:opacity-40"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {g.choices.length < MAX_CHOICES && (
              <button type="button" onClick={() => setGroup(gi, { choices: [...g.choices, newChoice()] })} className="btn-outline">
                {tx.addChoice}
              </button>
            )}
            <button type="button" onClick={() => setGroups(groups.filter((_, i) => i !== gi))} className="btn-outline text-red-700">
              {tx.removeGroup}
            </button>
          </div>
        </div>
      ))}
      {groups.length < MAX_GROUPS && (
        <button type="button" onClick={() => setGroups([...groups, newGroup()])} className="btn-outline w-full">
          {tx.addGroup}
        </button>
      )}
      {invalid && (
        <p role="alert" className="text-red-700">
          {tx.invalid}
        </p>
      )}
    </fieldset>
  );
}
