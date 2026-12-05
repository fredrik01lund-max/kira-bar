// Lager appikonene (public/icons) fra én SVG: natteblå bakgrunn, neon «Kira» og cocktailglasset fra skiltet.
import sharp from 'sharp';
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
 <defs>
  <radialGradient id="bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#1d2a6e"/><stop offset=".7" stop-color="#0b1030"/><stop offset="1" stop-color="#070a20"/></radialGradient>
  <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
 </defs>
 <rect width="512" height="512" fill="url(#bg)"/>
 <g transform="translate(256 256) scale(${pad}) translate(-256 -256)">
  <g filter="url(#soft)" fill="none" stroke-linecap="round" stroke-linejoin="round">
   <path d="M300 120 L432 120 L366 200 Z" stroke="#7fe0ff" stroke-width="12"/>
   <path d="M366 200 L366 262 M330 266 L402 266" stroke="#7fe0ff" stroke-width="12"/>
   <path d="M396 82 L368 150" stroke="#ff6fd0" stroke-width="10"/>
   <circle cx="418" cy="118" r="22" fill="#ff3fa8" stroke="#ffb3e3" stroke-width="5"/>
  </g>
  <text x="236" y="372" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="190" fill="#ffffff" filter="url(#glow)" style="letter-spacing:-4px">Kira</text>
  <text x="236" y="430" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="44" fill="#9fd8ff">Bar &amp; Restaurant</text>
 </g>
</svg>`;
const out = 'public/icons/';
const any = Buffer.from(svg(1)), mask = Buffer.from(svg(0.8));
for (const s of [192, 512]) await sharp(any).resize(s, s).png().toFile(`${out}icon-${s}.png`);
await sharp(mask).resize(512, 512).png().toFile(`${out}maskable-512.png`);
await sharp(any).resize(180, 180).png().toFile(`${out}apple-touch-icon.png`);
console.log('ikoner laget');
