import { t } from '../../text.js';

/** محلول / مسكّر pill of a shop. */
export default function OpenPill({ open }) {
  return (
    <span
      className={`type-caption shrink-0 rounded-(--radius-pill) px-(--space-12) py-(--space-4) font-medium ${open ? 'bg-(--tint) text-(--brand)' : 'bg-(--ground) text-(--muted)'}`}
    >
      {open ? t.client.shopOpen : t.client.shopClosed}
    </span>
  );
}
