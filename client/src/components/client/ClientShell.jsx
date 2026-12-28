import { Outlet, useLocation } from 'react-router';
import BottomNav from './BottomNav.jsx';

/** Layout of the restyled client pages (home, tracking). Staff pages keep Layout.jsx. */
export default function ClientShell() {
  const { pathname } = useLocation();
  const withNav = pathname === '/';
  return (
    <div dir="rtl" lang="ar" className={`type-body min-h-dvh bg-(--ground) text-(--ink) ${withNav ? 'pb-24' : ''}`}>
      <Outlet />
      {withNav && <BottomNav />}
    </div>
  );
}
