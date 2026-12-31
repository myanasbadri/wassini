import { Outlet, useLocation } from 'react-router';
import BottomNav from './BottomNav.jsx';

const WITH_NAV = [/^\/$/, /^\/orders$/, /^\/shops\/[^/]+$/];

/** Layout of the client pages (home, shop, cart, my orders, tracking). Staff pages keep Layout.jsx. */
export default function ClientShell() {
  const { pathname } = useLocation();
  const withNav = WITH_NAV.some((r) => r.test(pathname));
  return (
    <div dir="rtl" lang="ar" className={`client-shell type-body min-h-dvh bg-(--ground) text-(--ink) ${withNav ? 'pb-28' : ''}`}>
      <Outlet />
      {withNav && <BottomNav />}
    </div>
  );
}
