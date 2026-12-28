import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../auth.jsx';
import { isFacebookInAppBrowser } from '../lib/inAppBrowser.js';
import InAppBrowserNotice from '../components/InAppBrowserNotice.jsx';
import { t } from '../text.js';

const hasClientId = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
const HOME_OF = { livreur: '/livreur', shop: '/shop', admin: '/admin' };

export default function Login() {
  const { user, loginWithGoogle, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const inApp = isFacebookInAppBrowser();

  const onSuccess = async ({ credential }) => {
    setError('');
    try {
      const u = await loginWithGoogle(credential);
      if (HOME_OF[u.role]) navigate(HOME_OF[u.role]);
    } catch (err) {
      setError(err.code === 'blocked' ? t.login.blocked : t.login.failed);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-bold">{t.login.title}</h1>
      <p>{t.login.explain}</p>

      {user ? (
        <div className="card space-y-4">
          <p>
            {t.login.loggedInAs} <b dir="ltr">{user.email}</b> ({t.roles[user.role]})
          </p>
          {user.role === 'client' && <p className="text-slate-600">{t.login.waitingRole}</p>}
          {HOME_OF[user.role] && (
            <Link to={HOME_OF[user.role]} className="btn-primary w-full">
              {t.nav[user.role]}
            </Link>
          )}
          <button onClick={logout} className="btn-outline w-full">
            {t.login.logout}
          </button>
        </div>
      ) : inApp ? (
        <InAppBrowserNotice />
      ) : hasClientId ? (
        <div className="flex justify-center">
          <GoogleLogin onSuccess={onSuccess} onError={() => setError(t.login.failed)} size="large" />
        </div>
      ) : (
        <p className="text-red-700">{t.login.noClientId}</p>
      )}

      {error && (
        <p role="alert" className="font-semibold text-red-700">
          {error}
        </p>
      )}
      <Link to="/" className="block text-center text-brand underline underline-offset-4">
        {t.back}
      </Link>
    </div>
  );
}
