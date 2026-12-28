import { Link } from 'react-router';
import { useCart } from '../cart.jsx';
import { Money } from './ui.jsx';
import { t } from '../text.js';

export default function CartBar() {
  const { count, itemsTotal } = useCart();
  if (!count) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 p-3 backdrop-blur">
      <Link to="/cart" className="btn-big mx-auto max-w-3xl justify-between">
        <span>
          {t.shop.viewCart} ({count})
        </span>
        <Money value={itemsTotal} />
      </Link>
    </div>
  );
}
