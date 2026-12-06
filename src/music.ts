/**
 * Bakgrunnsmusikk i baren: «Bossa In my Heart» av SergeQuadrado (Pixabay Content License).
 * På som standard: starter når du trykker «Enter playful website» (trykket lar nettleseren spille lyd). Spiller lavt, bare inne i baren.
 * Slår du den av i menyen, huskes det.
 */
const KEY = 'kira-music';
let on = false, inside = false;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* privat modus */ }
let el: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null, an: AnalyserNode | null = null, bins: Uint8Array<ArrayBuffer> | null = null;

function sync() {
  const play = on && inside && !document.hidden;
  if (!play) { el?.pause(); return; }
  if (!el) {
    el = new Audio(import.meta.env.BASE_URL + 'audio/bossa-in-my-heart.mp3');
    el.loop = true; el.volume = 0.22;
    try { // lytter på bassen, så lys og Pim kan følge takten
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = 0.6;
      ctx.createMediaElementSource(el).connect(an).connect(ctx.destination);
      bins = new Uint8Array(an.frequencyBinCount);
    } catch { an = null; }
  }
  if (ctx?.state === 'suspended') ctx.resume().catch(() => { /* ok */ });
  el.play().catch(() => { /* nettleseren krever et trykk først – prøver igjen ved neste */ });
}
export const musicOn = () => on;
export function setMusic(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* ok */ }
  sync();
}
/** Sier fra om du står inne i baren (musikken hører til der). */
export function setInside(v: boolean) { inside = v; sync(); }
/** Spiller musikken akkurat nå? */
export const musicPlaying = () => !!el && !el.paused;
/** Hvor hardt bassen slår akkurat nå, 0–1 (0 når det er stille). */
export function beat() {
  if (!musicPlaying()) return 0;
  if (!an || !bins) return 0.5;
  an.getByteFrequencyData(bins);
  let s = 0;
  for (let i = 1; i < 7; i++) s += bins[i];
  return Math.min(1, Math.max(0, (s / 6 / 255 - 0.45) * 2.2));
}
document.addEventListener('visibilitychange', sync);
