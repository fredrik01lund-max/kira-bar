import { defineConfig } from 'vite';

// Faste stier fra roten: siden ligger på eget domene, og /all/ må finne /img/ og /assets/.
// Skript og stil skrives om så de også går i nettlesere som er noen år gamle (eldre iPhone og Android som ikke får oppdateringer).
export default defineConfig({ base: '/', build: { target: ['es2020', 'chrome87', 'safari14', 'firefox78', 'edge88'], cssTarget: ['chrome80', 'safari13', 'firefox78', 'edge80'] } });
