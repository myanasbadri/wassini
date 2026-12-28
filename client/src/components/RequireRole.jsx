import { Navigate } from 'react-router';
import { useAuth } from '../auth.jsx';
import { t } from '../text.js';

/** UI convenience only: the server enforces roles on every route. */
export default function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="p-6 text-center">{t.loading}</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <p className="p-6 text-center text-lg">{t.forbidden}</p>;
  return children;
}
