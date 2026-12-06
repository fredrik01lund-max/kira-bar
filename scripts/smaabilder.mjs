// Lager små, kvadratiske utgaver av bildene som vises som runde bilder på den vanlige siden.
// De runde bildene er rundt 100 til 150 punkter brede på skjermen, så det er bortkastet nett å hente hele bildet til dem.
// Utsnittet er midten av bildet, det samme som siden ellers ville vist. Bruk: node scripts/smaabilder.mjs
import sharp from 'sharp';
import fs from 'node:fs';
const dir = 'public/img/';
fs.mkdirSync(dir + 'thumb', { recursive: true });
/** 300: bildene i lysslynga (forsiden og toppen av hver skjerm). */
const BIG = ['d-mojito', 'food-5', 'pool-game', 'room-evening', 'room-full', 'front-night', 'd-kira-fire-garden', 'd-apple-martini', 'food-2', 'food-3',
  'pool-drink', 'darts', 'room-tables', 'hero-wide', 'room-mural', 'hero-tall'];
/** 176: de små drinkbildene i menyen. */
const SMALL = fs.readdirSync(dir + 'real').filter(f => f.startsWith('d-')).map(f => f.replace('.webp', ''));
const src = n => (fs.existsSync(`${dir}real/${n}.webp`) ? `${dir}real/${n}.webp` : `${dir}${n}.jpg`);
let sum = 0;
for (const [list, size, q] of [[BIG, 300, 72], [SMALL, 176, 70]]) {
  for (const n of list) {
    const info = await sharp(src(n)).resize(size, size, { fit: 'cover', position: 'centre' }).webp({ quality: q }).toFile(`${dir}thumb/${n}-${size}.webp`);
    sum += info.size;
    console.log(`${n}-${size}`, Math.round(info.size / 1024 * 10) / 10 + ' kB');
  }
}
console.log('i alt', Math.round(sum / 1024) + ' kB');
