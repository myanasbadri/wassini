import { Outlet, useLocation } from 'react-router';
import BottomNav from './BottomNav.jsx';

/** Layout of the restyled client pages (home, my orders, tracking). Staff pages keep Layout.jsx. */
export default function ClientShell() {
  const { pathname } = useLocation();
  const withNav = pathname === '/' || pathname === '/orders';
  return (
    <div dir="rtl" lang="ar" className={`type-body min-h-dvh bg-(--ground) text-(--ink) ${withNav ? 'pb-24' : ''}`}>
      <Outlet />
      {withNav && <BottomNav />}
    </div>
  );
}
