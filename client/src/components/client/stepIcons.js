import { Check, Clock, Motorbike, PackageCheck, ShoppingBasket } from 'lucide-react';

/** Icon in the current step's dot (docs/design.md). */
export const STEP_ICONS = { pending: Clock, accepted: Motorbike, preparing: ShoppingBasket, ready: PackageCheck, on_the_way: Motorbike, delivered: Check };
