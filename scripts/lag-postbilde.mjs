// Lager et Google-bilde for hånd, f.eks. når innlegget legges ut dagen før kampen.
//   node scripts/lag-postbilde.mjs "BIG MATCH SATURDAY" "12 DECEMBER · ON THE TV AT KIRA" ut.jpg
// Bruker kveldens storkamper fra post.json-logikken: kampene hentes for KIRA_NOW (eller nå).
import fs from 'node:fs';
import { createServer } from 'vite';
import { loadWeek, isBig, photoWide, posterWide, render, GW } from './football.mjs';

const [title, sub, out] = process.argv.slice(2);
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { LOGO } = await vite.ssrLoadModule('/src/logo.ts');
await vite.close();
const vb = LOGO.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
const logo = { viewBox: vb, paths: LOGO.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/ class="[^"]*"/g, '') };
const week = await loadWeek(Number(process.env.KIRA_NOW) || Date.now());
const stars = week.nights[0].matches.filter((m) => m.big ?? isBig(m));
if (!stars.length) throw new Error('ingen storkamp den kvelden');
fs.writeFileSync(out, await render(posterWide({ bg: await photoWide('public/img/real/ev-match.webp'), logo, title, sub, matches: stars }), GW));
console.log('laget', out, stars.map((m) => `${m.home.name} v ${m.away.name}`).join(', '));
