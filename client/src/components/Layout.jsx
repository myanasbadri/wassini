import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth.jsx';
import { t } from '../text.js';

const STAFF_LINK = { livreur: ['/livreur', t.nav.livreur], shop: ['/shop', t.nav.shop], admin: ['/admin', t.nav.admin] };

export default function Layout() {
  const { user, logout } = useAuth();
  const staff = user && STAFF_LINK[user.role];
  const navCls = ({ isActive }) => `rounded-xl px-3 py-2 ${isActive ? 'bg-white/20 font-bold' : ''}`;
  return (
    <div className="min-h-dvh pb-24">
      <header className="sticky top-0 z-20 bg-brand text-white shadow">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
          <Link to="/" className="text-2xl font-bold">
            {t.appName}
          </Link>
          <nav className="flex items-center gap-1 text-base">
            <NavLink to="/" end className={navCls}>
              {t.nav.home}
            </NavLink>
            {staff && (
              <NavLink to={staff[0]} className={navCls}>
                {staff[1]}
              </NavLink>
            )}
            {user ? (
              <button onClick={logout} className="rounded-xl px-3 py-2">
                {t.nav.logout}
              </button>
            ) : (
              <NavLink to="/login" className={navCls}>
                {t.nav.login}
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
