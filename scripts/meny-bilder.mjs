// Lager drinkbildene fra Kiras egen drikkemeny (pdf fra Pim) og bakgrunnsbildet.
// Bildene i menyen er nummerert, så hvert bilde hører til en bestemt drink. Hent bildene ut av pdf-en først:
//   pdfimages -f 2 -l 3 -tiff "Kira Cocktail's Menu.pdf" t
// Bruk: node scripts/meny-bilder.mjs <mappe med t-*.tif> <mappe med egne bilder (fra-pim)>
import sharp from 'sharp';
import fs from 'node:fs';
const tif = process.argv[2].replace(/[\/]$/, '') + '/', own = process.argv[3].replace(/[\/]$/, '') + '/';
const DRINKS = [
  ['t-010', 'd-gin-tonic'], ['t-011', 'd-mojito'], ['t-006', 'd-pornstar-martini'], ['t-007', 'd-amaretto-sour'],
  ['t-008', 'd-whiskey-sour'], ['t-009', 'd-old-fashioned'], ['t-029', 'd-apple-martini'],
  ['t-027', 'd-blue-hawaii'], // ikke nummerert i menyen: antatt ut fra glasset og fargen, Pim bør bekrefte
];
const dims = {};
for (const [f, name] of DRINKS) {
  const info = await sharp(tif + f + '.tif').toColourspace('srgb').resize({ width: 640, withoutEnlargement: true }).webp({ quality: 78 }).toFile(`public/img/real/${name}.webp`);
  dims[name] = [info.width, info.height];
  console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' kB');
}
// Bilder Pim og Fredrik har sendt selv (mappen fra-pim): tre drinker, og cocktailen på biljardbordet som er bakgrunnen på siden
const OWN = [
  ['kira-fire-garden.jpg', 'd-kira-fire-garden', 640], ['sex-on-the-beach.jpg', 'd-sex-on-the-beach', 640], ['spicy-margarita.jpg', 'd-margarita', 640],
  ['cocktail-biljard.jpg', 'bg-pool', 1200], ['cocktail-biljard-bred.png', 'bg-pool-wide', 1920],
];
for (const [f, name, w] of OWN) {
  const info = await sharp(own + f).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: name.startsWith('bg') ? 72 : 78 }).toFile(`public/img/real/${name}.webp`);
  dims[name] = [info.width, info.height];
  console.log(name, info.width + 'x' + info.height, Math.round(info.size / 1024) + ' kB');
}
fs.writeFileSync('src/photos-meny.ts', `// Laget av scripts/meny-bilder.mjs: bredde og høyde på drinkbildene og bakgrunnsbildet\nexport const DIMS2: Record<string, [number, number]> = ${JSON.stringify(dims)};\n`);
