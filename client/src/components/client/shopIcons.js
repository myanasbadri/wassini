import { Beef, Carrot, Croissant, Store, UtensilsCrossed } from 'lucide-react';
import { categoryOf } from '../../lib/shopCategory.js';

export const TILE_ICONS = { greengrocer: Carrot, grocer: Store, bakery: Croissant, butcher: Beef, restaurant: UtensilsCrossed };
export const shopIcon = (category) => TILE_ICONS[categoryOf(category)] ?? Store;
