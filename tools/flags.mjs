// Lager public/img/flags.webp: ett bilde med verdens flagg i et rutenett (16 × 12), til vimplene i taket.
// Kjør: node tools/flags.mjs   (flaggene kommer fra pakka flag-icons, MIT-lisens)
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';

// FNs 193 medlemsland + de to observatørene (Vatikanstaten, Palestina) …
const ALL = `af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cd cr ci hr cu cy cz dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kp kr kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm md mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd sr se ch sy tj tz th tl tg to tt tn tr tm tv ug ua ae gb us uy uz vu ve vn ye zm zw va ps`.split(/\s+/);
// … uten de tre eieren ikke vil ha med.
const SKIP = ['il', 'ru', 'kp'];
const codes = ALL.filter(c => !SKIP.includes(c));
const COLS = 16, CW = 64, CH = 48, rows = Math.ceil(codes.length / COLS);
console.log(ALL.length, 'land i lista,', codes.length, 'flagg,', rows, 'rader');

const tiles = await Promise.all(codes.map(async (c, i) => ({
  input: await sharp(readFileSync(`node_modules/flag-icons/flags/4x3/${c}.svg`)).resize(CW, CH, { fit: 'fill' }).png().toBuffer(),
  left: (i % COLS) * CW, top: Math.floor(i / COLS) * CH,
})));
await sharp({ create: { width: COLS * CW, height: rows * CH, channels: 3, background: '#ffffff' } }).composite(tiles).webp({ quality: 88 }).toFile('public/img/flags.webp');
writeFileSync('src/flags.ts', `// Laget av tools/flags.mjs – ikke rediger for hånd.\nexport const FLAG_COLS = ${COLS}, FLAG_ROWS = ${rows};\nexport const FLAGS = '${codes.join(' ')}'.split(' ');\n`);
