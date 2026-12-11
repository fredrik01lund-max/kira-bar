/**
 * Katten på den vanlige nettsiden (bare PC med mus). En flat tegning i Canvas 2D: hvit og rund, tykk brun strek,
 * prikkøyne, rosa kinn og ører, og en liten ferskenfarget flekk ved høyre øre, som er Kiras egen katt.
 * Bygges til /katt.js (scripts/katt-bygg.mjs) og hentes av public/mus.js først når musa beveger seg.
 *
 * Katten står bak det man peker på: det av den som er bak kanten, klippes bort langs knappens eller kulas form.
 * Potene tegnes etterpå uten klipp, oppå kanten, så den holder seg fast.
 * Over toppknappene er det ikke plass; der henger den under knappen og holder i underkanten.
 *
 * Lokale koordinater: CSS-piksler, (0, 0) er midt på kanten katten holder i, y peker nedover som på skjermen.
 */

const CW = 220, CH = 200, ABOVE = 120; // lerretet: 120 px over kanten, 80 px under (omvendt når den henger under)
const INK = '#5a3828', WHITE = '#ffffff', SHADE = '#f8e1d8', EAR = '#f5a9a1', BLUSH = 'rgba(244,150,150,.55)';
const PATCH = '#f2d2b6', TONGUE = '#ee8279', LW = 2.6;

export type Style = 'peek' | 'pop' | 'paws' | 'walk' | 'wave' | 'hang';
const STYLES: Style[] = ['peek', 'pop', 'paws', 'walk', 'wave'];

interface Pose { rise: number; grab: number; grabR: number; slide: number; tilt: number; squash: number; open: number; wave: number; walk: number }

let canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, dpr = 1;
let target: Element | null = null, leaving = 0, shownAt = 0, catX = 0, anchorX = 0, mouseX = 0, mouseY = 0;
let rect: DOMRect | null = null, rad = 0, edge = 0, E = ABOVE;
let down = false, round = false, ballR = 0, ballX = 0, ballY = 0, raf = 0, tapAt = -9;
let style: Style = 'peek', lastStyle: Style | '' = '', side = 1, walkW = 85, only: Style | null = null;
/** Valg for show(): style låser inngangen, pin lar katten stå ved x selv på smale ting (brukes på mobil). */
export interface ShowOpts { style?: Style; pin?: boolean }
let queued: { el: Element; x: number; y: number; o?: ShowOpts } | null = null;
let pinned = false, anchorOff = 0; // anchorOff: hvor på tingen katten står, målt fra venstre kant, så den følger med når tingen flytter seg
let nextBlink = 0, nextMeow = 0, nextTwitch = 0, lookX = 0, lookY = 0;

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const clamp01 = (t: number) => clamp(t, 0, 1);
const easeBack = (t: number, c = 1.9) => { t = clamp01(t) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const ease = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const bump = (t: number, at: number, w: number) => Math.max(0, 1 - Math.abs(t - at) / w);

function build() {
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${CW}px;height:${CH}px;pointer-events:none;z-index:2147483000;visibility:hidden`;
  dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = CW * dpr; canvas.height = CH * dpr;
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d')!;
}

function radiusOf(el: Element, w: number) {
  const br = getComputedStyle(el).borderTopLeftRadius;
  return /%$/.test(br) ? parseFloat(br) / 100 * w : parseFloat(br) || 0;
}

/** Hvor kanten er rett under x: flat på knapper, buet på kuler. */
function edgeY(x: number) {
  if (!round) return 0;
  const dx = x - ballX;
  return dx * dx >= ballR * ballR ? ballR : ballY - Math.sqrt(ballR * ballR - dx * dx);
}

/** Hvordan katten kommer fram, sekund for sekund. rise 0 = gjemt bak kanten, 1 = framme. */
function entrance(t: number): Pose {
  const p: Pose = { rise: 1, grab: 1, grabR: 1, slide: 0, tilt: 0, squash: 0, open: 0, wave: 0, walk: 0 };
  switch (style) {
    case 'peek': // Ørene og øynene først, ser på deg med hodet på skrå, så helt opp og «hei!».
      p.rise = t < .9 ? easeOut(t / .35) * .8 : .8 + .2 * easeBack((t - .9) / .3, 2.4);
      p.grab = p.grabR = easeBack((t - .95) / .25);
      p.tilt = .2 * ease(t / .35) * (1 - ease((t - .85) / .25));
      p.open = bump(t, 1.2, .3);
      break;
    case 'pop': // Spretter opp med åpen munn, strekker seg og lander.
      p.rise = easeBack(t / .3, 2.6);
      p.grab = p.grabR = easeBack((t - .2) / .2);
      p.squash = .14 * bump(t, .14, .12) - .1 * bump(t, .36, .14);
      p.open = t < .55 ? ease(t / .1) : 1 - ease((t - .55) / .15);
      break;
    case 'paws': // Potene kommer over kanten først, så titter hodet opp mellom dem.
      p.grab = p.grabR = easeBack(t / .28);
      p.rise = easeBack((t - .4) / .32);
      p.open = bump(t, .95, .25) * .7;
      break;
    case 'walk': { // Går inn bak knappen fra siden, vagger, stopper midt på og tar tak.
      const m = 1 - ease((t - .75) / .2);
      p.rise = ease(t / .12);
      p.slide = side * walkW * (1 - easeOut(t / .9));
      p.walk = m;
      p.open = m * .8;
      p.grab = p.grabR = easeBack((t - .9) / .25);
      break;
    }
    case 'wave': // Kommer opp, tar tak med den ene poten og vinker med den andre.
      p.rise = easeBack(t / .32);
      p.grab = easeBack((t - .2) / .2);
      p.wave = ease((t - .3) / .15) * (1 - ease((t - 1.35) / .2));
      p.grabR = p.grab;
      p.open = bump(t, .85, .45);
      break;
    case 'hang': { // Under toppknappene: holder i underkanten og slipper seg ned. Faller til armene er strake, fjærer litt opp, og gynger.
      const tf = .32;
      p.rise = t < tf ? (t / tf) * (t / tf) : 1 - .1 * Math.abs(Math.sin((t - tf) * 17)) * Math.exp(-(t - tf) * 7);
      p.open = bump(t, .55, .35) * .8;
      break;
    }
  }
  return p;
}

function pathEar(sx: number) {
  ctx.beginPath();
  ctx.moveTo(sx * 31.5, -6);
  ctx.quadraticCurveTo(sx * 35, -17, sx * 33.5, -29);
  ctx.quadraticCurveTo(sx * 25, -28, sx * 16, -23.5);
  ctx.closePath();
}
function pathHead() {
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.bezierCurveTo(19, -26, 30, -20, 32, -6);
  ctx.bezierCurveTo(35, 8, 33, 22, 18, 25.5);
  ctx.bezierCurveTo(8, 27.5, -8, 27.5, -18, 25.5);
  ctx.bezierCurveTo(-33, 22, -35, 8, -32, -6);
  ctx.bezierCurveTo(-30, -20, -19, -26, 0, -26);
  ctx.closePath();
}
function inkFill(fill: string, lw = LW) {
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();
}

function drawHead(happy: number, blink: number, open: number, twitch: number) {
  // Ørene bak hodet, så hodets strek går over ørenes rot.
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(sx * 24, -14); ctx.rotate(sx * (sx > 0 ? twitch * .25 : 0)); ctx.translate(-sx * 24, 14);
    pathEar(sx); inkFill(WHITE);
    ctx.beginPath(); ctx.moveTo(sx * 29.5, -12); ctx.quadraticCurveTo(sx * 31.5, -19, sx * 30.8, -25.5); ctx.quadraticCurveTo(sx * 26, -25, sx * 21, -23); ctx.closePath();
    ctx.fillStyle = EAR; ctx.fill();
    ctx.restore();
  }
  pathHead(); ctx.fillStyle = WHITE; ctx.fill();
  ctx.save(); pathHead(); ctx.clip();
  ctx.fillStyle = SHADE; ctx.beginPath(); ctx.ellipse(33, 12, 13, 24, -.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PATCH; ctx.beginPath(); ctx.ellipse(21, -21, 10, 6.5, .5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  pathHead(); ctx.strokeStyle = INK; ctx.lineWidth = LW; ctx.stroke();

  // Ansiktet flytter seg litt mot pekeren, så det ser ut som katten snur seg.
  ctx.save(); ctx.translate(lookX * 2.4, lookY * 1.6);
  ctx.fillStyle = BLUSH;
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 22.5, 9, 5.6, 3.6, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const sx of [-1, 1]) {
    const x = sx * 13.5 + lookX * .8, y = 2.5 + lookY * .6;
    ctx.beginPath();
    if (happy > .35) { ctx.lineWidth = 2.3; ctx.moveTo(x - 4, y + 1.8); ctx.lineTo(x, y - 2.2); ctx.lineTo(x + 4, y + 1.8); ctx.stroke(); }
    else if (blink > .5) { ctx.lineWidth = 2.3; ctx.moveTo(x - 3.6, y + .5); ctx.quadraticCurveTo(x, y + 2.2, x + 3.6, y + .5); ctx.stroke(); }
    else { ctx.ellipse(x, y, 3.3, 3.6, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.translate(0, 6.5); ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.moveTo(-4.2, 0); ctx.quadraticCurveTo(-2.1, 2.6, 0, .7); ctx.quadraticCurveTo(2.1, 2.6, 4.2, 0);
  if (open > .12) {
    const h = 2 + 8.5 * open;
    ctx.bezierCurveTo(4.8, h * 1.35, -4.8, h * 1.35, -4.2, 0);
    ctx.fillStyle = TONGUE; ctx.fill();
  }
  ctx.stroke();
  ctx.restore();
}

function drawBody() {
  ctx.beginPath(); ctx.roundRect(-18, 12, 36, 32, 15); inkFill(WHITE);
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 8, 44, 6.5, 4, 0, 0, Math.PI * 2); inkFill(WHITE); }
}

function drawArm(x0: number, y0: number, x1: number, y1: number, cx?: number, cy?: number) {
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0);
  if (cx === undefined || cy === undefined) ctx.lineTo(x1, y1); else ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.strokeStyle = INK; ctx.lineWidth = 9 + 2 * LW; ctx.stroke();
  ctx.strokeStyle = WHITE; ctx.lineWidth = 9; ctx.stroke();
}
/** Pote som hviler på kanten: en liten kuppel, flat mot kanten. flip: henger under (kuppelen peker ned). */
function drawPaw(x: number, y: number, rot: number, k: number, flip: boolean) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, flip ? -k : k);
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 7, 0, Math.PI, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = WHITE; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 8, 7, 0, Math.PI, Math.PI * 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(0, 0); ctx.lineWidth = 1.7; ctx.stroke();
  ctx.restore();
}
function drawWavePaw(x: number, y: number, rot: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.ellipse(0, 0, 5.6, 6.2, 0, 0, Math.PI * 2); inkFill(WHITE, 2.4);
  ctx.restore();
}

/** Et punkt i hodets egne koordinater (midt i hodet = 0, 0) gjort om til lerretets, med samme vipp og skalering som hodet. */
function headPoint(lx: number, ly: number, hx: number, hy: number, tilt: number, sx: number, sy: number) {
  const x = lx * sx, y = (ly - 26) * sy, c = Math.cos(tilt), s = Math.sin(tilt);
  return { x: hx + x * c - y * s, y: hy + 26 + x * s + y * c };
}

/**
 * Hvor en pote er på vei fra bak kanten, over den og ned på den. u 0: gjemt bak kanten, .5: over kanten, 1: ligger på kanten.
 * Positiv avstand er inn bak knappen (nedover når katten er over, oppover når den henger under).
 */
function pawPath(px: number, u: number, dir: number) {
  u = clamp01(u);
  const off = (1 - u) * (1 - u) * 12 + 2 * u * (1 - u) * -30;
  return { x: px, y: edgeY(px) + dir * (1 + off), behind: u < .5 };
}

function frame(now: number) {
  raf = 0;
  const t = (now - shownAt) / 1000;
  if (target && !target.isConnected) { target = null; queued = null; }
  if (target) {
    const r = target.getBoundingClientRect(); rect = r;
    rad = radiusOf(target, r.width);
    round = rad >= r.width * .45 && Math.abs(r.width - r.height) < 4;
    ballR = r.width / 2;
    down = !round && r.top < 70;
    E = down ? CH - ABOVE : ABOVE;
    anchorX = r.left + anchorOff;
    catX = Math.round(r.width < 240 && !pinned ? r.left + r.width / 2 : clamp(anchorX, r.left + 40, r.right - 40));
    if (pinned) catX = Math.round(clamp(catX, 42, innerWidth - 42)); // aldri delvis utenfor skjermen
    edge = Math.round(down ? r.bottom : r.top);
    ballX = r.left + ballR - catX; ballY = r.top + ballR - edge;
    canvas.style.translate = `${catX - CW / 2}px ${edge - E}px`;
  }
  if (!rect) return;
  const dir = down ? -1 : 1; // 1: katten er over kanten, -1: henger under

  const p = entrance(t);
  const gone = leaving ? (now - leaving) / 1000 : 0;
  let pawsOn = true;
  if (leaving) {
    p.wave = 0;
    if (style === 'hang') {
      // Klatrer opp bak knappen igjen; potene slipper først når kroppen er borte.
      p.rise = Math.min(p.rise, 1 - ease(gone / .22));
      pawsOn = gone < .22;
    } else {
      // Slipper kanten (potene går tilbake over kanten), og faller ned bak med tyngdekraft.
      const letGo = 1 - ease(gone / .12);
      p.grab = Math.min(p.grab, letGo); p.grabR = Math.min(p.grabR, letGo);
      if (style === 'walk') { p.slide = side * walkW * ease((gone - .08) / .3); p.walk = 1; }
      else { const f = clamp01((gone - .08) / .24); p.rise = Math.min(p.rise, 1 - f * f); }
    }
  }

  // Øynene følger pekeren.
  const headPageY = edge - dir * 22;
  lookX += (clamp((mouseX - catX - p.slide) / 140, -1, 1) - lookX) * .15;
  lookY += (clamp((mouseY - headPageY) / 140, -1, 1) - lookY) * .15;
  if (now > nextBlink) nextBlink = now + 2200 + Math.random() * 2800;
  const blink = bump(now, nextBlink - 2200, 80);
  if (now > nextMeow) nextMeow = now + 5000 + Math.random() * 5000;
  const meow = t > 2 ? bump(now, nextMeow - 5000, 220) : 0;
  if (now > nextTwitch) nextTwitch = now + 1800 + Math.random() * 3000;
  const twitch = bump(now, nextTwitch - 1800, 130);
  const happy = bump((now - tapAt) / 1000, .3, .3);
  const open = Math.max(p.open, meow * .7, happy);

  // Hodet: gjemt bak kanten eller framme, pluss vagging når den går og et lite hopp ved klikk.
  const shown = down ? 31 : -22, hidden = down ? -66 : 64;
  const step = Math.sin(t * 15);
  let hy = hidden + (shown - hidden) * p.rise;
  hy -= dir * (happy * (down ? 2 : 4) + Math.abs(step) * 3 * p.walk);
  let hx = p.slide;
  const breathe = Math.sin(now / 520);
  const sy = 1 + p.squash + .02 * breathe, sx = 1 - p.squash * .6 - .015 * breathe;
  let tilt = p.tilt + step * .09 * p.walk + happy * .06 * dir;
  if (down) {
    // Henger i potene: svinger som en pendel rundt grepet, svinget dør ut, og den gynger svakt etterpå.
    const a = .1 * Math.sin((t - .32) * 6.2) * Math.exp(-Math.max(0, t - .32) * 1.6) * (t > .32 ? 1 : 0) + .03 * Math.sin(now / 1100);
    hx = -hy * Math.sin(a); hy = hy * Math.cos(a); tilt += a;
  }

  // Potene: venstre og høyre. Holder i kanten, er på vei over den, eller (høyre) vinker.
  const paws: { x: number; y: number; behind: boolean; rot: number; k: number; wave: boolean }[] = [];
  const arms: { x0: number; y0: number; x1: number; y1: number; c?: { x: number; y: number } }[] = [];
  for (const s of [-1, 1]) {
    const g = s < 0 ? p.grab : p.grabR;
    // Skuldrene sitter der hodet møter kroppen. Henger den, går armene ut rundt kinnene og opp til kanten.
    const shoulder = headPoint(s * (down || (s > 0 && p.wave > .01) ? 17 : 13), down ? 24 : 22, hx, hy, tilt, sx, sy);
    const reach = down ? 33 : 18.5;
    let pos = pawPath(hx * (down ? 0 : 1) + s * reach, down ? 1 : g, dir);
    if (!pawsOn || (!down && g < .02)) continue;
    let wave = false;
    if (s > 0 && p.wave > .01 && !down) {
      // Vinker: armen dreier rundt skuldra, og poten går jevnt mellom kanten og vinkestillingen.
      const th = .95 + Math.sin(t * 15) * .3, L = 34, w = p.wave;
      const wx = shoulder.x + L * Math.sin(th), wy = shoulder.y - L * Math.cos(th);
      pos = { x: pos.x + (wx - pos.x) * w, y: pos.y + (wy - pos.y) * w, behind: false };
      wave = w > .5;
    }
    const rot = round && !wave ? Math.atan2(pos.x - ballX, Math.sqrt(Math.max(1, ballR * ballR - (pos.x - ballX) ** 2))) : 0;
    paws.push({ ...pos, rot, k: .75 + .25 * clamp01(down ? 1 : g), wave });
    arms.push({ x0: shoulder.x, y0: shoulder.y, x1: pos.x, y1: pos.y + dir * 4, c: down ? headPoint(s * 41, 4, hx, hy, tilt, sx, sy) : undefined });
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, CW, CH);
  ctx.translate(CW / 2, E);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // Bak kanten: bare det som er utenfor knappen eller kula, og på riktig side av kanten.
  ctx.save();
  ctx.beginPath();
  if (down) ctx.rect(-CW / 2, 0, CW, CH - E); else ctx.rect(-CW / 2, -E, CW, E + (round ? 9 : 0));
  ctx.clip();
  ctx.beginPath(); ctx.rect(-CW / 2, -E, CW, CH);
  if (round) ctx.arc(ballX, ballY, ballR, 0, Math.PI * 2);
  else ctx.roundRect(rect.left - catX, rect.top - edge, rect.width, rect.height, Math.min(rad, rect.width / 2, rect.height / 2));
  ctx.clip('evenodd');
  const headTransform = () => { ctx.translate(hx, hy + 26); ctx.rotate(tilt); ctx.scale(sx, sy); ctx.translate(0, -26); };
  ctx.save(); headTransform(); drawBody(); ctx.restore();
  // Armene går fra skuldrene, bak hodet, til potene.
  for (const a of arms) drawArm(a.x0, a.y0, a.x1, a.y1, a.c?.x, a.c?.y);
  for (const q of paws) if (q.behind) drawPaw(q.x, q.y, q.rot, q.k, down);
  ctx.save(); headTransform(); drawHead(happy, blink, open, twitch); ctx.restore();
  ctx.restore();

  // Foran: potene som ligger på kanten eller vinker.
  for (const q of paws) {
    if (q.behind) continue;
    if (q.wave) drawWavePaw(q.x, q.y, Math.sin(t * 15) * .3); else drawPaw(q.x, q.y, q.rot, q.k, down);
  }

  if (leaving && gone > .4) {
    canvas.style.visibility = 'hidden'; leaving = 0; target = null; rect = null;
    if (queued) { const n = queued; queued = null; start(n.el, n.x, n.y, n.o); }
    return;
  }
  raf = requestAnimationFrame(frame);
}

function kick() { if (!raf) raf = requestAnimationFrame(frame); }

function start(el: Element, x: number, y: number, o: ShowOpts = {}) {
  target = el; leaving = 0;
  const r = el.getBoundingClientRect();
  const rd = radiusOf(el, r.width);
  const isRound = rd >= r.width * .45 && Math.abs(r.width - r.height) < 4;
  const isDown = !isRound && r.top < 70;
  // Inn fra siden bare bak brede knapper (ellers ville den gå i lufta). Under toppknappene henger den alltid.
  const wide = !isRound && r.width >= 150;
  walkW = Math.min(85, r.width / 2 - 14);
  pinned = !!o.pin;
  anchorOff = x - r.left;
  const pick = o.style ? [o.style] : only ? [only] : STYLES.filter(s => s !== lastStyle && (s !== 'walk' || wide));
  style = isDown ? 'hang' : pick[Math.floor(Math.random() * pick.length)] || 'pop';
  if (!isDown) lastStyle = style;
  side = x < r.left + r.width / 2 ? -1 : 1;
  shownAt = performance.now(); anchorX = x; mouseX = x; mouseY = y; lookX = 0; lookY = 0;
  canvas.style.visibility = 'visible';
  kick();
}

export function show(el: Element, x: number, y: number, o?: ShowOpts) {
  if (!canvas) build();
  mouseX = x; mouseY = y;
  if (el === target && !leaving) return;
  // Er katten framme et annet sted, går den først bort derfra, så kommer den fram her.
  if (target && el !== target) { queued = { el, x, y, o }; if (!leaving) leaving = performance.now(); kick(); return; }
  start(el, x, y, o);
}

export function hide() {
  queued = null;
  if (!target || leaving) return;
  leaving = performance.now();
  kick();
}

export function look(x: number, y: number) { mouseX = x; mouseY = y; }
export function tap() { tapAt = performance.now(); }

/** Bare til testene: låser inngangen. */
export function _style(s: Style | null) { only = s; lastStyle = ''; }
