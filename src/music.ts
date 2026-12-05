/**
 * Bakgrunnsmusikk i baren: «May Pen Rai (ไม่เป็นไร) – Thai Pop Groove» av SounovaMusic (Pixabay Content License).
 * Av som standard. Spiller lavt, bare inne i baren, og hentes ikke før du slår den på.
 */
const KEY = 'kira-music';
let on = false, inside = false;
try { on = localStorage.getItem(KEY) === 'on'; } catch { /* privat modus */ }
let el: HTMLAudioElement | null = null;

function sync() {
  const play = on && inside && !document.hidden;
  if (!play) { el?.pause(); return; }
  if (!el) {
    el = new Audio(import.meta.env.BASE_URL + 'audio/may-pen-rai.mp3');
    el.loop = true; el.volume = 0.22;
  }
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
document.addEventListener('visibilitychange', sync);
