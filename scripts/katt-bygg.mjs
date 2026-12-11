// Bygger katten (src/katt.ts) til én liten fil med fast navn, public/katt.js, som public/mus.js kan hente.
// Egen fil og ikke en del av Vite-byggingen, så den ikke deler kode med 3D-utgaven og navnet ikke får en hash.
import { build } from 'rolldown';
await build({ input: 'src/katt.ts', platform: 'browser', output: { file: 'public/katt.js', format: 'esm', minify: true } });
const { statSync } = await import('node:fs');
console.log('public/katt.js', Math.round(statSync('public/katt.js').size / 1024) + ' kB');
