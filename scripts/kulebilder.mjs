// Lager kulebildene på forsiden: et utsnitt av hvert bilde som bøyes som på en kule (midten buler ut, kanten presses sammen).
// Bøyningen bakes inn i bildet her, så telefonen slipper å regne og det ser likt ut i alle nettlesere. Lys og skygge legges på i vanlig.css.
// Bruk: node scripts/kulebilder.mjs
import sharp from 'sharp';
import fs from 'node:fs';
/** [bilde, midtpunkt x, midtpunkt y, side] der x og y er andel av bildet og side er andel av den korteste siden. Valgt så motivet er tydelig i en liten kule. */
const LIST = [
  ['d-mojito', 0.5, 0.47, 1],          // glasset med frukten
  ['food-5', 0.56, 0.6, 0.92],          // tallerkenene
  ['pool-game', 0.55, 0.62, 0.9],       // bordet med kulene, og spillerne bak
  ['room-evening', 0.6, 0.47, 0.72],    // TV-en på veggen og gjestene
  ['room-full', 0.5, 0.55, 0.95],       // det fulle lokalet
  ['front-night', 0.8, 0.5, 1],         // fasaden med hele neonskiltet
];
const OUT = 300, SRC = 600, BULGE = 0.42;
fs.mkdirSync('public/img/thumb', { recursive: true });
for (const [name, cx, cy, side] of LIST) {
  const file = fs.existsSync(`public/img/real/${name}.webp`) ? `public/img/real/${name}.webp` : `public/img/${name}.jpg`;
  const meta = await sharp(file).metadata();
  const s = Math.round(Math.min(meta.width, meta.height) * side);
  const left = Math.max(0, Math.min(meta.width - s, Math.round(meta.width * cx - s / 2)));
  const top = Math.max(0, Math.min(meta.height - s, Math.round(meta.height * cy - s / 2)));
  const { data } = await sharp(file).extract({ left, top, width: s, height: s }).resize(SRC, SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(OUT * OUT * 3);
  const get = (x, y, c) => data[(Math.min(SRC - 1, Math.max(0, y)) * SRC + Math.min(SRC - 1, Math.max(0, x))) * 3 + c];
  for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
    const nx = (x + 0.5) / OUT * 2 - 1, ny = (y + 0.5) / OUT * 2 - 1, r = Math.hypot(nx, ny);
    // Kule: avstanden fra midten i kilden følger buen på en kule (asin), blandet med det flate bildet så det ikke blir fiskeøye.
    const rs = r < 1 ? (1 - BULGE) * r + BULGE * Math.asin(r) * 2 / Math.PI : r;
    const k = r > 0 ? rs / r : 0;
    const sx = ((nx * k + 1) / 2) * SRC - 0.5, sy = ((ny * k + 1) / 2) * SRC - 0.5;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    for (let c = 0; c < 3; c++) {
      out[(y * OUT + x) * 3 + c] = Math.round(
        get(x0, y0, c) * (1 - fx) * (1 - fy) + get(x0 + 1, y0, c) * fx * (1 - fy) + get(x0, y0 + 1, c) * (1 - fx) * fy + get(x0 + 1, y0 + 1, c) * fx * fy);
    }
  }
  const info = await sharp(out, { raw: { width: OUT, height: OUT, channels: 3 } }).webp({ quality: 74 }).toFile(`public/img/thumb/${name}-kule-${OUT}.webp`);
  console.log(`${name}-kule`, Math.round(info.size / 1024 * 10) / 10 + ' kB');
}
