// Seed fake shops, products and default settings.
// Usage: npm run seed            (refuses when NODE_ENV=production)
//        npm run seed -- --force (allow in production; deletes ALL shops and products)
import fs from 'node:fs';
import mongoose from 'mongoose';
import { Shop, Product, Settings, RAMADAN_CATEGORY } from '../src/models/index.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is required');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
  console.error('Refusing to seed with NODE_ENV=production. Pass --force if you really mean it.');
  process.exit(1);
}

const dt = (d) => Math.round(d * 1000); // dinars -> millimes

const shops = [
  {
    name: 'حانوت عم صالح',
    category: 'épicerie',
    phone: '20000001',
    address: 'نهج الياسمين 12',
    isOpen: true,
    products: [
      ['حليب 1 لتر', dt(1.35), 'piece'],
      ['خبز باقات', dt(0.2), 'piece'],
      ['ماء 1.5 لتر', dt(0.75), 'piece'],
      ['قهوة 250 غ', dt(6.5), 'piece'],
      ['سكر 1 كغ', dt(1.4), 'piece'],
      ['زيت زيتون 1 لتر', dt(18), 'piece', false],
    ],
  },
  {
    name: 'خضار الحومة',
    category: 'خضرة وغلة',
    phone: '20000002',
    address: 'السوق المركزي، محل 4',
    isOpen: true,
    products: [
      ['طماطم', dt(1.8), 'kg'],
      ['بطاطا', dt(1.5), 'kg'],
      ['بصل', dt(1.2), 'kg'],
      ['فلفل', dt(2.5), 'kg'],
      ['برتقال', dt(2.2), 'kg'],
    ],
  },
  {
    name: 'مخبزة النور',
    category: 'مخبزة',
    phone: '20000003',
    address: 'شارع الحبيب بورقيبة 40',
    isOpen: true,
    products: [
      ['خبز طابونة', dt(0.6), 'piece'],
      ['كرواسون', dt(0.9), 'piece'],
      ['بريوش', dt(1.2), 'piece'],
      ['قاطو شوكولا', dt(3.5), 'piece'],
    ],
  },
  {
    name: 'مطعم الحومة',
    category: 'مطعم',
    phone: '20000005',
    address: 'نهج الجمهورية 3',
    isOpen: true,
    products: [
      ['لبلابي', dt(2.5), 'piece'],
      ['كفتاجي', dt(4.5), 'piece'],
      ['سندويتش تونسي', dt(3.5), 'piece'],
      ['كسكسي بالعلوش', dt(12), 'piece'],
    ],
  },
  {
    name: 'صيدلية الشفاء',
    category: 'parapharmacie',
    phone: '20000004',
    address: 'نهج تونس 7',
    isOpen: false,
    products: [
      ['معجون أسنان', dt(3.8), 'piece'],
      ['صابون', dt(1.9), 'piece'],
      ['حفاظات أطفال', dt(22.5), 'piece'],
    ],
  },
  {
    // Ramadan grocery catalogue: estimated prices, bought by the driver at the market.
    name: 'قضية رمضان',
    category: RAMADAN_CATEGORY,
    isOpen: true,
    products: [
      ['طماطم', dt(1.8), 'kg'],
      ['بطاطا', dt(1.5), 'kg'],
      ['بصل', dt(1.2), 'kg'],
      ['فلفل حار', dt(3), 'kg'],
      ['معدنوس (مازو)', dt(0.5), 'piece'],
      ['حليب 1 لتر', dt(1.35), 'piece'],
      ['تمر دقلة 500 غ', dt(6), 'piece'],
      ['فريك 1 كغ', dt(4.5), 'piece'],
      ['زيت نباتي 1 لتر', dt(3.2), 'piece'],
      ['بيض (6)', dt(2.4), 'piece'],
    ],
  },
];

await mongoose.connect(uri);
await Product.deleteMany({});
await Shop.deleteMany({});

for (const { products, ...shopData } of shops) {
  const shop = await Shop.create(shopData);
  await Product.insertMany(
    products.map(([name, price, unit, isAvailable = true]) => ({ shopId: shop._id, name, price, unit, isAvailable })),
  );
  console.log(`Shop "${shop.name}": ${products.length} products`);
}

await Settings.getMain();
await Promise.all([Shop.syncIndexes(), Product.syncIndexes()]);
console.log('Seed done.');
await mongoose.disconnect();
