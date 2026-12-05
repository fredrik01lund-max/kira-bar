/**
 * Lyd og vibrasjon til poolbordet. Alt lages i nettleseren (ingen lydfiler), og starter først
 * etter at du har trykket på siden – nettlesere tillater ikke lyd før det.
 */
const KEY = 'kira-sound';
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* privat modus */ }
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let last = 0;

export const soundOn = () => on;
export function setSound(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* ok */ }
  syncRain();
}

/** Kalles ved første trykk, så lyden er klar til første støt. */
export function wake() {
  if (!on) return;
  try {
    ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume().then(syncRain);
    else syncRain();
  } catch { /* ingen lyd på denne enheten */ }
}

function ready() {
  if (!on || !ctx || ctx.state !== 'running') return null;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

function burst(c: AudioContext, type: BiquadFilterType, freq: number, q: number, vol: number, dur: number) {
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noise;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(); src.stop(c.currentTime + dur);
}
function tone(c: AudioContext, from: number, to: number, vol: number, dur: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(from, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(to, c.currentTime + dur);
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
const buzz = (p: number | number[]) => { if (on) try { navigator.vibrate?.(p); } catch { /* ok */ } };

/** Kule mot kule. k = hvor hardt (0–1). */
export function clack(k: number) {
  const c = ready();
  if (!c || k < 0.02 || c.currentTime - last < 0.02) return;
  last = c.currentTime;
  const v = Math.min(1, k);
  burst(c, 'bandpass', 2600 + v * 900, 3, 0.12 + v * 0.5, 0.045);
  tone(c, 1900, 1400, 0.04 + v * 0.14, 0.04);
}
/** Kule mot vant. */
export function thud(k: number) {
  const c = ready();
  if (!c || k < 0.05 || c.currentTime - last < 0.02) return;
  last = c.currentTime;
  burst(c, 'lowpass', 420, 1, 0.1 + Math.min(1, k) * 0.35, 0.09);
}
/** Køen treffer den hvite. */
export function cueHit(k: number) {
  buzz(8 + Math.round(k * 14));
  const c = ready();
  if (!c) return;
  burst(c, 'bandpass', 1500, 2, 0.2 + k * 0.4, 0.05);
  tone(c, 520, 260, 0.1 + k * 0.15, 0.07);
}
/** Kule i hull. */
export function pot() {
  buzz([12, 40, 18]);
  const c = ready();
  if (!c) return;
  tone(c, 300, 70, 0.45, 0.22);
  burst(c, 'lowpass', 700, 1, 0.3, 0.16);
}

let lastSmall = 0;
/** Is som slår i shakeren. */
export function rattle(k: number) {
  const c = ready();
  if (!c || c.currentTime - lastSmall < 0.05) return;
  lastSmall = c.currentTime;
  burst(c, 'highpass', 3200, 1, 0.1 * k, 0.05);
  burst(c, 'bandpass', 900, 2, 0.12 * k, 0.04);
}
/** En isbit i metall. */
export function clink() {
  const c = ready();
  if (!c) return;
  tone(c, 2400 + Math.random() * 700, 1800, 0.12, 0.09);
  burst(c, 'bandpass', 1400, 3, 0.1, 0.04);
}
/** Væske som renner (kalles tett mens det helles). */
export function trickle() {
  const c = ready();
  if (!c) return;
  burst(c, 'bandpass', 1100 + Math.random() * 900, 1.5, 0.035, 0.13);
}

let rainWanted = false, rainSrc: AudioBufferSourceNode | null = null;
/** Jevn regnlyd i bakgrunnen (starter først når lyden er vekket). */
export function setRain(v: boolean) { rainWanted = v; syncRain(); }
function syncRain() {
  const c = ready();
  if (rainSrc && (!rainWanted || !c)) { try { rainSrc.stop(); } catch { /* ok */ } rainSrc = null; }
  if (!c || !rainWanted || rainSrc) return;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noise; src.loop = true;
  f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.4;
  g.gain.value = 0.035;
  src.connect(f).connect(g).connect(c.destination);
  src.start();
  rainSrc = src;
}

/** Pil i dartskiva. */
export function dartHit() {
  buzz(10);
  const c = ready();
  if (!c) return;
  burst(c, 'lowpass', 900, 1, 0.35, 0.08);
  tone(c, 180, 90, 0.2, 0.09);
}
/** Dragen blunker: et lite knurr. */
export function growl() {
  const c = ready();
  if (!c) return;
  tone(c, 110, 60, 0.3, 0.45);
  burst(c, 'lowpass', 260, 2, 0.18, 0.4);
}
/** En liten fanfare fra karaokeanlegget (egen, ikke en ekte sang). */
export function jingle() {
  const c = ready();
  if (!c) return;
  [392, 494, 587, 494, 587, 784].forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + (i === 5 ? 0.6 : 0.2));
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.65);
  });
}
