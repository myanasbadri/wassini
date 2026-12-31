import { Routes, Route } from 'react-router';
import Layout from './components/Layout.jsx';
import ClientShell from './components/client/ClientShell.jsx';
import RequireRole from './components/RequireRole.jsx';
import Home from './pages/Home.jsx';
import ShopPage from './pages/ShopPage.jsx';
import Cart from './pages/Cart.jsx';
import Track from './pages/Track.jsx';
import Orders from './pages/Orders.jsx';
import Ramadan from './pages/Ramadan.jsx';
import Login from './pages/Login.jsx';
import Livreur from './pages/Livreur.jsx';
import ShopDashboard from './pages/ShopDashboard.jsx';
import Admin from './pages/Admin.jsx';
import { t } from './text.js';

export default function App() {
  return (
    <Routes>
      <Route element={<ClientShell />}>
        <Route path="/" element={<Home />} />
        <Route path="/shops/:id" element={<ShopPage />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/track/:token" element={<Track />} />
      </Route>
      <Route element={<Layout />}>
        <Route path="/ramadan" element={<Ramadan />} />
        <Route path="/login" element={<Login />} />
        <Route path="/livreur" element={<RequireRole roles={['livreur']}><Livreur /></RequireRole>} />
        <Route path="/shop" element={<RequireRole roles={['shop']}><ShopDashboard /></RequireRole>} />
        <Route path="/admin" element={<RequireRole roles={['admin']}><Admin /></RequireRole>} />
        <Route path="*" element={<p className="card">{t.errors.not_found}</p>} />
      </Route>
    </Routes>
  );
}
