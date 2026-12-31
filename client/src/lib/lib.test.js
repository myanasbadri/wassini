import { describe, it, expect } from 'vitest';
import { formatMillimes } from './money.js';
import { isFacebookInAppBrowser } from './inAppBrowser.js';

describe('formatMillimes', () => {
  it('formats millimes as DT with a comma', () => {
    expect(formatMillimes(12500)).toBe('12,500 DT');
    expect(formatMillimes(3000)).toBe('3,000 DT');
    expect(formatMillimes(50)).toBe('0,050 DT');
    expect(formatMillimes(0)).toBe('0,000 DT');
  });
});

describe('isFacebookInAppBrowser', () => {
  it('detects Facebook and Messenger in-app browsers', () => {
    expect(isFacebookInAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/400.0]')).toBe(true);
    expect(isFacebookInAppBrowser('Mozilla/5.0 (Linux; Android 13) [FB_IAB/MESSENGER;FBAV/400]')).toBe(true);
    expect(isFacebookInAppBrowser('Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile Safari/537.36')).toBe(false);
  });
});

import { parseDinars, lineTotal } from './money.js';
import { formatQty } from './format.js';
import { orderWhatsappUrl } from './whatsapp.js';

describe('parseDinars', () => {
  it('parses dinars with comma or dot into integer millimes', () => {
    expect(parseDinars('12,5')).toBe(12500);
    expect(parseDinars('3')).toBe(3000);
    expect(parseDinars('0.250')).toBe(250);
    expect(parseDinars('1,2345')).toBeNull();
    expect(parseDinars('abc')).toBeNull();
    expect(parseDinars('')).toBeNull();
  });
  it('rounds line totals like the server', () => {
    expect(lineTotal(1999, 0.25)).toBe(500);
  });
});

describe('formatQty', () => {
  it('shows grams under 1 kg', () => {
    expect(formatQty(0.5, 'kg')).toContain('500');
    expect(formatQty(1.5, 'kg')).toContain('1,5');
    expect(formatQty(3, 'piece')).toBe('× 3');
  });
});

describe('orderWhatsappUrl', () => {
  it('prefills a message containing the whole order', () => {
    const url = orderWhatsappUrl('216 22 123 456', {
      shopName: 'Shop',
      lines: [{ name: 'Lait', price: 1500, unit: 'piece', quantity: 2 }],
      customer: { name: 'Salma', phone: '22123456', address: 'Rue 5', note: '' },
      deliveryFee: 3000,
    });
    expect(url.startsWith('https://wa.me/21622123456?text=')).toBe(true);
    const text = decodeURIComponent(url.split('text=')[1]);
    expect(text).toContain('Lait');
    expect(text).toContain('6,000 DT');
    expect(text).toContain('Rue 5');
  });
});

import { bikePosition, isActiveOrder, stepIndex, stepState, timeOfStatus } from './orderProgress.js';
import { categoryOf, filterShops } from './shopCategory.js';

describe('order progress', () => {
  it('maps every status to a step', () => {
    expect(stepIndex('pending')).toBe(0);
    expect(stepIndex('delivered')).toBe(5);
    expect(stepIndex('cancelled')).toBe(-1);
  });
  it('marks done, current and next steps', () => {
    expect([0, 1, 2, 3].map((i) => stepState(i, 'preparing'))).toEqual(['done', 'done', 'current', 'next']);
    expect(stepState(5, 'delivered')).toBe('done');
  });
  it('moves the motorbike toward the house', () => {
    const pos = ['pending', 'accepted', 'preparing', 'ready', 'on_the_way', 'delivered'].map(bikePosition);
    expect(pos).toEqual([...pos].sort((a, b) => a - b));
    expect(pos.at(-1)).toBe(100);
    expect(bikePosition('cancelled')).toBeNull();
  });
  it('knows active orders and step times', () => {
    expect(isActiveOrder('on_the_way')).toBe(true);
    expect(isActiveOrder('delivered')).toBe(false);
    expect(isActiveOrder('cancelled')).toBe(false);
    const h = [{ status: 'pending', at: 1 }, { status: 'accepted', at: 2 }];
    expect(timeOfStatus(h, 'accepted')).toBe(2);
    expect(timeOfStatus(h, 'ready')).toBeNull();
  });
});

describe('shop categories', () => {
  it('matches free-text categories to tiles', () => {
    expect(categoryOf('خضرة وغلة')).toBe('greengrocer');
    expect(categoryOf('épicerie')).toBe('grocer');
    expect(categoryOf('مخبزة')).toBe('bakery');
    expect(categoryOf('parapharmacie')).toBeNull();
  });
  it('filters by name and tile', () => {
    const shops = [
      { name: 'خضار الحومة', category: 'خضرة وغلة' },
      { name: 'مخبزة النور', category: 'مخبزة' },
    ];
    expect(filterShops(shops, { query: 'النور' })).toHaveLength(1);
    expect(filterShops(shops, { tile: 'greengrocer' })[0].name).toBe('خضار الحومة');
    expect(filterShops(shops, {})).toHaveLength(2);
  });
});

import { mapsUrl } from './format.js';
import { thumbUrl } from './upload.js';

describe('restaurants, GPS links and photos', () => {
  it('matches restaurant categories', () => {
    expect(categoryOf('مطعم')).toBe('restaurant');
    expect(categoryOf('Pizza & snack')).toBe('restaurant');
  });
  it('opens the exact GPS point when there is one', () => {
    expect(mapsUrl('Rue 1', { lat: 35.03, lng: 9.48 })).toContain('query=35.03%2C9.48');
    expect(mapsUrl('Rue 1')).toContain('query=Rue%201');
  });
  it('asks Cloudinary for a small square copy', () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/v1/wassini/products/a.jpg';
    expect(thumbUrl(url, 64)).toBe('https://res.cloudinary.com/demo/image/upload/c_fill,w_128,h_128,q_auto,f_auto/v1/wassini/products/a.jpg');
    expect(thumbUrl('https://example.com/a.jpg', 64)).toBe('https://example.com/a.jpg');
  });
});

describe('promoDiscount (same rule as the server)', () => {
  it('free delivery, fixed amount capped at the total, minimum not reached', async () => {
    const { promoDiscount } = await import('./promo.js');
    expect(promoDiscount({ kind: 'free_delivery', minItemsTotal: 0 }, { itemsTotal: 5000, deliveryFee: 3000 })).toBe(3000);
    expect(promoDiscount({ kind: 'amount', amount: 20000, minItemsTotal: 0 }, { itemsTotal: 5000, deliveryFee: 3000 })).toBe(8000);
    expect(promoDiscount({ kind: 'amount', amount: 2000, minItemsTotal: 6000 }, { itemsTotal: 5000, deliveryFee: 3000 })).toBe(0);
    expect(promoDiscount(null, { itemsTotal: 5000, deliveryFee: 3000 })).toBe(0);
  });
});

describe('product options', async () => {
  const { lineKey } = await import('../cart.jsx');
  const { optionsText } = await import('./format.js');
  const { groupsFromForm, groupsToForm } = await import('../components/OptionGroupsField.jsx');

  it('one cart line per product and choice of options, whatever the order', () => {
    expect(lineKey('p1')).toBe('p1');
    expect(lineKey('p1', [])).toBe('p1');
    const a = lineKey('p1', [{ groupId: 'g1', choiceId: 'c1' }, { groupId: 'g2', choiceId: 'c3' }]);
    const b = lineKey('p1', [{ groupId: 'g2', choiceId: 'c3' }, { groupId: 'g1', choiceId: 'c1' }]);
    expect(a).toBe(b);
    expect(lineKey('p1', [{ groupId: 'g1', choiceId: 'c2' }])).not.toBe(a);
  });

  it('writes the chosen options on one line', () => {
    expect(optionsText([{ choice: 'Kebab' }, { choice: 'Harissa' }])).toBe('Kebab، Harissa');
    expect(optionsText(undefined)).toBe('');
  });

  it('the product form turns typed dinars into millimes and keeps ids', () => {
    const form = groupsToForm([{ id: 'g1', name: 'Type', required: true, choices: [{ id: 'c1', name: 'Thon', extra: 0 }, { id: 'c2', name: 'Kebab', extra: 1500 }] }]);
    expect(form[0].choices[1].extra).toBe('1,5');
    form[0].choices.push({ name: 'Escalope', extra: '0,5' });
    expect(groupsFromForm(form)).toEqual([
      { id: 'g1', name: 'Type', required: true, choices: [{ id: 'c1', name: 'Thon', extra: 0 }, { id: 'c2', name: 'Kebab', extra: 1500 }, { name: 'Escalope', extra: 500 }] },
    ]);
    expect(groupsFromForm([{ name: 'Type', required: true, choices: [{ name: 'Thon', extra: '' }, { name: '', extra: '' }] }])).toBeNull();
    expect(groupsFromForm([{ name: 'Type', required: true, choices: [{ name: 'Thon', extra: 'abc' }, { name: 'Kebab', extra: '' }] }])).toBeNull();
  });
});
