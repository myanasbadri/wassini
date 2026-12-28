import { Link, useLocation } from 'react-router';
import { House, ReceiptText, User } from 'lucide-react';
import { t } from '../../text.js';

const ITEMS = [
  { to: '/', Icon: House, label: t.client.nav.home },
  { to: '/#orders', Icon: ReceiptText, label: t.client.nav.orders },
  { to: '/login', Icon: User, label: t.client.nav.account },
];

export default function BottomNav() {
  const { pathname, hash } = useLocation();
  const active = (to) => (to === '/#orders' ? pathname === '/' && hash === '#orders' : to === '/' ? pathname === '/' && !hash : pathname === to);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-(--line) bg-(--surface) pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-[640px] px-(--space-16) py-(--space-12)">
        {ITEMS.map(({ to, Icon, label }) => (
          <li key={to} className="flex-1">
            <Link
              to={to}
              aria-current={active(to) ? 'page' : undefined}
              className={`type-caption flex min-h-12 flex-col items-center justify-center gap-(--space-4) ${active(to) ? 'text-(--brand)' : 'text-(--muted)'}`}
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
