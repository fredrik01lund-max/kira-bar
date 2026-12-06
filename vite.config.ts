import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Faste stier fra roten: siden ligger på eget domene, og /all/ må finne /img/ og /assets/.
// Skript og stil skrives om så de også går i nettlesere som er noen år gamle (eldre iPhone og Android som ikke får oppdateringer).
// /pool/ er turneringen (egen side, egen kode).
export default defineConfig({
  base: '/',
  build: {
    target: ['es2020', 'chrome87', 'safari14', 'firefox78', 'edge88'], cssTarget: ['chrome80', 'safari13', 'firefox78', 'edge80'],
    rollupOptions: { input: { main: fileURLToPath(new URL('index.html', import.meta.url)), pool: fileURLToPath(new URL('pool/index.html', import.meta.url)) } },
  },
});
