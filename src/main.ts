import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildStreet, SIGN_STEPS } from './street';
import { buildGlow } from './glow';
import { buildRoom, BAR_CX, COUNTER_Z, BACK_Z, KARAOKE } from './room';
import { buildPim, BAR_LIFT, BAR_BACK } from './pim';
import { Table, L, W, R, FELT_Y, TS, LEG_DROP } from './table';
import { wake, soundOn, setSound, setRain, dartHit, growl, jingle, soundDemo, soundBank } from './sound';
import { loadWeather } from './weather';
import { musicOn, setMusic, setInside, musicPlaying, beat } from './music';
import { greeting, addGame, verdict, record, pimLevel } from './memory';
import { PLACES, type PlaceId, PIM_LINES, GAME_LINES, MENU, LOOKS, SECRET_LINES } from './content';
import { loadMatches, tickerLines } from './matches';
import { mixBody, matchesBody, ballChip, wire, openText, openClass } from './panels';
import { easeInOut, samuiHour, isOpen, easeOutBack } from './util';
import { Game } from './game';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TZ = -6.2; // bordets plass på terrassen
const FY = (FELT_Y + LEG_DROP) * TS; // filtens høyde over gulvet
const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------- Renderer ----------
const canvas = $<HTMLCanvasElement>('c');
// Svake mobiler: gikk det tregt sist (huskes bare på telefonen), eller sier telefonen selv at den har lite å gå på,
// starter siden lett: uten kantutjevning og glød, og med lavere oppløsning. Ellers ser alt ut som før.
const LITE_KEY = 'kira-lett';
const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
let lite = (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) || (navigator.hardwareConcurrency || 8) <= 2 || !!nav.connection?.saveData;
try { lite = lite || localStorage.getItem(LITE_KEY) === '1'; } catch { /* privat modus */ }
const liteAsk = new URLSearchParams(location.search).get('lite'); // ?lite=1 / ?lite=0 overstyrer
if (liteAsk !== null) lite = liteAsk !== '0';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
let pxCap = lite ? 1.5 : 2;
renderer.setPixelRatio(Math.min(devicePixelRatio, pxCap));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#070b24');
scene.fog = new THREE.Fog('#070b24', 34, 120);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const hemi = new THREE.HemisphereLight('#7f8dff', '#1a1020', 0.55);
const sun = new THREE.DirectionalLight('#fff4dc', 0);
sun.position.set(-10, 22, 16);
scene.add(hemi, sun);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);

// Glød rundt neon og lyspærer. Slås av for godt hvis mobilen ikke holder farten (?glow=0 / ?glow=1 overstyrer).
const glow = buildGlow(renderer, scene, camera);
const glowAsk = new URLSearchParams(location.search).get('glow');
let glowOn = glowAsk === '1' || (glowAsk === null && !lite), glowK = 1, slowFor = 0, glowTry = 0, glowSum = 0, glowN = 0, glowBase = 0;
function draw() {
  renderer.render(scene, camera);
  if (glowOn) glow.render(glowK);
}

// Mister nettleseren 3D-flaten (skjer på svake mobiler og i apper som Messenger), blir bildet stående stille.
// three.js henter den inn igjen når den kommer tilbake. Kommer den ikke, lastes siden lett én gang, og ellers vises den enkle siden.
let ctxTimer = 0;
canvas.addEventListener('webglcontextlost', () => {
  clearTimeout(ctxTimer);
  ctxTimer = window.setTimeout(() => {
    let tried = false;
    try { tried = sessionStorage.getItem('kira-3d-tapt') === '1'; sessionStorage.setItem('kira-3d-tapt', '1'); localStorage.setItem(LITE_KEY, '1'); } catch { tried = true; }
    if (tried) location.replace(import.meta.env.BASE_URL + 'all/'); else location.reload();
  }, 4000);
});
canvas.addEventListener('webglcontextrestored', () => { clearTimeout(ctxTimer); layout(); });

// Går det fortsatt tregt etter at gløden er prøvd, senkes oppløsningen ett trinn og farten måles på nytt.
// Hjelper det ikke (da er det ikke tegningen som er treg), settes oppløsningen tilbake og siden får være i fred.
let slow2 = 0, liteTry = 0, liteSum = 0, liteN = 0, liteBase = 0, pxWas = pxCap, liteDone = false;
function setPx(cap: number) { pxCap = cap; renderer.setPixelRatio(Math.min(devicePixelRatio, pxCap)); layout(); }
function tune(raw: number) {
  if (liteTry === 0) {
    slow2 = raw > 0.03 ? slow2 + raw : Math.max(0, slow2 - raw * 2);
    if (slow2 > 3) { slow2 = 0; liteTry = 1; liteSum = liteN = 0; }
    return;
  }
  liteSum += raw; liteN++;
  if (liteTry === 1 && liteSum > 1) {
    liteBase = liteSum / liteN; liteSum = liteN = 0; liteTry = 2; pxWas = pxCap;
    if (Math.min(devicePixelRatio, pxCap) > 1) setPx(pxCap > 1.5 && devicePixelRatio > 1.5 ? 1.5 : 1);
    else { scene.traverse(o => { const l = o as THREE.Light; if (l.isLight && l.castShadow) l.castShadow = false; }); liteDone = true; }
  } else if (liteTry === 2 && liteSum > 2) {
    liteTry = 0;
    if (liteDone) return;
    if (liteSum / liteN > liteBase * 0.85) { setPx(pxWas); liteDone = true; return; }
    try { localStorage.setItem(LITE_KEY, '1'); } catch { /* privat modus */ }
  }
}

// ---------- Verden ----------
const street = buildStreet();
const room = buildRoom(0, TZ);
const pim = buildPim();
const table = new Table();
table.group.position.z = TZ;
scene.add(street.group, room.group, table.group, pim.group);

// To oransje kulelamper over bordet
const pendants: THREE.Group[] = [];
for (const s of [-1, 1]) {
  const p = new THREE.Group();
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), new THREE.MeshBasicMaterial({ color: '#e8e8f0' }));
  cord.position.y = -0.25;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshStandardMaterial({ color: '#ff6a2b', emissive: '#ff4a12', emissiveIntensity: 1.3, roughness: 0.35 }));
  ball.position.y = -0.62;
  p.add(cord, ball);
  p.userData.side = s;
  scene.add(p);
  pendants.push(p);
}
// Pim står i døråpningen sett fra gata (A) og ved bordet når du er inne (B)
const pimA = P(0, 0, 0), pimB = P(0, 0, 0), PIM_BAR = P(BAR_CX, BAR_LIFT, COUNTER_Z - BAR_BACK);
let atBar = false, pimPop = 1;
let pimRotB = 0, inK = 0, wantIn = false;

// ---------- Kameraoppsett ----------
/** sx/sy flytter bildet til venstre/opp (brøkdel av skjermen), så knapper og panel får plass. */
type Rig = { pos: THREE.Vector3; target: THREE.Vector3; sx: number; sy: number; fov: number };
const rig = (): Rig => ({ pos: P(0, 0, 0), target: P(0, 0, 0), sx: 0, sy: 0, fov: 42 });
const rigs = { street: rig(), table: rig(), st: PLACES.map(rig) };
const probe = new THREE.PerspectiveCamera();
const v = new THREE.Vector3();

/** Finn korteste kameraavstand der alle punktene får plass innenfor rammen. */
function fit(fov: number, target: THREE.Vector3, dir: THREE.Vector3, pts: THREE.Vector3[], b: { x: number; y0: number; y1: number }, sy: number, out: Rig) {
  const y0 = b.y0 - 2 * sy, y1 = b.y1 - 2 * sy;
  probe.fov = fov; probe.aspect = camera.aspect; probe.near = 0.1; probe.far = 300;
  probe.updateProjectionMatrix();
  dir = dir.clone().normalize();
  for (let d = 1.5; d < 60; d += 0.1) {
    probe.position.copy(target).addScaledVector(dir, d);
    probe.lookAt(target);
    probe.updateMatrixWorld(true);
    const ok = pts.every(p => {
      if (v.copy(p).applyMatrix4(probe.matrixWorldInverse).z > -0.3) return false; // må ligge foran kameraet
      v.copy(p).project(probe);
      return Math.abs(v.x) <= b.x && v.y >= y0 && v.y <= y1 && v.z < 1;
    });
    if (ok) break;
  }
  out.pos.copy(probe.position);
  out.target.copy(target);
  out.sx = 0; out.sy = sy; out.fov = fov;
}

let portrait = false;
let curRig: Rig = rigs.street;
const curTarget = P(0, 0, 0);

function layout() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  portrait = w / h < 0.9;
  const ndcY = (px: number) => -1 + (2 * px) / h; // skjermhøyde over bunnen → bildekoordinat

  // Gata: skiltet flyttes over døra på stående skjerm
  if (portrait) { street.sign.position.set(0.2, 6.15, 0.3); street.sign.scale.setScalar(0.8); }
  else { street.sign.position.set(5.6, 6.2, 0.3); street.sign.scale.setScalar(1); }
  const streetPts = portrait
    ? [P(-3.4, 0, 3.5), P(3.8, 0, 3.5), P(-3.2, 7.4, 0), P(3.6, 7.4, 0)]
    : [P(-10.4, 0, 3.5), P(10.4, 0, 3.5), P(1.5, 7.7, 0), P(9.8, 7.7, 0), P(-10.4, 4.4, 0)];
  const streetFit = (below: number, out: Rig, bx = 1) => portrait
    ? fit(50, P(0.2, 3.9, 0), P(0, -0.07, 1), streetPts, { x: 0.97 * bx, y0: ndcY(below) - 0.12, y1: 0.86 }, below / (2 * h), out)
    : fit(42, P(0, 3.8, 0), P(0, -0.09, 1), streetPts, { x: 0.95 * bx, y0: ndcY(below) - 0.12, y1: 0.9 }, below / (2 * h), out);
  streetFit(streetUI.offsetHeight + 34, rigs.street);

  // Bordet: snus på stående skjerm så det går innover i rommet (du står ved enden)
  table.group.rotation.y = portrait ? Math.PI / 2 : 0;
  const hx = ((portrait ? W : L) / 2 + 0.5) * TS, hz = ((portrait ? L : W) / 2 + 0.5) * TS;
  pimA.set(0, 0, TZ - hz - 0.6);
  if (portrait) pimB.set(0.6, 0, TZ - hz - 0.7); else pimB.set(1.0, 0, TZ - hz - 0.6);
  pimRotB = portrait ? -0.2 : -0.12;
  pim.setRail(TZ - ((portrait ? L : W) / 2 + 0.46) * TS, table.group.position.y + (FELT_Y + 0.17) * TS); // ytterkanten av vanten nærmest henne
  pendants.forEach(p => p.position.set(portrait ? 0 : p.userData.side * 0.85, 4.4, TZ + (portrait ? p.userData.side * 0.85 : 0)));
  const pts = [P(-hx, FY, TZ - hz), P(hx, FY, TZ - hz), P(-hx, FY, TZ + hz), P(hx, FY, TZ + hz)];
  // Kameraet står lavt og ser over bordet inn mot bakveggen og baren. På stående skjerm holdes de to kuleknappene nederst fri.
  const shelf = ndcY(tableUI.offsetHeight + (portrait ? 88 : 6));
  if (portrait) fit(58, P(0, 1.7, TZ - 0.55), P(0, 0.485, 0.875), pts, { x: 0.96, y0: shelf, y1: 0.95 }, 0.02, rigs.table);
  else fit(52, P(-0.35, 1.26, TZ - 1.9), P(0.27, 0.39, 0.92), pts, { x: 0.6, y0: Math.max(shelf, -0.7), y1: 0.95 }, 0.03, rigs.table);
  rigs.table.pos.z = Math.min(rigs.table.pos.z, -1.05); // aldri inne i fasaden

  // Stoppene: stripa ligger nederst (eller som et kort til høyre på lav, liggende skjerm) og resten er bilde
  const side = w >= 620 && h <= 480;
  const below = side ? 0 : strip.offsetHeight + (w >= 620 ? 14 : 0);
  const sx = side ? (strip.offsetWidth + 24) / 2 / w : 0, sy = below / (2 * h);
  const bx = 1 - 2 * sx;
  const b = { x: 0.9 * bx, y0: ndcY(below + 10), y1: 1 - 112 / h };
  const fovS = portrait ? 62 : 46;
  const st = (id: PlaceId, target: THREE.Vector3, dir: THREE.Vector3, p: THREE.Vector3[]) => {
    const r = rigs.st[PLACES.findIndex(x => x.id === id)];
    fit(fovS, target, dir, p, b, sy, r);
    r.sx = sx;
  };
  const [kx, kz] = KARAOKE;
  st('bar', P(BAR_CX, 2.7, COUNTER_Z - 1.2), P(-0.14, 0.13, 1), [P(BAR_CX - 1.4, 1.7, COUNTER_Z - 0.3), P(BAR_CX + 1.4, 1.7, COUNTER_Z - 0.3), P(BAR_CX, 4.5, COUNTER_Z - 1.5), P(BAR_CX, 4.5, COUNTER_Z - 3.6)]);
  if (portrait) st('tv', P(-9.4, 2.35, -7.8), P(1, 0.13, 0.3), [P(-9.88, 3.75, -7.1), P(-9.88, 3.75, -9.3), P(-9.88, 2.25, -9.3), P(-7.4, 1.25, -6.3), P(-7.4, 1.25, -7.5)]);
  else st('tv', P(-9.88, 2.7, -6.0), P(1, 0.03, 0.12), [P(-9.88, 3.7, -2.7), P(-9.88, 3.7, -9.3), P(-9.88, 1.4, -2.7), P(-9.88, 1.4, -9.3)]);
  st('darts', P(-1.75, 2.75, BACK_Z), P(0.1, 0.05, 1), [P(-2.9, 4.25, BACK_Z), P(-0.6, 4.25, BACK_Z), P(-2.9, 1.6, BACK_Z), P(-0.6, 1.6, BACK_Z)]);
  st('stage', P(kx + 0.1, 2.0, kz - 0.1), P(0.8, 0.12, 0.6), [P(kx - 1.0, 0.1, kz + 0.9), P(kx + 1.3, 0.1, kz - 1.2), P(kx + 0.2, 4.05, kz), P(kx - 0.9, 1.4, kz - 0.7)]);

  if (!fly) setCam(curRig);
}
function setView(sx: number, sy: number) {
  camera.setViewOffset(innerWidth, innerHeight, innerWidth * sx, innerHeight * sy, innerWidth, innerHeight);
}
function setCam(r: Rig) {
  curRig = r;
  camera.position.copy(r.pos);
  curTarget.copy(r.target);
  camera.lookAt(curTarget);
  camera.fov = r.fov;
  setView(r.sx, r.sy);
}

// ---------- Tilstand ----------
type Mode = 'street' | 'table' | 'station';
let mode: Mode = 'street';
let here = 0;            // stedet kameraet står ved (1–4 i PLACES), 0 = ingen
const placeId = () => (here ? PLACES[here - 1].id : '');
let outside = true;      // står kameraet ute på gata?
let fly: { t: number; dur: number; from: Rig; to: Rig; pos: THREE.Curve<THREE.Vector3>; tgt: THREE.Curve<THREE.Vector3>; done: () => void } | null = null;

const streetUI = $('street-ui'), tableUI = $('table-ui'), bubble = $<HTMLButtonElement>('pim-bubble');
const lookBtn = $<HTMLButtonElement>('look'), strip = $('strip'), panel = $('panel'), panelBody = $('panel-body'), shade = $('shade');
const spinBtn = $<HTMLButtonElement>('spin'), spinPick = $('spin-pick'), spBall = spinPick.querySelector<HTMLElement>('.sp-ball')!;
const menuBtn = $<HTMLButtonElement>('menu-btn'), menu = $('menu');
const amp = (s: string) => s.replace('&', '&amp;');

/** Fly kameraet til et oppsett. Skal det inn eller ut av huset, går turen gjennom døra. */
function flyTo(to: Rig, dur: number, toOutside: boolean, done: () => void) {
  const from: Rig = { pos: camera.position.clone(), target: curTarget.clone(), sx: curRig.sx, sy: curRig.sy, fov: camera.fov };
  const pos = [from.pos], tgt = [from.target];
  if (outside && !toOutside) { pos.push(P(0, 2.3, 6), P(0, 2.4, 0.4), P(0, 2.7, -2.4)); tgt.push(P(0, 2.0, -6), P(2.2, 2.2, -13)); }
  if (!outside && toOutside) { pos.push(P(0, 2.7, -2.4), P(0, 2.4, 0.4), P(0, 2.3, 6)); tgt.push(P(0, 2.0, 4), P(0, 3, 0)); }
  pos.push(to.pos.clone()); tgt.push(to.target.clone());
  outside = toOutside;
  fly = { t: 0, dur: calm ? 0.001 : dur, from, to, pos: new THREE.CatmullRomCurve3(pos, false, 'centripetal'), tgt: new THREE.CatmullRomCurve3(tgt, false, 'centripetal'), done };
}

function goInside() {
  setInside(true);
  if (mode !== 'street' || fly) return;
  streetUI.classList.add('out');
  wantIn = true;
  if (history.state?.kira !== 'in') history.pushState({ kira: 'in' }, '');
  flyTo(rigs.table, 3.4, false, () => {
    document.body.classList.add('inside');
    menuBtn.hidden = false;
    showTable();
    const hi = greeting(); // Pim husker deg fra sist
    if (!isOpen(samuiHour())) { asleep = true; pim.setSleep(true); say('Zzz', 900); setTimeout(wakePim, 2800); return; } // stengt: hun sover litt, så vekker musikken henne
    setTimeout(() => { if (extraLine && mode === 'table' && !game.active && clock > bubbleUntil) { say(extraLine, 5.5); extraLine = ''; } }, 9000);
    if (game.active) say(PIM_LINES.back, 3);
    else if (game.over) invite(PIM_LINES.again, 8);
    else if (hi) invite(hi, 8);
    else { invite(PIM_LINES.hello, 8); sayNext = { s: PIM_LINES.how, secs: 6 }; } // første gang: hun inviterer, og forklarer så hvordan du støter
    pim.wave(clock, 2.6);
  });
}
// Stengt: Pim sover ved bordet og våkner av første trykk, eller av musikken litt etter
let asleep = false, extraLine = '';
function wakePim() {
  if (!asleep || mode !== 'table') return;
  asleep = false;
  pim.setSleep(false);
  setTimeout(() => { if (mode === 'table' && !game.active) { say('Hm?! We open 14:00 na. OK, you look around ka', 5); sayNext = { s: PIM_LINES.sleepy, secs: 8, go: true }; pim.wave(clock, 2); } }, 50);
}
addEventListener('pointerdown', wakePim, { capture: true });
function goOutside() {
  setInside(false);
  if (!wantIn) return;
  if (fly || mode !== 'table') { pending = goOutside; return; } // midt i en flytur: gå ut når kameraet er framme
  hideTable();
  closeMenu();
  menuBtn.hidden = true;
  document.body.classList.remove('inside');
  wantIn = false;
  flyTo(rigs.street, 2.4, true, () => { mode = 'street'; streetUI.classList.remove('out'); });
}
let wantGame = false; // «Challenge Pim» på stoppet: start partiet når kameraet er tilbake ved bordet
function showTable() {
  mode = 'table';
  leaving = false;
  if (wantGame) { wantGame = false; startGame(); }
  tableUI.classList.remove('off');
  refreshTableUI();
}
function hideTable() {
  tableUI.classList.add('off');
  bubble.classList.add('off');
}
function refreshTableUI() {
  const playing = game.active || game.over;
  lookBtn.hidden = game.active; // under et parti er det bare spillet
  playBtn.hidden = game.active;
  playBtn.textContent = game.over ? 'Play again' : 'Play Pim';
  scoreEl.hidden = !playing;
  spinBtn.hidden = !(game.active && game.turn === 'you');
  if (spinBtn.hidden && !spinPick.hidden) closeSpin();
  if (playing) {
    const on = (who: 'you' | 'pim') => (game.active && game.turn === who ? ' class="on"' : '');
    scoreEl.innerHTML = `<span${on('you')}>You</span><b>${game.score.you}-${game.score.pim}</b><span${on('pim')}>Pim</span>`;
  }
}

// ---------- Parti mot Pim ----------
const game = new Game(table);
const playBtn = $<HTMLButtonElement>('play'), scoreEl = $('score');
game.onChange = refreshTableUI;
game.say = (s, secs) => say(s, secs);
game.onPimPot = () => { if (game.over) pim.cheer(clock, 4.2); else { pim.wave(clock, 1.2); pim.react('smug', clock, 1.6); } }; // vinner hun, jubler hun; ellers et lurt smil
game.onYouPot = () => pim.react('surprise', clock, 1.1); // senker du en kule, blir hun overrasket
/** Nytt parti: Pim sier at du støter først, og så reglene i én setning. rack = false når kulene alt står oppstilt. */
function startGame(rack = true) {
  game.level = pimLevel();
  game.start(rack);
  sayNext = { s: GAME_LINES.rules, secs: 7 };
}
playBtn.addEventListener('click', () => { closeMenu(); startGame(); });

// ---------- Resultatkortet: et bilde du kan dele eller vise fram i baren ----------
const card = $('card'), cardImg = $<HTMLImageElement>('card-img'), cardNote = $('card-note');
let cardBlob: Blob | null = null, cardText = '';
const SITE = 'https://kirabarrestaurant.com/';
function wrapText(g: CanvasRenderingContext2D, s: string, x: number, y: number, w: number, lh: number) {
  let line = '';
  for (const word of s.split(' ')) {
    if (line && g.measureText(line + ' ' + word).width > w) { g.fillText(line, x, y); y += lh; line = word; }
    else line = line ? line + ' ' + word : word;
  }
  g.fillText(line, x, y);
  return y + lh;
}
/** Ta utsnittet ved siste poeng, mens Pim ennå står ved bordet.
 * Kortet kommer fortsatt opp etter at hun har fått reagere. */
function cardPhoto() {
  draw();
  const src = renderer.domElement;
  const width = Math.min(src.width * .88, src.height * .9), height = width / 2;
  const x = Math.min(src.width - width, src.width * .58 - width / 2);
  const y = Math.max(0, src.height * .36 - height / 2);
  const photo = document.createElement('canvas');
  photo.width = 1080;
  photo.height = 540;
  photo.getContext('2d')!.drawImage(src, x, y, width, height, 0, 0, photo.width, photo.height);
  return photo;
}
function makeCard(youWon: boolean, photo: HTMLCanvasElement) {
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const theme = getComputedStyle(document.documentElement);
  const color = (name: string) => theme.getPropertyValue('--v-' + name).trim();
  const text = (font: string, ink = 'ink') => {
    g.font = `${font} ${color('font')}`;
    g.fillStyle = color(ink);
  };
  g.fillStyle = color('sheet'); g.fillRect(0, 0, W, H);
  g.drawImage(photo, 0, 0);
  const top = W * 0.5;
  const fade = g.createLinearGradient(0, top - 160, 0, top);
  fade.addColorStop(0, 'transparent'); fade.addColorStop(1, color('sheet'));
  g.fillStyle = fade; g.fillRect(0, top - 160, W, 160);
  g.textAlign = 'center';
  text('600 44px', 'mute');
  g.fillText('KIRA BAR & RESTAURANT, KOH SAMUI', W / 2, top + 16, W - 96);
  text('800 90px', 'gold');
  g.fillText(youWon ? 'I beat Pim at pool!' : 'Pim beat me at pool', W / 2, top + 132, W - 92);
  text('800 156px');
  g.fillText(`${game.score.you}-${game.score.pim}`, W / 2, top + 300);
  text('700 52px');
  g.fillText('ME', 260, top + 268);
  g.fillText('PIM', W - 260, top + 268);
  text('600 52px');
  cardText = verdict(youWon);
  const y = wrapText(g, `"${cardText}"`, W / 2, top + 390, W - 108, 62);
  text('700 48px', 'gold');
  g.fillText('Pim', W / 2, y + 6);
  const r = record();
  text('400 46px', 'mute');
  g.fillText(`All time: me ${r.wins}-${r.losses} Pim. Can you beat her?`, W / 2, H - 118, W - 72);
  text('600 46px');
  g.fillText(SITE.replace('https://', ''), W / 2, H - 48);
  cardImg.src = c.toDataURL('image/jpeg', 0.9);
  cardImg.alt = `${youWon ? 'I beat Pim' : 'Pim beat me'} ${game.score.you}-${game.score.pim}. Pim says: ${cardText}`;
  cardBlob = null;
  c.toBlob(b => (cardBlob = b), 'image/jpeg', 0.9);
  cardNote.textContent = youWon ? 'Show this to Pim at the bar.' : 'Save it, share it or win it back.';
  closeMenu();
  card.hidden = false;
  history.pushState({ kira: 'result' }, '');
  $('card-close').focus();
}
function closeCard() {
  card.hidden = true;
  playBtn.focus({ preventScroll: true });
  if (history.state?.kira === 'result') history.back();
}
game.onEnd = youWon => {
  addGame(youWon);
  if (youWon) pim.react('surprise', clock, 2.2);
  const photo = cardPhoto();
  setTimeout(() => { if (game.over && mode === 'table') makeCard(youWon, photo); }, 2600);
};
$('card-close').addEventListener('click', closeCard);
$('card-again').addEventListener('click', () => { closeCard(); startGame(); });
$('card-share').addEventListener('click', async () => {
  const won = game.score.you > game.score.pim;
  const text = `${won ? 'I beat Pim at pool' : 'Pim beat me at pool'} ${game.score.you}-${game.score.pim} at Kira Bar, Koh Samui. Can you beat her?`;
  try {
    const file = cardBlob && new File([cardBlob], 'kira-pool.jpg', { type: 'image/jpeg' });
    if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text, url: SITE });
    else if (navigator.share) await navigator.share({ text, url: SITE });
    else { await navigator.clipboard.writeText(`${text} ${SITE}`); cardNote.textContent = 'Copied. Paste it anywhere.'; }
  } catch { /* delingen ble avbrutt */ }
});

// ---------- Pims boble: kort replikk som forsvinner, eller en invitasjon du kan trykke på ----------
let bubbleUntil = 0;
let sayNext: { s: string; secs: number; go?: boolean } | null = null;
function say(s: string, secs = 2.5) {
  sayNext = null;
  bubble.tabIndex = -1;
  bubble.textContent = s;
  bubble.classList.remove('off', 'go');
  bubble.removeAttribute('aria-label');
  bubbleUntil = clock + secs;
  if (!asleep) pim.talk(clock, Math.min(3.2, Math.max(0.6, s.length * 0.055))); // munnen går mens hun sier det
}
/** Pim inviterer til et parti: boblen er en knapp som starter spillet. */
function invite(s: string, secs = 8) {
  sayNext = null;
  if (mode !== 'table') return;
  bubble.tabIndex = 0;
  bubble.innerHTML = `<span>${amp(s)}</span><i aria-hidden="true">→</i>`;
  bubble.setAttribute('aria-label', `${s} Start a game against Pim`);
  bubble.classList.remove('off');
  bubble.classList.add('go');
  bubbleUntil = clock + secs;
  if (!asleep) pim.talk(clock, Math.min(3.2, Math.max(0.6, s.length * 0.055)));
}
bubble.addEventListener('click', () => { if (bubble.classList.contains('go') && mode === 'table' && !game.active) { closeMenu(); startGame(); } });

// ---------- Tingene i baren: lysende punkter du kan trykke på. Rommet er menyen. ----------
const spotsEl = $('spots');
const SPOT_AT: Record<PlaceId, THREE.Vector3> = {
  bar: P(BAR_CX, 2.2, COUNTER_Z - 0.3),
  tv: P(-9.86, 3.0, -8.2), // TV-en på venstre vegg, den kameraet går bort til
  darts: P(-1.75, 2.5, BACK_Z + 0.1),
  stage: P(KARAOKE[0] + 0.3, 1.9, KARAOKE[1] + 0.2),
};
const SPOT_NAME: Record<PlaceId, string> = { bar: 'Bar', tv: 'TV', darts: 'Darts', stage: 'Karaoke' };
const spots = PLACES.map((pl, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<span>${SPOT_NAME[pl.id]}</span>`;
  b.setAttribute('aria-label', pl.title);
  b.hidden = true;
  b.addEventListener('click', () => { closeMenu(); openPlace(i + 1); });
  spotsEl.appendChild(b);
  return b;
});
/** Punktene følger tingene i bildet. De vises bare ved bordet, utenom partiene, og bare der tingen faktisk er i bildet. */
function placeSpots() {
  const show = mode === 'table' && !fly && !game.active && inK > 0.97 && card.hidden && !pageOpen;
  spots.forEach((b, i) => {
    let ok = show;
    if (ok) {
      v.copy(SPOT_AT[PLACES[i].id]).project(camera);
      const x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight;
      ok = v.z < 1 && x > 34 && x < innerWidth - 34 && y > 76 && y < innerHeight - 130;
      if (ok && !bubble.classList.contains('off')) ok = !(x + 24 > bubbleBox.x && x - 24 < bubbleBox.z && y + 34 > bubbleBox.y && y - 24 < bubbleBox.w);
      if (ok) b.style.transform = `translate(${Math.round(x - 24)}px, ${Math.round(y - 24)}px)`;
    }
    if (b.hidden === ok) b.hidden = !ok;
  });
}

function closeMenu() { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
menuBtn.addEventListener('click', () => {
  menu.hidden = !menu.hidden;
  menuBtn.setAttribute('aria-expanded', String(!menu.hidden));
});

// ---------- Stoppene: smal stripe med én knapp, og helside der det trengs ----------
function fillStrip(n: number) {
  const s = PLACES[n - 1], k = PLACES.length;
  $('strip-ball').innerHTML = ballChip(s.n);
  $('strip-title').textContent = s.title;
  $('strip-line').textContent = s.line;
  $('strip-prev').setAttribute('aria-label', `Previous: ${PLACES[(n + k - 2) % k].title}`);
  $('strip-next').setAttribute('aria-label', `Next: ${PLACES[n % k].title}`);
  const act = $('strip-act');
  const btn = (label: string, fn: () => void, ghost = false) => {
    const b = document.createElement('button');
    b.className = 'btn small' + (ghost ? ' ghost dark' : '');
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  };
  const link = (label: string, href: string) => {
    const a = document.createElement('a');
    a.className = 'btn small ghost dark';
    a.href = import.meta.env.BASE_URL + href;
    a.textContent = label;
    return a;
  };
  act.classList.toggle('two', s.id !== 'darts');
  if (s.id === 'bar') act.replaceChildren(btn('Mix me one', () => openPage('mix')), link('Menu', 'all/#s2'));
  else if (s.id === 'tv') act.replaceChildren(btn('Matches', () => openPage('matches')), link('This week', 'football/'));
  else if (s.id === 'darts') act.replaceChildren(btn('Throw a dart', doDart));
  else {
    const label = () => (musicOn() ? 'Stop music' : 'Play music');
    const m = btn(label(), () => { setMusic(!musicOn()); showMusic(); m.textContent = label(); }, true);
    act.replaceChildren(btn('Sing', doSing), m);
  }
}

/** Trykk som kommer mens kameraet flyr, utføres når det er framme. */
let pending: (() => void) | null = null;
let leaving = false; // på vei fra et stopp tilbake til bordet
function openPlace(n: number) {
  if (mode === 'street') return;
  if (fly) { if (mode === 'station') pending = () => openPlace(n); return; }
  closeMenu();
  hideTable();
  here = n;
  mode = 'station';
  fillStrip(n);
  strip.classList.remove('off');
  document.body.classList.add('stop');
  if (history.state?.kira !== 'stop') history.pushState({ kira: 'stop' }, '');
  pim.setHalo(false);
  flyTo(rigs.st[n - 1], outside ? 2.2 : 1.5, false, () => {});
}
function closePanel() {
  if (mode !== 'station') return;
  if (fly) { pending = closePanel; return; }
  strip.classList.add('off');
  document.body.classList.remove('stop');
  here = 0;
  leaving = true;
  flyTo(rigs.table, outside ? 2.2 : 1.3, false, showTable);
}

let pageOpen = false;
function openPage(kind: 'matches' | 'mix') {
  if (mode !== 'station' || pageOpen) return;
  const s = PLACES[here - 1];
  $('panel-ball').innerHTML = ballChip(s.n);
  $('panel-title').textContent = kind === 'mix' ? 'Mix me one' : "Today's matches";
  $('panel-line').textContent = kind === 'mix' ? 'You pick, Pim makes it.' : s.line;
  panelBody.innerHTML = kind === 'mix' ? mixBody() : matchesBody();
  wire(panelBody);
  if (kind === 'mix') {
    panelBody.querySelectorAll<HTMLElement>('[data-mix]').forEach(b => b.addEventListener('click', () => {
      const [gi, i] = b.dataset.mix!.split(':').map(Number), it = MENU[gi].items[i];
      const [drink, mix, garnish] = LOOKS[it.name] ?? ['#ffb21f', '#ff7a1f', '#b6e04a'];
      back();
      $('strip-line').textContent = `Pim is making a ${it.name}`;
      pim.order({ drink, mix, garnish }, () => { if (placeId() === 'bar') $('strip-line').textContent = `${it.name}, ฿${it.p}. Come Kira, I make the real one ka.`; });
    }));
  }
  panel.hidden = false; shade.hidden = false;
  pageOpen = true;
  panelBody.scrollTop = 0;
  if (history.state?.kira !== 'page') history.pushState({ kira: 'page' }, '');
  $('panel-close').focus({ preventScroll: true });
}
function closePage() {
  if (!pageOpen) return;
  panel.hidden = true; shade.hidden = true;
  pageOpen = false;
  ($('strip-act').firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
}

// Tilbake-knappen på telefonen lukker det øverste laget (helside → stopp → bordet → gata) i stedet for å forlate siden
const LEVEL: Record<string, number> = { in: 1, stop: 2, spin: 2, result: 2, page: 3 };
function level() {
  if (pageOpen) return 3;
  if (!spinPick.hidden || !card.hidden || (mode === 'station' && !leaving)) return 2;
  return wantIn ? 1 : 0;
}
function closeTop() {
  if (!spinPick.hidden) closeSpin();
  else if (!card.hidden) closeCard();
  else if (pageOpen) closePage();
  else if (mode === 'station' && !leaving) closePanel(); else goOutside();
}
function back() {
  if (history.state?.kira) history.back(); else closeTop();
}
addEventListener('popstate', e => {
  const want = LEVEL[e.state?.kira] ?? 0, cur = level();
  if (want > cur) history.back(); // «fram» støttes ikke: gå tilbake dit vi faktisk er
  else if (want < cur) closeTop();
});
history.replaceState(null, '');

$('strip-close').addEventListener('click', back);
$('panel-close').addEventListener('click', back);
shade.addEventListener('click', back);
const hop = (d: number) => openPlace(((here - 1 + d + PLACES.length) % PLACES.length) + 1);
$('strip-prev').addEventListener('click', () => hop(-1));
$('strip-next').addEventListener('click', () => hop(1));
// sveip på stripa går til neste/forrige sted
let swipeX: number | null = null;
strip.addEventListener('pointerdown', e => { swipeX = e.clientX; });
strip.addEventListener('pointerup', e => {
  if (swipeX === null) return;
  const dx = e.clientX - swipeX;
  swipeX = null;
  if (Math.abs(dx) > 60) hop(dx < 0 ? 1 : -1);
});
strip.addEventListener('pointercancel', () => { swipeX = null; });
addEventListener('keydown', e => {
  // Hold tastaturfokus i det åpne laget, også når det er rullbart.
  const dialog = !card.hidden ? card : !spinPick.hidden ? spinPick : pageOpen ? panel : null;
  if (dialog && e.key === 'Tab') {
    const items = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]')];
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  if (e.key !== 'Escape') return;
  if (!spinPick.hidden) { closeSpin(); return; }
  if (!card.hidden) { closeCard(); return; }
  if (!menu.hidden) { closeMenu(); menuBtn.focus(); } else if (mode === 'station') back();
});

// Begynner du å sikte uten at et parti er i gang, starter partiet av seg selv: første støt er åpningsstøtet.
table.onAim = () => { howT = -1e9; howDrag = true; if (!game.active && !game.over) startGame(table.broken); };
table.onShot = () => { if (howDrag && !howSeen) { howSeen = true; try { localStorage.setItem('kira-shot', '1'); } catch { /* ok */ } } if (game.active) game.shot(); pim.setHalo(false); refreshTableUI(); };
table.onPot = i => game.pot(i);
const powerEl = $('power');
// ---------- Første gang ved bordet: en hånd (eller musepeker) viser hvordan du drar køen ----------
const howEl = $('how'), howP = howEl.querySelector('p')!, howV = new THREE.Vector3();
let howSeen = false, howT = 0, howDrag = false, howTouch: boolean | null = null;
try { howSeen = !!localStorage.getItem('kira-shot'); } catch { /* ok */ }
function howKind(touch: boolean) {
  if (touch === howTouch) return;
  howTouch = touch;
  howEl.classList.toggle('mouse', !touch);
  howP.innerHTML = touch ? 'Touch the table, pull back and let go<small>Pull further for a harder shot</small>' : 'Click the table, pull the mouse back and let go<small>Pull further for a harder shot</small>';
}
howKind(matchMedia('(pointer: coarse)').matches);
addEventListener('pointerdown', e => howKind(e.pointerType !== 'mouse'), { capture: true, passive: true });
function updateHow(dt: number) {
  const c = table.pool.balls[0];
  const want = !howSeen && mode === 'table' && !fly && !asleep && table.atRest && !table.locked && menu.hidden && card.hidden && !c.out;
  howT = want ? howT + dt : Math.min(howT, 0);
  const on = howT > 1.8;
  howEl.classList.toggle('on', on);
  if (!on) return;
  table.group.localToWorld(howV.set(c.x, FELT_Y, c.z)).project(camera);
  const x = (howV.x + 1) / 2 * innerWidth, y = (1 - howV.y) / 2 * innerHeight;
  howEl.style.transform = `translate(${x.toFixed(1)}px, ${(y + 14).toFixed(1)}px)`;
  const half = Math.min(howP.offsetWidth / 2, innerWidth / 2 - 8);
  howEl.style.setProperty('--dx', `${(Math.min(innerWidth - 8 - half, Math.max(8 + half, x)) - x).toFixed(1)}px`);
}
// ---------- Skru: hvor køen treffer den hvite ----------
function showSpin() {
  for (const el of [spinBtn, spBall]) { el.style.setProperty('--sx', table.spin.x.toFixed(3)); el.style.setProperty('--sy', table.spin.y.toFixed(3)); }
  spBall.setAttribute('aria-valuenow', String(Math.round(table.spin.x * 100)));
  spBall.setAttribute('aria-valuetext', table.spin.lengthSq() ? `${table.spin.y > 0.1 ? 'high' : table.spin.y < -0.1 ? 'low' : 'middle'}${table.spin.x > 0.1 ? ', right' : table.spin.x < -0.1 ? ', left' : ''}` : 'middle');
}
table.onSpin = showSpin;
let spinDown = false;
const setSpin = (e: PointerEvent) => {
  const b = spBall.getBoundingClientRect(), k = b.width * 0.3;
  table.spin.set((e.clientX - b.left - b.width / 2) / k, -(e.clientY - b.top - b.height / 2) / k);
  if (table.spin.length() > 1) table.spin.normalize();
  if (table.spin.length() < 0.12) table.spin.set(0, 0); // nær midten = midt på
  showSpin();
};
function closeSpin() {
  spinPick.hidden = true;
  if (history.state?.kira === 'spin') history.back();
  spinBtn.focus({ preventScroll: true });
}
spinBtn.addEventListener('click', () => {
  spinPick.hidden = false;
  history.pushState({ kira: 'spin' }, '');
  showSpin();
  spBall.focus({ preventScroll: true });
});
$('spin-close').addEventListener('click', closeSpin);
spBall.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); closeSpin(); return; }
  const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
  const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown');
  if (!x && !y) return;
  e.preventDefault();
  table.spin.set(table.spin.x + x * .2, table.spin.y + y * .2);
  if (table.spin.length() > 1) table.spin.normalize();
  showSpin();
});
spBall.addEventListener('pointercancel', () => { spinDown = false; });
spBall.addEventListener('pointerdown', e => { spinDown = true; spBall.setPointerCapture(e.pointerId); setSpin(e); });
spBall.addEventListener('pointermove', e => { if (spinDown) setSpin(e); });
spBall.addEventListener('pointerup', () => { spinDown = false; setTimeout(closeSpin, 220); });
spinPick.addEventListener('click', e => { if (e.target === spinPick) closeSpin(); });
spinPick.querySelector('.sp-mid')!.addEventListener('click', () => { table.spin.set(0, 0); showSpin(); closeSpin(); });
table.onPower = k => { powerEl.hidden = k < 0; if (k >= 0) powerEl.style.setProperty('--k', `${Math.round(k * 100)}%`); };
table.onRest = () => {
  if (game.active) game.rest();
  refreshTableUI();
};

// TV-ene i baren viser dagens ekte kamper (hvis kamplisten lar seg hente)
loadMatches().then(list => {
  room.setTicker(tickerLines(list));
  const live = list.find(x => x.live);
  if (live) extraLine = `Match is on na! ${live.home} ${live.hs}-${live.as} ${live.away}.`;
}).catch(() => {});
// Ekte vær i Bophut: temperatur på forsiden, og regn hvis det regner der nå
const rainGeo = new THREE.BufferGeometry();
{
  const N = 500, p = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 34, y = Math.random() * 13, z = 1 + Math.random() * 20;
    p.set([x, y, z, x + 0.05, y - 0.55, z], i * 6);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
}
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#bcd6ff', transparent: true, opacity: 0.45 }));
const rain2 = rain.clone();
rain.visible = rain2.visible = false;
scene.add(rain, rain2);
loadWeather().then(w => {
  if (!w) return;
  document.querySelector('#street-ui .eyebrow')!.textContent = `Bophut, Koh Samui, ${w.temp}° and ${w.icon}`;
  if (w.rain) {
    rain.visible = rain2.visible = true;
    setRain(true);
    if (!extraLine) extraLine = 'Raining in Bophut now na. Dry in here ka';
  }
});
// Pim-modellen lot seg ikke hente (dårlig nett): si fra, og tilby den vanlige siden
addEventListener('kira-pim-feil', () => {
  if (document.getElementById('pim-late')) return;
  const box = document.createElement('p');
  box.id = 'pim-late';
  box.innerHTML = 'Pim is not loading on this connection. <button type="button">Try again</button> <a href="/all/">Website</a>';
  box.querySelector('button')!.addEventListener('click', () => location.reload());
  $('ui').append(box);
});
addEventListener('kira-pim-ok', () => document.getElementById('pim-late')?.remove());
const enterBtn = $<HTMLButtonElement>('enter');
enterBtn.textContent = 'Experience Kira';
enterBtn.disabled = false;
enterBtn.addEventListener('click', goInside);
addEventListener('pointerdown', wake, { capture: true });
const watchV = new THREE.Vector3();
// hun ser dit du tar på skjermen
addEventListener('pointerdown', e => pim.attend((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1, clock), { capture: true });
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) pim.attend((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1, clock); }, { capture: true, passive: true });
const soundBtn = $('sound');
const showSound = () => { soundBtn.setAttribute('aria-checked', String(soundOn())); };
soundBtn.addEventListener('click', () => { setSound(!soundOn()); wake(); showSound(); });
showSound();
const musicBtn = $('music');
const showMusic = () => { musicBtn.setAttribute('aria-checked', String(musicOn())); };
musicBtn.addEventListener('click', () => { setMusic(!musicOn()); showMusic(); });
showMusic();
$('back').addEventListener('click', () => { closeMenu(); back(); });
lookBtn.addEventListener('click', () => { closeMenu(); openPlace(1); });
$('rack').addEventListener('click', () => { closeMenu(); game.stop(); pim.setHalo(false); refreshTableUI(); invite(PIM_LINES.again, 8); });

// Peker/berøring på bordet
const ndc = new THREE.Vector2();
const toNdc = (e: PointerEvent) => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
const canPlay = () => mode === 'table' && !fly;
// Trykk rett på dartskiva, dragen, mikrofonen eller discokula
const secretRay = new THREE.Raycaster();
const any = (a: string[]) => a[Math.floor(Math.random() * a.length)];
let secretAt = -9, partyK = 0;
/** Pim kommenterer: i boblen ved bordet, på stripa når du står ved et sted. */
const tell = (s: string) => { if (mode === 'table') say(s, 3.5); else if (mode === 'station') $('strip-line').textContent = s; };
function doDart() {
  if (clock - secretAt < 0.5) return;
  secretAt = clock;
  const r = room.throwDart();
  setTimeout(() => { dartHit(); tell(any(r < 0.12 ? SECRET_LINES.bull : r < 0.6 ? SECRET_LINES.dartOk : SECRET_LINES.dartBad)); }, 380);
}
function doSing() {
  secretAt = clock;
  room.sing(); jingle();
  tell(any(SECRET_LINES.mic));
}
function secret(e: PointerEvent) {
  if (fly || mode === 'street' || game.active || clock - secretAt < 0.5) return false;
  secretRay.setFromCamera(toNdc(e), camera);
  const hit = secretRay.intersectObjects(room.secrets.map(s => s[1]), false)[0];
  if (!hit) return false;
  const kind = room.secrets.find(s => s[1] === hit.object)![0];
  if (kind === 'dart') doDart();
  else if (kind === 'dragon') { secretAt = clock; room.blink(); growl(); tell(any(SECRET_LINES.dragon)); }
  else doSing();
  return true;
}
canvas.addEventListener('pointerdown', e => {
  closeMenu();
  if (mode === 'station') { secret(e); return; }
  if (!canPlay() || secret(e)) return;
  if (table.pointerDown(toNdc(e), camera)) canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => { if (canPlay()) table.pointerMove(toNdc(e), camera); });
canvas.addEventListener('pointerup', () => { if (canPlay()) table.pointerUp(); howDrag = false; if (!howSeen) howT = 0; });
canvas.addEventListener('pointercancel', () => table.pointerUp());

// ---------- Klokka på Samui: åpent-skilt og dag/natt ----------
const SKY_DAY = new THREE.Color('#7cc6f0'), SKY_NIGHT = new THREE.Color('#070b24'), SKY_DUSK = new THREE.Color('#ff8a5c');
const HEMI_DAY = new THREE.Color('#ffffff'), HEMI_NIGHT = new THREE.Color('#7f8dff');
const GROUND_DAY = new THREE.Color('#b9a88c'), GROUND_NIGHT = new THREE.Color('#1a1020');
function refreshTime() {
  const h = samuiHour(), open = isOpen(h);
  street.setOpen(open);
  const chip = $('open-chip');
  chip.className = openClass();
  chip.textContent = openText();
  // n = 1 om natta, 0 midt på dagen, glir over ved soloppgang (05:30–07) og solnedgang (17:30–19)
  const n = h < 5.5 || h >= 19 ? 1 : h < 7 ? 1 - (h - 5.5) / 1.5 : h < 17.5 ? 0 : (h - 17.5) / 1.5;
  const sky = SKY_DAY.clone().lerp(SKY_NIGHT, n).lerp(SKY_DUSK, 4 * n * (1 - n) * 0.55);
  (scene.background as THREE.Color).copy(sky);
  scene.fog!.color.copy(sky);
  hemi.color.copy(HEMI_DAY).lerp(HEMI_NIGHT, n);
  hemi.groundColor.copy(GROUND_DAY).lerp(GROUND_NIGHT, n);
  hemi.intensity = mix(1.25, 0.2, n);
  sun.intensity = (1 - n) * 2.0;
  scene.environmentIntensity = mix(0.7, 0.15, n);
  renderer.toneMappingExposure = mix(0.95, 1.08, n);
  street.setNight(n);
  room.setNight(n);
  glowK = mix(0.3, 1, n);
  pim.setNight(n);
}
refreshTime();
setInterval(refreshTime, 60_000);

// ---------- Løkke ----------
let look = 0, decoErr = false;
let clock = 0, last = performance.now(), signStep = calm ? SIGN_STEPS : 0, signAt = 0.7;
if (calm) street.setSign(SIGN_STEPS);
const wp = new THREE.Vector3();
const bubbleBox = new THREE.Vector4(); // der boblen står nå: venstre, topp, høyre, bunn
function place(el: HTMLElement, p: THREE.Vector3, keepIn = false) {
  v.copy(p).project(camera);
  let x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight;
  if (keepIn) {
    const hw = el.offsetWidth / 2 + 8;
    x = Math.max(hw, Math.min(innerWidth - hw, x));
    const above = scoreEl.hidden ? menuBtn : scoreEl;
    y = Math.max(el.offsetHeight + above.getBoundingClientRect().bottom + 8, y);
  }
  el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
  if (el === bubble) { const hw = el.offsetWidth / 2 + 6; bubbleBox.set(x - hw, y - el.offsetHeight - 6, x + hw, y + 14); }
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  if (document.hidden) return;
  // Gløden koster litt. Kommer bildene saktere enn ca. 38 i sekundet i tre sekunder, slås den av for godt.
  // Går det sakte i tre sekunder, prøves det to sekunder uten glød. Blir det klart raskere, blir den av for godt.
  // Blir det ikke raskere (mobilen holder selv igjen, f.eks. i strømsparing), slås den på igjen og får være i fred.
  if (glowAsk === null && glowTry < 3 && clock > 4 && raw < 0.25) {
    if (glowTry === 0) {
      slowFor = raw > 0.026 ? slowFor + raw : Math.max(0, slowFor - raw * 2);
      if (slowFor > 3) { glowTry = 1; glowSum = glowN = 0; }
    } else {
      glowSum += raw; glowN++;
      if (glowTry === 1 && glowSum > 1) { glowBase = glowSum / glowN; glowOn = false; glowTry = 2; glowSum = glowN = 0; }
      else if (glowTry === 2 && glowSum > 2) { glowOn = glowSum / glowN > glowBase * 0.8; glowTry = 3; }
    }
  }
  if (liteAsk !== '0' && !liteDone && (glowTry === 3 || glowTry === 0 && !glowOn) && clock > 6 && raw < 0.25 && !fly && !pageOpen) tune(raw);
  clock += dt;
  // En helside dekker hele bildet på mobil. Da tegnes ikke 3D-verdenen, så rullingen går lett og batteriet spares.
  if (pageOpen && innerWidth <= 680) return;

  // Pynten (skilt, TV, lys, Pim). Svikter noe her på en telefon, skal kameraet og knappene likevel virke.
  try {

    if (signStep < SIGN_STEPS && clock > signAt) {
      signStep++;
      signAt = clock + 0.07 + Math.random() * 0.12;
      street.setSign(signStep);
    }
    if (rain.visible) { rain.position.y = -((clock * 11) % 13); rain2.position.y = rain.position.y + 13; }
    street.update(clock, calm);
    room.update(calm ? 0 : clock);

    // Pim går fra døråpningen til plassen sin ved bordet når du kommer inn
    inK += ((wantIn ? 1 : 0) - inK) * (calm ? 1 : 1 - Math.exp(-2.2 * dt));
    const k2 = easeInOut(Math.min(1, Math.max(0, inK)));
    // På cocktail-stoppet står hun bak baren og shaker: hun «popper» bort og dukker opp der.
    const wantBar = placeId() === 'bar';
    pimPop += ((wantBar === atBar ? 1 : -1) * dt) / 0.22;
    if (pimPop <= 0) { atBar = wantBar; pim.setShaking(atBar); pimPop = 0; }
    pimPop = Math.min(1, pimPop);
    pim.group.scale.setScalar(Math.max(0.001, easeOutBack(pimPop)));
    if (atBar) { pim.group.position.copy(PIM_BAR); pim.group.rotation.y = 0; }
    else { pim.group.position.lerpVectors(pimA, pimB, k2); pim.group.rotation.y = pimRotB * k2; }
    look += ((mode === 'table' ? (portrait ? 0.3 : 0.1) : 0) - look) * (1 - Math.exp(-4 * dt));
    pim.lookUp(look);
    const bt = calm ? 0 : beat();
    partyK += ((musicPlaying() && !calm ? 1 : 0) - partyK) * (1 - Math.exp(-2 * dt));
    room.setParty(partyK, bt);
    // Pim danser hele tiden du er inne: ikke mens hun går inn, står bak baren eller spiller mot deg.
    pim.setDance(mode !== 'street' && inK > 0.95 && !atBar && !game.active, bt);
    if (mode === 'table' && table.pool.moving) { // hun følger den hvite kula med blikket
      const c = table.pool.balls[0];
      pim.watch(table.group.localToWorld(watchV.set(c.x, FELT_Y, c.z)), clock, 0.7);
    }
    pim.update(clock, dt);
    updateHow(dt);
    const clutter = !(portrait && inK > 0.5);
    pendants.forEach((p, i) => { p.visible = clutter; p.rotation.z = calm ? 0 : Math.sin(clock * 1.2 + i * 2) * 0.04; });
    room.overTable.forEach(o => (o.visible = clutter));

  } catch (err) { if (!decoErr) { decoErr = true; console.error(err); (window as any).__kiraFeil?.(err); } }

  if (fly) {
    fly.t += dt / fly.dur;
    const k = easeInOut(Math.min(1, fly.t));
    camera.position.copy(fly.pos.getPoint(k));
    camera.lookAt(curTarget.copy(fly.tgt.getPoint(k)));
    camera.fov = mix(fly.from.fov, fly.to.fov, k);
    setView(mix(fly.from.sx, fly.to.sx, k), mix(fly.from.sy, fly.to.sy, k));
    if (fly.t >= 1) {
      const f = fly;
      fly = null;
      try { setCam(f.to); } finally { f.done(); } // knappene skal fram selv om oppsettet svikter
      if (pending) { const p = pending; pending = null; p(); }
    }
  }

  table.update(dt, camera);
  if (mode === 'table' && !fly) game.update(dt);

  if (!bubble.classList.contains('off')) {
    if (mode !== 'table') bubble.classList.add('off');
    else if (clock > bubbleUntil) {
      if (sayNext) { const n = sayNext; if (n.go) invite(n.s, n.secs); else say(n.s, n.secs); } else bubble.classList.add('off');
    }
    else place(bubble, wp.copy(pim.headTop).add(pim.group.position), true);
  }
  placeSpots();
  draw();
}

addEventListener('resize', layout);
fillStrip(1); // så stripa har riktig høyde når kameraet regnes ut
layout();
requestAnimationFrame(frame);

if (import.meta.env.DEV) (window as any).__kira = { soundDemo, soundBank, beat, musicPlaying, pim, clock: () => clock, room, table, glow: (on?: boolean) => { if (on !== undefined) glowOn = on; return glowOn; }, goInside, goOutside, openPlace, closePanel, openPage, back, startGame, game, camera, rigs, state: () => ({ mode, place: placeId(), pageOpen, flying: !!fly }) };
