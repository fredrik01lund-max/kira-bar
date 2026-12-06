const fs = require('fs');
const kira = JSON.parse(fs.readFileSync('kira.json'));
/** Deler «Kira Bar» i to ord (ved det største mellomrommet), så hvert ord kan blinke for seg som egne neonrør. */
function words(d) {
  const subs = d.split('Z').filter(Boolean).map(p => ({ p: p + 'Z', x: Math.min(...[...p.matchAll(/(-?\d+\.\d+) -?\d+\.\d+/g)].map(m => +m[1])) })).sort((a, b) => a.x - b.x);
  let cut = 1, gap = 0;
  const maxX = s => Math.max(...[...s.p.matchAll(/(-?\d+\.\d+) -?\d+\.\d+/g)].map(m => +m[1]));
  let right = maxX(subs[0]);
  for (let i = 1; i < subs.length; i++) { if (subs[i].x - right > gap) { gap = subs[i].x - right; cut = i; } right = Math.max(right, maxX(subs[i])); }
  return [subs.slice(0, cut).map(s => s.p).join(''), subs.slice(cut).map(s => s.p).join('')];
}
function logo(script, inline) {
  const r = JSON.parse(fs.readFileSync(`r-${script}.json`));
  const [kx0, ky0, kx1, ky1] = kira.box, [rx0, ry0, rx1, ry1] = r.box;
  const kw = kx1 - kx0, s = (kw * 0.66) / (rx1 - rx0);
  const rxOff = kx1 - (rx1 * s) - 4, ryOff = ky1 + 10 - ry0 * s;      // høyrestilt under «Bar»
  const bottom = ryOff + ry1 * s, top = ky0;
  const gx = kx1 + 46, H = bottom - top;                               // glasset til høyre, like høyt som begge linjene
  const g = (x, y) => `${(gx + x).toFixed(1)} ${(top + y * H / 100).toFixed(1)}`;
  const glass = `
  <g class="n n4" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${g(-22, 34)} L${g(-34, 6)} L${g(-46, 3)}" stroke="#7fc8ff" stroke-width="3.2"/>
    <path d="M${g(10, 21)} A 16 16 0 0 1 ${g(42, 21)} Z" fill="#ff4fb0" stroke="#ff9ad6" stroke-width="1.5"/>
    <path d="M${g(-24, 31)} L${g(24, 31)} L${g(0, 56)} Z" fill="#ffe14a" stroke="none"/>
    <path d="M${g(-32, 22)} L${g(32, 22)} L${g(0, 58)} Z M${g(0, 58)} L${g(0, 92)} M${g(-16, 94)} L${g(16, 94)}" stroke="#fff" stroke-width="4"/>
  </g>`;
  const W = gx + 44 - kx0 + 8, pad = 14;
  return `<svg${inline ? ' class="v-logo"' : ' xmlns="http://www.w3.org/2000/svg"'} viewBox="${(kx0 - pad).toFixed(0)} ${(top - pad).toFixed(0)} ${(W + pad * 2).toFixed(0)} ${(H + pad * 2).toFixed(0)}" role="img" aria-label="Kira Bar &amp; Restaurant"><path class="n n1" fill="#fff" fill-rule="evenodd" d="${words(kira.d)[0]}"/><path class="n n2" fill="#fff" fill-rule="evenodd" d="${words(kira.d)[1]}"/><path class="n n3" fill="#c9f6ff" transform="translate(${rxOff.toFixed(1)} ${ryOff.toFixed(1)}) scale(${s.toFixed(4)})" d="${r.d}"/>${glass}</svg>`;
}
module.exports = { logo };
if (require.main === module) {
  fs.writeFileSync('logo.ts', ['// Kiras neonskilt tegnet om til logo. Laget av scripts/logo/lag-logo.cjs: bokstavene er gjort om til baner, saa ingen skrift lastes.', 'export const LOGO = `' + logo('FORTE', true) + '`;', ''].join(String.fromCharCode(10)));
}
