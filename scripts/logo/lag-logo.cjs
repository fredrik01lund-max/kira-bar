const fs = require('fs');
const kira = JSON.parse(fs.readFileSync('kira.json'));
function logo(script, inline) {
  const r = JSON.parse(fs.readFileSync(`r-${script}.json`));
  const [kx0, ky0, kx1, ky1] = kira.box, [rx0, ry0, rx1, ry1] = r.box;
  const kw = kx1 - kx0, s = (kw * 0.66) / (rx1 - rx0);
  const rxOff = kx1 - (rx1 * s) - 4, ryOff = ky1 + 10 - ry0 * s;      // høyrestilt under «Bar»
  const bottom = ryOff + ry1 * s, top = ky0;
  const gx = kx1 + 46, H = bottom - top;                               // glasset til høyre, like høyt som begge linjene
  const g = (x, y) => `${(gx + x).toFixed(1)} ${(top + y * H / 100).toFixed(1)}`;
  const glass = `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${g(-22, 34)} L${g(-34, 6)} L${g(-46, 3)}" stroke="#7fc8ff" stroke-width="3.2"/>
    <path d="M${g(10, 21)} A 16 16 0 0 1 ${g(42, 21)} Z" fill="#ff4fb0" stroke="#ff9ad6" stroke-width="1.5"/>
    <path d="M${g(-24, 31)} L${g(24, 31)} L${g(0, 56)} Z" fill="#ffe14a" stroke="none"/>
    <path d="M${g(-32, 22)} L${g(32, 22)} L${g(0, 58)} Z M${g(0, 58)} L${g(0, 92)} M${g(-16, 94)} L${g(16, 94)}" stroke="#fff" stroke-width="4"/>
  </g>`;
  const W = gx + 44 - kx0 + 8, pad = 14;
  return `<svg${inline ? ' class="v-logo"' : ' xmlns="http://www.w3.org/2000/svg"'} viewBox="${(kx0 - pad).toFixed(0)} ${(top - pad).toFixed(0)} ${(W + pad * 2).toFixed(0)} ${(H + pad * 2).toFixed(0)}" role="img" aria-label="Kira Bar &amp; Restaurant"><path fill="#fff" d="${kira.d}"/><path fill="#c9f6ff" transform="translate(${rxOff.toFixed(1)} ${ryOff.toFixed(1)}) scale(${s.toFixed(4)})" d="${r.d}"/>${glass}</svg>`;
}
module.exports = { logo };
if (require.main === module) {
  fs.writeFileSync('logo.ts', ['// Kiras neonskilt tegnet om til logo. Laget av scripts/logo/lag-logo.cjs: bokstavene er gjort om til baner, saa ingen skrift lastes.', 'export const LOGO = `' + logo('FORTE', true) + '`;', ''].join(String.fromCharCode(10)));
  const fonts = ['HARLOWSI', 'FORTE', 'BRUSHSCI', 'SCRIPTBL', 'MAGNETOB'];
  fs.writeFileSync('prov.html', `<body style="margin:0;background:#0a1e33;padding:20px;font:14px Segoe UI;color:#9ab">` + fonts.map(f => `<div style="margin-bottom:26px">${f}<div style="width:460px;filter:drop-shadow(0 0 3px #7fe4ff) drop-shadow(0 0 12px #2a8dff) drop-shadow(0 0 30px #1d5fff)">${logo(f)}</div></div>`).join(''));
}
