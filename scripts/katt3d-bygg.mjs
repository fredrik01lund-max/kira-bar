// Bygger katten (src/katt3d.ts) til én liten fil med fast navn, public/katt3d.js, som public/mus.js kan hente.
// Egen fil og ikke en del av Vite-byggingen, så den ikke deler kode med 3D-utgaven og navnet ikke får en hash.
import { build } from 'rolldown';
await build({ input: 'src/katt3d.ts', platform: 'browser', output: { file: 'public/katt3d.js', format: 'esm', minify: true } });
const { statSync } = await import('node:fs');
console.log('public/katt3d.js', Math.round(statSync('public/katt3d.js').size / 1024) + ' kB');
