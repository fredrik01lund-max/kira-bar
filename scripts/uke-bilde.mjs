// Liggende bilde av ukas storkamper til et Google-innlegg (manuelt). node scripts/uke-bilde.mjs <ut.jpg>
import fs from 'node:fs';
import { createServer } from 'vite';
import { loadWeek, photoWide, posterWide, render, GW } from './football.mjs';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { LOGO } = await vite.ssrLoadModule('/src/logo.ts');
await vite.close();
const vb = LOGO.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
const logo = { viewBox: vb, paths: LOGO.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/ class="[^"]*"/g, '') };
const week = await loadWeek(Date.now());
const all = week.nights.flatMap((n) => n.matches);
const pick = all.sort((a, b) => b.score - a.score).slice(0, 4).sort((a, b) => a.t - b.t);
const bg = await photoWide('public/img/real/ev-match.webp');
fs.writeFileSync(process.argv[2], await render(posterWide({ bg, logo, title: 'FOOTBALL THIS WEEKEND', sub: 'ON THE TV AT KIRA', matches: pick, showDay: true }), GW));
console.log(pick.map((m) => `${m.home.name} v ${m.away.name} ${new Date(m.t).toISOString()} big=${!!m.big}`).join('\n'));
