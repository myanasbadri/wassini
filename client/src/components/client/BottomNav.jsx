import { Link, useLocation } from 'react-router';
import { House, PackageOpen, ReceiptText, ShoppingCart, User } from 'lucide-react';
import { useCart } from '../../cart.jsx';
import { useOpenErrand } from './useOpenErrand.js';
import { t } from '../../text.js';

const item = 'type-caption focus-ring flex min-h-14 w-full flex-col items-center justify-center gap-(--space-4) rounded-(--radius-control)';

function NavLink({ to, Icon, label, pathname }) {
  const on = pathname === to;
  return (
    <Link to={to} aria-current={on ? 'page' : undefined} className={`${item} ${on ? 'text-(--brand)' : 'text-(--muted)'}`}>
      <Icon size={24} strokeWidth={on ? 2.25 : 1.75} aria-hidden />
      {label}
    </Link>
  );
}

/** Client bottom nav: two items, the raised cart button in the middle, two items. */
export default function BottomNav() {
  const { pathname } = useLocation();
  const { count, cart } = useCart();
  const openErrand = useOpenErrand();
  const n = cart.type === 'errand' ? 1 : count;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 rounded-t-(--radius-sheet) bg-(--surface) pb-[env(safe-area-inset-bottom)] shadow-(--shadow-float)">
      <ul className="mx-auto grid max-w-[640px] grid-cols-5 items-end px-(--space-8) pt-(--space-8) pb-(--space-8)">
        <li>
          <NavLink to="/" Icon={House} label={t.client.nav.home} pathname={pathname} />
        </li>
        <li>
          <NavLink to="/orders" Icon={ReceiptText} label={t.client.nav.orders} pathname={pathname} />
        </li>
        <li className="flex justify-center">
          <Link
            to="/cart"
            aria-label={n ? t.client.cartCount.replace('{n}', n) : t.client.nav.cart}
            className="focus-ring relative -mt-(--space-24) flex size-16 items-center justify-center rounded-full border-4 border-(--surface) bg-(--sky) text-(--onbrand) shadow-(--shadow-float)"
          >
            <ShoppingCart size={26} strokeWidth={2} aria-hidden />
            {n > 0 && (
              <span className="type-caption absolute -top-(--space-4) -end-(--space-4) flex min-w-6 items-center justify-center rounded-full bg-(--accent) px-(--space-4) font-bold text-(--ink)">
                {n}
              </span>
            )}
          </Link>
        </li>
        <li>
          <button type="button" onClick={openErrand} className={`${item} text-(--muted)`}>
            <PackageOpen size={24} strokeWidth={1.75} aria-hidden />
            {t.client.nav.errand}
          </button>
        </li>
        <li>
          <NavLink to="/login" Icon={User} label={t.client.nav.account} pathname={pathname} />
        </li>
      </ul>
    </nav>
  );
}
