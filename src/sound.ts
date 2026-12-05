/**
 * Lyd og vibrasjon til poolbordet og baren. Starter først etter at du har trykket på siden –
 * nettlesere tillater ikke lyd før det.
 *
 * Kuler, kø, hull, is, shaker, helling, dart og regn er ekte opptak (CC0, se licenses.txt), hentet når
 * lyden vekkes. Til de er lastet, og for vant, drage og fanfare, lages lyden i nettleseren. Alt går gjennom
 * samme utgang med litt romklang og en demper, så det høres ut som det skjer i samme rom.
 */
const KEY = 'kira-sound';
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* privat modus */ }
let ctx: AudioContext | null = null;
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
    loadBank(ctx);
    if (ctx.state === 'suspended') ctx.resume().then(syncRain);
    else syncRain();
  } catch { /* ingen lyd på denne enheten */ }
}

// ---------- Utgang: romklang og demper ----------
type Kit = { c: BaseAudioContext; out: GainNode; noise: AudioBuffer };
const kits = new WeakMap<BaseAudioContext, Kit>();
function kit(c: BaseAudioContext): Kit {
  let k = kits.get(c);
  if (k) return k;
  const sr = c.sampleRate;
  // to sekunder støy, så regn og sus ikke gjentar seg hørbart
  const noise = c.createBuffer(1, sr * 2, sr), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // romklang: et kort, mykt etterslep som i et rom med tregulv og åpen terrasse
  const len = Math.floor(sr * 0.75), ir = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = Math.floor(sr * 0.006); i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.32; d[i] = lp * Math.pow(1 - i / len, 3.4); }
  }
  const out = c.createGain(), conv = c.createConvolver(), wet = c.createGain(), comp = c.createDynamicsCompressor(), master = c.createGain();
  conv.buffer = ir; wet.gain.value = 0.2;
  comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
  master.gain.value = 0.9;
  out.connect(comp); out.connect(conv); conv.connect(wet); wet.connect(comp); comp.connect(master); master.connect(c.destination);
  k = { c, out, noise };
  kits.set(c, k);
  return k;
}
function ready() {
  if (!on || !ctx || ctx.state !== 'running') return null;
  return kit(ctx);
}

// ---------- Ekte opptak ----------
/** Hvor hvert slag ligger i samlefila hits.wav: [start, lengde] i sekunder. */
const CLIPS: Record<string, [number, number]> = {
  clack0: [0, 0.2], clack1: [0.2656, 0.1844], clack2: [0.5176, 0.1824], clack3: [0.762, 0.208], clack4: [1.023, 0.157],
  cue0: [1.2346, 0.2954], cue1: [1.5957, 0.2843], cue2: [1.9439, 0.2861],
  pot0: [2.2809, 0.7191],
  ice0: [3.0629, 0.4871], ice1: [3.6181, 0.5319], ice2: [4.2123, 0.4877], ice3: [4.7683, 0.4317],
  dart0: [5.2683, 0.2817], dart1: [5.6185, 0.2815], dart2: [5.9614, 0.2886],
};
/** Sløyfene har ett sekund av seg selv foran og bak, så de kan gå rundt uten hakk. */
const LOOPS = { shake: 3.2, pour: 2.2, rain: 11 };
type Bank = { hits?: AudioBuffer; shake?: AudioBuffer; pour?: AudioBuffer; rain?: AudioBuffer };
const bank: Bank = {};
let bankAsked = false;
function loadBank(c: AudioContext) {
  if (bankAsked) return;
  bankAsked = true;
  const get = (name: keyof Bank, file: string) =>
    fetch(import.meta.env.BASE_URL + 'audio/' + file).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(b => c.decodeAudioData(b))
      .then(buf => { bank[name] = buf; if (name === 'rain') { if (rainStop) { rainStop(); rainStop = null; } syncRain(); } })
      .catch(() => { /* da brukes lyden som lages i nettleseren */ });
  get('hits', 'hits.wav'); get('rain', 'rain.mp3'); get('shake', 'shake.mp3'); get('pour', 'pour.mp3');
}
/** Spiller ett av opptakene (tilfeldig blant n varianter). tone = lavere verdi demper diskanten på myke slag. */
function clip(k: Kit, t: number, name: string, n: number, vol: number, tone = 1, rate = rnd(0.96, 1.04)) {
  if (!bank.hits) return false;
  const [at, len] = CLIPS[name + Math.floor(Math.random() * n)];
  const src = k.c.createBufferSource(), g = k.c.createGain();
  src.buffer = bank.hits; src.playbackRate.value = rate;
  g.gain.value = vol;
  if (tone < 1) { const f = k.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200 + tone * 15000; src.connect(f); f.connect(g); } else src.connect(g);
  g.connect(k.out);
  src.start(t, at, len);
  return true;
}
/** En sløyfe som går så lenge den blir «rørt» jevnlig (shaker, helling), og toner ut av seg selv etterpå. */
function sustain(name: 'shake' | 'pour') {
  let src: AudioBufferSourceNode | null = null, g: GainNode | null = null, timer = 0;
  return (k: Kit, vol: number) => {
    const buf = bank[name];
    if (!buf || k.c !== ctx) return false;
    const t = k.c.currentTime;
    if (!src || !g) {
      src = k.c.createBufferSource(); g = k.c.createGain();
      src.buffer = buf; src.loop = true; src.loopStart = 1; src.loopEnd = 1 + LOOPS[name];
      g.gain.setValueAtTime(0.0001, t);
      src.connect(g); g.connect(k.out);
      src.start(t, 1 + Math.random() * (LOOPS[name] - 0.5));
    }
    g.gain.setTargetAtTime(vol, t, 0.03);
    clearTimeout(timer);
    const s0 = src, g0 = g;
    timer = window.setTimeout(() => {
      const now = k.c.currentTime;
      g0.gain.setTargetAtTime(0.0001, now, 0.05);
      try { s0.stop(now + 0.3); } catch { /* ok */ }
      if (src === s0) { src = null; g = null; }
    }, 240);
    return true;
  };
}
const shaking = sustain('shake'), pouring = sustain('pour');

// ---------- Byggeklosser ----------
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function shape(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
/** En tone som klinger ut. to = tonen glir dit. */
function ping(k: Kit, t: number, freq: number, peak: number, decay: number, type: OscillatorType = 'sine', to = 0, attack = 0.0015) {
  const o = k.c.createOscillator(), g = k.c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
  shape(g, t, peak, attack, decay);
  o.connect(g); g.connect(k.out);
  o.start(t); o.stop(t + attack + decay + 0.03);
}
/** Filtrert støy: anslag, sus og rumling. */
function hiss(k: Kit, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, decay: number, attack = 0.001) {
  const src = k.c.createBufferSource(), f = k.c.createBiquadFilter(), g = k.c.createGain();
  src.buffer = k.noise;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  shape(g, t, peak, attack, decay);
  src.connect(f); f.connect(g); g.connect(k.out);
  src.start(t, Math.random() * 1.7); src.stop(t + attack + decay + 0.03);
}
const buzz = (p: number | number[]) => { if (on) try { navigator.vibrate?.(p); } catch { /* ok */ } };

// ---------- Lydene (t = når de skal låte) ----------
/** To harde kuler: et skarpt anslag og kort klang i fire overtoner. */
function clackAt(k: Kit, t: number, v: number) {
  const a = 0.12 + Math.pow(Math.min(1, v), 1.2) * 0.88, p = rnd(0.96, 1.04);
  hiss(k, t, 'highpass', 3600, 0.7, 0.5 * a, 0.006, 0.0005);
  ping(k, t, 1180 * p, 0.13 * a, 0.03);
  ping(k, t, 2350 * p, 0.3 * a, 0.022);
  ping(k, t, 3900 * p, 0.2 * a, 0.016);
  ping(k, t, 5750 * p, 0.1 * a, 0.01);
}
/** Kule mot vant: dump gummi med litt tre i. */
function thudAt(k: Kit, t: number, v: number) {
  const a = 0.25 + Math.min(1, v) * 0.75;
  ping(k, t, rnd(140, 165), 0.5 * a, 0.09, 'sine', 80);
  hiss(k, t, 'lowpass', 380, 0.8, 0.34 * a, 0.07);
  hiss(k, t, 'bandpass', 1250, 1.5, 0.06 * a, 0.02);
}
/** Lærtuppen på køen mot den hvite. */
function cueAt(k: Kit, t: number, v: number) {
  const a = 0.35 + v * 0.65;
  hiss(k, t, 'bandpass', 1900, 1.2, 0.42 * a, 0.012, 0.0005);
  ping(k, t, 620, 0.4 * a, 0.045, 'triangle', 380);
  ping(k, t, 1180, 0.1 * a, 0.03);
  ping(k, t, 2350, 0.12 * a, 0.02);
}
/** Kule i hull: fallet, et hult dunk, rulling i renna og et lite klakk mot kulene som ligger der. */
function potAt(k: Kit, t: number) {
  ping(k, t, 190, 0.55, 0.16, 'sine', 70);
  hiss(k, t, 'lowpass', 600, 1, 0.3, 0.1);
  ping(k, t + 0.09, 420, 0.2, 0.06, 'triangle', 300);
  hiss(k, t + 0.09, 'bandpass', 900, 2, 0.14, 0.04);
  hiss(k, t + 0.12, 'lowpass', 190, 1.2, 0.2, 0.42, 0.06);
  clackAt(k, t + 0.44, 0.12);
}
/** Is som slår i shakeren: flere små slag i metall. */
function rattleAt(k: Kit, t: number, v: number) {
  for (let j = 0; j < 3; j++) {
    const tj = t + j * rnd(0.012, 0.024);
    hiss(k, tj, 'highpass', 4200, 0.8, 0.09 * v, 0.02, 0.0005);
    ping(k, tj, rnd(3000, 6500), 0.045 * v, 0.03);
  }
  hiss(k, t, 'bandpass', 1100, 1.5, 0.08 * v, 0.035);
}
/** En isbit i metall: en lys klang som henger litt. */
function clinkAt(k: Kit, t: number) {
  const f = rnd(2300, 3200);
  hiss(k, t, 'highpass', 5000, 0.7, 0.08, 0.008, 0.0005);
  ping(k, t, f, 0.14, 0.28);
  ping(k, t, f * 2.76, 0.06, 0.16);
  ping(k, t, f * 5.4, 0.025, 0.08);
}
/** Væske som renner: små bobler som stiger i tone, over et svakt sus. */
function trickleAt(k: Kit, t: number) {
  for (let j = 0; j < 3; j++) { const f = rnd(500, 1400); ping(k, t + rnd(0, 0.1), f, 0.045, 0.05, 'sine', f * 1.7, 0.004); }
  hiss(k, t, 'bandpass', 2400, 0.8, 0.02, 0.12, 0.03);
}
/** Pil i dartskiva: spissen i sisal og et kort ekko i skiva. */
function dartAt(k: Kit, t: number) {
  hiss(k, t, 'bandpass', 2600, 1, 0.3, 0.01, 0.0005);
  ping(k, t, 260, 0.45, 0.07, 'sine', 120);
  hiss(k, t, 'lowpass', 700, 1, 0.3, 0.05);
  ping(k, t, 900, 0.04, 0.12);
}
/** Dragen blunker: et lite knurr som dirrer. */
function growlAt(k: Kit, t: number) {
  const c = k.c, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(88, t); o.frequency.exponentialRampToValueAtTime(54, t + 0.55);
  f.type = 'lowpass'; f.frequency.value = 340; f.Q.value = 1.5;
  shape(g, t, 0.3, 0.07, 0.5);
  lfo.frequency.value = 24; lg.gain.value = 0.1;
  lfo.connect(lg); lg.connect(g.gain);
  o.connect(f); f.connect(g); g.connect(k.out);
  o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
  hiss(k, t, 'lowpass', 240, 2, 0.12, 0.42, 0.05);
}
/** En liten fanfare fra karaokeanlegget (egen, ikke en ekte sang). */
function jingleAt(k: Kit, t: number) {
  [392, 494, 587, 494, 587, 784].forEach((f, i) => {
    const ti = t + i * 0.16, d = i === 5 ? 0.9 : 0.26;
    ping(k, ti, f, 0.1, d, 'triangle', 0, 0.012);
    ping(k, ti, f * 1.004, 0.06, d, 'triangle', 0, 0.012);
    ping(k, ti, f * 2, 0.035, d * 0.6, 'sine', 0, 0.006);
    ping(k, ti, f * 3, 0.012, d * 0.3, 'sine', 0, 0.004);
  });
}

// ---------- Det resten av sida kaller ----------
/** Kule mot kule. k = hvor hardt (0–1). */
export function clack(v: number) {
  const k = ready();
  if (!k || v < 0.02 || k.c.currentTime - last < 0.02) return;
  last = k.c.currentTime;
  const a = Math.min(1, v);
  if (!clip(k, last, 'clack', 5, 0.1 + Math.pow(a, 1.2) * 0.9, 0.25 + a * 0.75)) clackAt(k, last, v);
}
/** Kule mot vant. */
export function thud(v: number) {
  const k = ready();
  if (!k || v < 0.05 || k.c.currentTime - last < 0.02) return;
  last = k.c.currentTime;
  thudAt(k, k.c.currentTime, v);
}
/** Køen treffer den hvite. */
export function cueHit(v: number) {
  buzz(8 + Math.round(v * 14));
  const k = ready();
  if (k && !clip(k, k.c.currentTime, 'cue', 3, 0.35 + v * 0.65, 0.4 + v * 0.6)) cueAt(k, k.c.currentTime, v);
}
/** Kule i hull. */
export function pot() {
  buzz([12, 40, 18]);
  const k = ready();
  if (k && !clip(k, k.c.currentTime, 'pot', 1, 0.9)) potAt(k, k.c.currentTime);
}

let lastSmall = 0;
/** Is som slår i shakeren. */
export function rattle(v: number) {
  const k = ready();
  if (!k || k.c.currentTime - lastSmall < 0.05) return;
  lastSmall = k.c.currentTime;
  if (!shaking(k, 0.45 * v)) rattleAt(k, k.c.currentTime, v);
}
/** En isbit i metall. */
export function clink() {
  const k = ready();
  if (k && !clip(k, k.c.currentTime, 'ice', 4, 0.5)) clinkAt(k, k.c.currentTime);
}
/** Væske som renner (kalles tett mens det helles). */
export function trickle() {
  const k = ready();
  if (k && !pouring(k, 0.4)) trickleAt(k, k.c.currentTime);
}

let rainWanted = false, rainStop: (() => void) | null = null;
/** Regnet: et bredt sus, et lysere lag av dråper, og en sakte bølge så det ikke står stille. */
function rainOn(k: Kit, t: number) {
  if (bank.rain && k.c === ctx) { // ekte regn mot et tak
    const src = k.c.createBufferSource(), g = k.c.createGain();
    src.buffer = bank.rain; src.loop = true; src.loopStart = 1; src.loopEnd = 1 + LOOPS.rain;
    g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(0.3, t, 0.4);
    src.connect(g); g.connect(k.out);
    src.start(t, 1);
    return () => { try { g.gain.setTargetAtTime(0.0001, k.c.currentTime, 0.2); src.stop(k.c.currentTime + 1); } catch { /* ok */ } };
  }
  const c = k.c, src = c.createBufferSource(), body = c.createBiquadFilter(), top = c.createBiquadFilter(), gb = c.createGain(), gt = c.createGain(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  src.buffer = k.noise; src.loop = true;
  body.type = 'bandpass'; body.frequency.value = 1500; body.Q.value = 0.35; gb.gain.value = 1;
  top.type = 'highpass'; top.frequency.value = 5200; gt.gain.value = 0.35;
  g.gain.value = 0.034;
  lfo.frequency.value = 0.13; lg.gain.value = 0.006;
  lfo.connect(lg); lg.connect(g.gain);
  src.connect(body); body.connect(gb); gb.connect(g);
  src.connect(top); top.connect(gt); gt.connect(g);
  g.connect(k.out);
  src.start(t); lfo.start(t);
  return () => { try { src.stop(); lfo.stop(); } catch { /* ok */ } };
}
/** Jevn regnlyd i bakgrunnen (starter først når lyden er vekket). */
export function setRain(v: boolean) { rainWanted = v; syncRain(); }
function syncRain() {
  const k = ready();
  if (rainStop && (!rainWanted || !k)) { rainStop(); rainStop = null; }
  if (!k || !rainWanted || rainStop) return;
  rainStop = rainOn(k, k.c.currentTime);
}

/** Pil i dartskiva. */
export function dartHit() {
  buzz(10);
  const k = ready();
  if (k && !clip(k, k.c.currentTime, 'dart', 3, 0.6)) dartAt(k, k.c.currentTime);
}
/** Dragen blunker: et lite knurr. */
export function growl() {
  const k = ready();
  if (k) growlAt(k, k.c.currentTime);
}
/** En liten fanfare fra karaokeanlegget (egen, ikke en ekte sang). */
export function jingle() {
  const k = ready();
  if (k) jingleAt(k, k.c.currentTime);
}

/** Alle lydene etter hverandre i en gitt lydkontekst, til lytteprøver (brukes bare under utvikling). */
export function soundDemo(c: BaseAudioContext) {
  const k = kit(c);
  const loop = (name: 'shake' | 'pour' | 'rain', t: number, secs: number, vol: number) => {
    const buf = bank[name]; if (!buf) return;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = 1; src.loopEnd = 1 + LOOPS[name];
    g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(vol, t, 0.04); g.gain.setTargetAtTime(0.0001, t + secs, 0.08);
    src.connect(g); g.connect(k.out); src.start(t, 1); src.stop(t + secs + 0.6);
  };
  const hit = (t: number, v: number) => { const a = Math.min(1, v); clip(k, t, 'clack', 5, 0.1 + Math.pow(a, 1.2) * 0.9, 0.25 + a * 0.75); };
  let t = 0.2;
  clip(k, t, 'cue', 3, 0.9); hit(t + 0.35, 0.9); hit(t + 0.5, 0.5); hit(t + 0.58, 0.3); thudAt(k, t + 0.8, 0.7); hit(t + 1.1, 0.2); thudAt(k, t + 1.4, 0.3);
  clip(k, t + 1.9, 'cue', 3, 0.5, 0.6); hit(t + 2.2, 0.4); hit(t + 2.5, 0.15);
  t = 3.4; clip(k, t, 'pot', 1, 0.9);
  t = 4.6; for (let i = 0; i < 4; i++) clip(k, t + i * 0.45, 'ice', 4, 0.5);
  t = 6.8; loop('pour', t, 2, 0.4);
  t = 9.4; loop('shake', t, 2.6, 0.45);
  t = 12.8; for (let i = 0; i < 3; i++) clip(k, t + i * 0.6, 'dart', 3, 0.6);
  t = 14.8; growlAt(k, t);
  t = 15.8; jingleAt(k, t);
  t = 17.8; loop('rain', t, 5, 0.3);
  return 24;
}
/** Er opptakene lastet? (til lytteprøver) */
export const soundBank = () => Object.keys(bank);
