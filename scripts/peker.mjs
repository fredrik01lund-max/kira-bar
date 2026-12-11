// Tegner musepekeren til den vanlige nettsiden: en liten biljardkø med spissen oppe til venstre (der den peker).
//   node scripts/peker.mjs  ->  public/img/cue-32.png, cue-64.png, cue-96.png (vanlig, skarp og veldig skarp skjerm)
import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

// Køen tegnes liggende fra spissen (x=0) og bakover, og vris 45 grader så den peker opp mot venstre.
// En gradient på tvers gir runding (lys stripe øverst, mørkere kanter), så den ser ut som en ekte, rund kø.
const len = 40, half = (x) => 0.72 + (x / len) * 1.08; // tynn spiss, tykkere bak
const seg = (a, b) => `M${a} ${-half(a)} L${b} ${-half(b)} L${b} ${half(b)} L${a} ${half(a)} Z`;
const round = (id, c0, c1, c2) => `
  <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="-1.9" x2="0" y2="1.9">
    <stop offset="0" stop-color="${c2}"/><stop offset=".28" stop-color="${c0}"/><stop offset=".42" stop-color="${c1}"/>
    <stop offset=".62" stop-color="${c0}"/><stop offset="1" stop-color="${c2}"/>
  </linearGradient>`;
// Spissene i forskaftet: mørke trekanter av ibenholt som peker fram mot spissen, slik ekte køer har.
const points = [-1, 1].map((s) => `M31 ${s * 0.02} L24.5 ${s * 0.02} L31 ${s * half(31) * 0.96} Z`).join(' ');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <defs>
    ${round('tip', '#3a7fc4', '#8fc2f0', '#1d4f86')}
    ${round('fer', '#efe8d8', '#ffffff', '#b9ad95')}
    ${round('maple', '#e6c88f', '#fbecc8', '#a9834a')}
    ${round('ebony', '#2a1712', '#6a4636', '#120906')}
    ${round('ring', '#c9cfd6', '#ffffff', '#7d858f')}
    ${round('rose', '#5a2616', '#9a5232', '#2d1008')}
    ${round('bump', '#1f1f1f', '#5a5a5a', '#080808')}
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx=".55" dy=".75" stdDeviation=".55" flood-color="#000" flood-opacity=".5"/>
    </filter>
  </defs>
  <g transform="translate(2 2) rotate(45) scale(.94)">
    <g filter="url(#sh)">
      <path d="${seg(0, len)}" fill="none" stroke="#fff" stroke-opacity=".92" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="${seg(0, 1.5)}" fill="url(#tip)"/>
      <path d="${seg(1.5, 3.5)}" fill="url(#fer)"/>
      <path d="${seg(3.5, 31)}" fill="url(#maple)"/>
      <path d="${points}" fill="url(#ebony)"/>
      <path d="${seg(31, 32.1)}" fill="url(#ring)"/>
      <path d="${seg(32.1, len - 1)}" fill="url(#rose)"/>
      <path d="${seg(35.3, 35.9)}" fill="url(#fer)"/>
      <path d="${seg(len - 1, len)}" fill="url(#bump)"/>
      <path d="${seg(0, len)}" fill="none" stroke="#1a120d" stroke-opacity=".85" stroke-width=".4" stroke-linejoin="round"/>
    </g>
    <path d="M4.5 -0.32 L29.5 -0.62" stroke="#fff" stroke-opacity=".5" stroke-width=".35" stroke-linecap="round"/>
    <path d="M10 0.55 L20 0.75 M14 -0.1 L26 0.15" stroke="#b08a52" stroke-opacity=".35" stroke-width=".18"/>
  </g>
</svg>`;
for (const size of [32, 64, 96]) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size }, shapeRendering: 2 }).render().asPng();
  fs.writeFileSync(`public/img/cue-${size}.png`, png);
  console.log(`public/img/cue-${size}.png`, png.length, 'bytes');
}
