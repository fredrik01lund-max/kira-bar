// Lager drinkbildene fra Kiras egen drikkemeny (pdf fra Pim) og et eget utsnitt av veggmaleriet.
// Bildene i menyen er nummerert, så hvert bilde hører til en bestemt drink. Hent bildene ut av pdf-en først:
//   pdfimages -f 2 -l 3 -tiff "Kira Cocktail's Menu.pdf" t
// Bruk: node scripts/meny-bilder.mjs <mappe med t-*.tif> <mappe med originalbilder (google-eier-alle)>
import sharp from 'sharp';
import fs from 'node:fs';
const tif = process.argv[2].replace(/[\/]$/, '') + '/', orig = process.argv[3].replace(/[\/]$/, '') + '/';
const DRINKS = [
  ['t-010', 'd-gin-tonic'], ['t-011', 'd-mojito'], ['t-006', 'd-pornstar-martini'], ['t-007', 'd-amaretto-sour'],
  ['t-008', 'd-whiskey-sour'], ['t-009', 'd-old-fashioned'], ['t-029', 'd-apple-martini'], ['t-030', 'd-margarita'],
  ['t-027', 'd-blue-hawaii'], // ikke nummerert i menyen: antatt ut fra glasset og fargen, Pim bør bekrefte
];
const dims = {};
for (const [f, name] of DRINKS) {
  const info = await sharp(tif + f + '.tif').toColourspace('srgb').resize({ width: 640, withoutEnlargement: true }).webp({ quality: 78 }).toFile(`public/img/real/${name}.webp`);
  dims[name] = [info.width, info.height];
  console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' kB');
}
// Veggmaleriet alene, klippet ut av bildet av rommet (b-21)
const m = sharp(orig + 'b-21.jpg').rotate();
const { width: W, height: H } = await m.metadata();
const box = { left: Math.round(W * 0.04), top: Math.round(H * 0.075), width: Math.round(W * 0.63), height: Math.round(H * 0.44) };
const info = await m.extract(box).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 74 }).toFile('public/img/real/mural.webp');
dims.mural = [info.width, info.height];
console.log('mural', info.width + 'x' + info.height, Math.round(info.size / 1024) + ' kB', 'fra', W + 'x' + H);
fs.writeFileSync('src/photos-meny.ts', `// Laget av scripts/meny-bilder.mjs: bredde og høyde på drinkbildene og veggmaleriet\nexport const DIMS2: Record<string, [number, number]> = ${JSON.stringify(dims)};\n`);
