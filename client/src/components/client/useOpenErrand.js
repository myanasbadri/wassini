import { useNavigate } from 'react-router';
import { useCart } from '../../cart.jsx';
import { t } from '../../text.js';

/** Start (or continue) a special request (errand) and open the cart. Asks first if the cart holds products. */
export function useOpenErrand() {
  const { cart, isEmpty, startErrand } = useCart();
  const navigate = useNavigate();
  return () => {
    if (!isEmpty && cart.type !== 'errand' && !window.confirm(t.shop.switchShop)) return;
    if (cart.type !== 'errand') startErrand(t.cart.errandTitle);
    navigate('/cart');
  };
}
