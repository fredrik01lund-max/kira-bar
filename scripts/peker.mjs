// Tegner musepekeren til den vanlige nettsiden: en liten biljardkø med spissen oppe til venstre (der den peker).
//   node scripts/peker.mjs  ->  public/img/cue-32.png og cue-64.png (vanlig og skarp skjerm)
import fs from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

// Køen tegnes liggende fra spissen (x=0) og bakover, og vris 45 grader så den peker opp mot venstre.
const len = 40, half = (x) => 0.75 + (x / len) * 1.05; // tynn spiss, tykkere bak
const shape = (a, b) => `M${a} ${-half(a)} L${b} ${-half(b)} L${b} ${half(b)} L${a} ${half(a)} Z`;
const cue = `
  <g transform="translate(2.2 2.2) rotate(45)">
    <path d="${shape(0, len)}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="${shape(0, 1.6)}" fill="#3b82c4"/>
    <path d="${shape(1.6, 3.4)}" fill="#f6f1e6"/>
    <path d="${shape(3.4, 26)}" fill="#e8c78c"/>
    <path d="${shape(26, 27.2)}" fill="#d9b25a"/>
    <path d="${shape(27.2, len)}" fill="#5b2c16"/>
    <path d="${shape(33, 34.2)}" fill="#f6f1e6"/>
    <path d="${shape(len - 1.2, len)}" fill="#1d1d1d"/>
    <path d="${shape(0, len)}" fill="none" stroke="#1b1410" stroke-width=".55" stroke-linejoin="round"/>
    <path d="M4 -0.25 L25 -0.55" stroke="#fff" stroke-opacity=".55" stroke-width=".5" stroke-linecap="round"/>
  </g>`;
for (const size of [32, 64]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${cue}</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(`public/img/cue-${size}.png`, png);
  console.log(`public/img/cue-${size}.png`, png.length, 'bytes');
}
