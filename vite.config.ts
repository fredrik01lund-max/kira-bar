import { defineConfig } from 'vite';

// Faste stier fra roten: siden ligger på eget domene, og /all/ må finne /img/ og /assets/.
export default defineConfig({ base: '/' });
