// Lager nettbildene til den vanlige siden fra eierens egne bilder (Google-profilen «Fra eieren»).
// Bilder med folk er bare tatt med der folk er en del av stemningen (små i bildet eller sett bakfra). Stedsdata i bildene blir ikke med. Bruk: node scripts/ekte-bilder.mjs <mappe med originaler>
import sharp from 'sharp';
import fs from 'node:fs';
const src = process.argv[2].replace(/[\/]$/, '') + '/';
const LIST = [
  ['google-eier-alle/b-27', 'hero-tall', 1000], ['google-eier-alle/b-41', 'hero-wide', 1600],
  ['google-eier-alle/b-21', 'room-mural', 1100], ['google-eier-alle/b-20', 'pool-drink', 800], ['google-eier-alle/b-29', 'darts', 700],
  ['google-eier-alle/b-22', 'drink-green', 700], ['google-eier-alle/b-42', 'drink-passion', 700], ['google-eier/eier-14', 'drink-sour', 700],
  ['google-eier-alle/b-39', 'drink-orange', 700], ['google-eier/eier-05', 'drink-gin', 700],
  ['google-eier/eier-02', 'food-1', 700], ['google-eier/eier-12', 'food-2', 700], ['google-eier/eier-09', 'food-3', 700],
  ['google-eier/eier-13', 'food-5', 1000],
  ['google-eier/eier-04', 'pool-game', 1000], ['google-eier-alle/b-48', 'room-full', 1400], ['google-eier-alle/b-46', 'room-evening', 800], ['google-eier-alle/b-49', 'room-tables', 1200],
];
fs.mkdirSync('public/img/real', { recursive: true });
const dims = {};
for (const [f, name, w] of LIST) {
  const info = await sharp(src + f + '.jpg').rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 76 }).toFile(`public/img/real/${name}.webp`);
  dims[name] = [info.width, info.height];
  console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' kB');
}
fs.writeFileSync('src/photos.ts', `// Laget av scripts/ekte-bilder.mjs: bredde og høyde på de ekte bildene\nexport const DIMS: Record<string, [number, number]> = ${JSON.stringify(dims)};\n`);
