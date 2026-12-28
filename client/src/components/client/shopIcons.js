import { Beef, Carrot, Croissant, Store } from 'lucide-react';
import { categoryOf } from '../../lib/shopCategory.js';

export const TILE_ICONS = { greengrocer: Carrot, grocer: Store, bakery: Croissant, butcher: Beef };
export const shopIcon = (category) => TILE_ICONS[categoryOf(category)] ?? Store;
