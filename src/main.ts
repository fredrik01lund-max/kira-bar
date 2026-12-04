import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildStreet, SIGN_STEPS } from './street';
import { buildRoom, BAR_CX, COUNTER_Z, FOOD_TABLE, BDAY_TABLE, TALK_TABLE, KARAOKE, TV_WALL } from './room';
import { buildPim } from './pim';
import { Table, L, W, FELT_Y, TS, LEG_DROP } from './table';
import { SECTIONS, PIM_LINES } from './content';
import { sectionBody, ballChip, wire, openText, openClass } from './panels';
import { easeInOut, samuiHour, isOpen } from './util';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TZ = -6.2; // bordets plass på terrassen
const FY = (FELT_Y + LEG_DROP) * TS; // filtens høyde over gulvet
const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------- Renderer ----------
const canvas = $<HTMLCanvasElement>('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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
const pimA = P(0, 0, 0), pimB = P(0, 0, 0);
let pimRotB = 0, inK = 0, wantIn = false;

// ---------- Kameraoppsett ----------
/** sx/sy flytter bildet til venstre/opp (brøkdel av skjermen), så knapper og panel får plass. */
type Rig = { pos: THREE.Vector3; target: THREE.Vector3; sx: number; sy: number; fov: number };
const rig = (): Rig => ({ pos: P(0, 0, 0), target: P(0, 0, 0), sx: 0, sy: 0, fov: 42 });
const rigs = { street: rig(), table: rig(), st: SECTIONS.map(rig) };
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

  // Gata: skiltet flyttes over døra på stående skjerm
  if (portrait) { street.sign.position.set(0.2, 6.15, 0.3); street.sign.scale.setScalar(0.8); }
  else { street.sign.position.set(5.6, 6.2, 0.3); street.sign.scale.setScalar(1); }
  if (portrait) fit(50, P(0.2, 3.9, 0), P(0, -0.07, 1), [P(-3.4, 0, 3.5), P(3.8, 0, 3.5), P(-3.2, 7.4, 0), P(3.6, 7.4, 0)], { x: 0.97, y0: -0.3, y1: 0.86 }, 0.17, rigs.street);
  else fit(42, P(0, 3.8, 0), P(0, -0.09, 1), [P(-10.4, 0, 3.5), P(10.4, 0, 3.5), P(1.5, 7.7, 0), P(9.8, 7.7, 0), P(-10.4, 4.4, 0)], { x: 0.95, y0: -0.3, y1: 0.9 }, 0.16, rigs.street);

  // Bordet: snus på stående skjerm så det går innover i rommet (du står ved enden)
  table.group.rotation.y = portrait ? Math.PI / 2 : 0;
  const hx = ((portrait ? W : L) / 2 + 0.5) * TS, hz = ((portrait ? L : W) / 2 + 0.5) * TS;
  pimA.set(0, 0, TZ - hz - 0.6);
  if (portrait) pimB.set(0.6, 0, TZ - hz - 0.7); else pimB.set(1.0, 0, TZ - hz - 0.6);
  pimRotB = portrait ? -0.2 : -0.12;
  pendants.forEach(p => p.position.set(portrait ? 0 : p.userData.side * 0.85, 4.4, TZ + (portrait ? p.userData.side * 0.85 : 0)));
  const pts = [P(-hx, FY, TZ - hz), P(hx, FY, TZ - hz), P(-hx, FY, TZ + hz), P(hx, FY, TZ + hz)];
  // Kameraet står lavt og ser over bordet inn mot bakveggen og baren
  if (portrait) fit(58, P(0, 1.7, TZ - 0.55), P(0, 0.485, 0.875), pts, { x: 0.96, y0: -0.64, y1: 0.95 }, 0.02, rigs.table);
  else fit(52, P(-0.35, 1.26, TZ - 1.9), P(0.27, 0.39, 0.92), pts, { x: 0.6, y0: -0.66, y1: 0.95 }, 0.03, rigs.table);
  rigs.table.pos.z = Math.min(rigs.table.pos.z, -1.05); // aldri inne i fasaden

  // Stasjoner: panelet dekker høyre side (bred skjerm) eller nedre del (smal skjerm)
  const wide = w > 820 && w > h;
  const pw = Math.min(440, w - 28) + 14;
  const sx = wide ? pw / 2 / w : 0, sy = wide ? 0 : 0.31;
  // bildevinkelen velges så det frie feltet ved siden av/over panelet viser omtrent samme utsnitt på alle skjermer
  const fw = wide ? w - pw : w, fh = wide ? h : h * 0.38;
  const fov = Math.min(80, 2 * Math.atan(Math.max(0.5 * h / fw, 0.27 * h / fh)) * 180 / Math.PI);
  const st = (n: number, pos: THREE.Vector3, target: THREE.Vector3) => {
    const r = rigs.st[n - 1];
    r.pos.copy(pos); r.target.copy(target); r.sx = sx; r.sy = sy; r.fov = fov;
  };
  st(1, P(pimB.x - 0.5, 2.45, pimB.z + 3.7), P(pimB.x, 2.0, pimB.z));
  st(2, P(BAR_CX - 0.9, 2.45, COUNTER_Z + 2.3), P(BAR_CX, 1.95, COUNTER_Z - 0.4));
  st(3, P(FOOD_TABLE[0] - 1.9, 2.6, FOOD_TABLE[1] + 2.0), P(FOOD_TABLE[0], 1.3, FOOD_TABLE[1]));
  st(4, P(-4.4, 2.5, TV_WALL[1]), P(TV_WALL[0], 2.9, TV_WALL[1]));
  st(5, P(TALK_TABLE[0] + 2.3, 2.5, TALK_TABLE[1] + 1.75), P(TALK_TABLE[0], 1.4, TALK_TABLE[1]));
  st(6, P(BDAY_TABLE[0] + 2.3, 2.6, BDAY_TABLE[1] + 1.9), P(BDAY_TABLE[0] - 0.3, 1.95, BDAY_TABLE[1] - 0.3));
  st(7, P(KARAOKE[0] + 3.4, 2.4, KARAOKE[1] + 2.6), P(KARAOKE[0] + 0.2, 1.8, KARAOKE[1]));
  const out = rigs.st[7];
  out.pos.copy(rigs.street.pos); out.target.copy(rigs.street.target); out.fov = rigs.street.fov;
  out.sx = sx; out.sy = wide ? rigs.street.sy : 0.33;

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
let section = 0;         // åpen seksjon (1–8), 0 = ingen
let outside = true;      // står kameraet ute på gata?
let fly: { t: number; dur: number; from: Rig; to: Rig; pos: THREE.Curve<THREE.Vector3>; tgt: THREE.Curve<THREE.Vector3>; done: () => void } | null = null;

const streetUI = $('street-ui'), tableUI = $('table-ui'), labels = $('labels'), bubble = $('pim-bubble');
const hint = $('hint'), breakBtn = $<HTMLButtonElement>('break'), panel = $('panel'), panelBody = $('panel-body');
const menuBtn = $<HTMLButtonElement>('menu-btn'), menu = $('menu');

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
  if (mode !== 'street' || fly) return;
  streetUI.classList.add('out');
  wantIn = true;
  flyTo(rigs.table, 3.4, false, () => {
    document.body.classList.add('inside');
    menuBtn.hidden = false;
    showTable(table.broken ? PIM_LINES.back : PIM_LINES.hello);
    pim.wave(clock, 2.6);
  });
}
function goOutside() {
  if (mode !== 'table' || fly) return;
  hideTable();
  closeMenu();
  menuBtn.hidden = true;
  document.body.classList.remove('inside');
  wantIn = false;
  flyTo(rigs.street, 2.4, true, () => { mode = 'street'; streetUI.classList.remove('out'); });
}
function showTable(line: string) {
  mode = 'table';
  tableUI.hidden = false; bubble.hidden = false;
  say(line);
  refreshTableUI();
}
function hideTable() {
  tableUI.hidden = true; bubble.hidden = true; labels.classList.remove('on');
}

const say = (s: string) => ($('pim-text').textContent = s);
function refreshTableUI() {
  hint.textContent = table.broken
    ? 'Tap a ball to see where it leads. Or pull the white ball back for another shot.'
    : 'Pull the white ball back and let go — or just hit Break!';
  breakBtn.textContent = table.broken ? 'Shoot!' : 'Break!';
  breakBtn.disabled = !table.atRest;
  labels.classList.toggle('on', table.broken && table.atRest && mode === 'table' && !fly);
}

// ---------- Seksjoner: navnelapper, meny og panel ----------
const labelEls = SECTIONS.map(s => {
  const b = document.createElement('button');
  b.innerHTML = `${ballChip(s.n)}<span>${s.title.replace('&', '&amp;')}</span>`;
  b.addEventListener('click', () => openSection(s.n));
  labels.appendChild(b);
  return b;
});
SECTIONS.forEach(s => {
  const b = document.createElement('button');
  b.innerHTML = `${ballChip(s.n)}<span>${s.title.replace('&', '&amp;')}</span>`;
  b.addEventListener('click', () => openSection(s.n));
  menu.appendChild(b);
});
menu.insertAdjacentHTML('beforeend', '<a href="?plain">Everything on one page</a>');
function closeMenu() { menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
menuBtn.addEventListener('click', () => {
  menu.hidden = !menu.hidden;
  menuBtn.setAttribute('aria-expanded', String(!menu.hidden));
});

/** Trykk som kommer mens kameraet flyr, utføres når det er framme. */
let pending: (() => void) | null = null;
function openSection(n: number) {
  if (mode === 'street') return;
  if (fly) { if (mode === 'station') pending = () => openSection(n); return; }
  closeMenu();
  hideTable();
  const s = SECTIONS[n - 1];
  section = n;
  mode = 'station';
  $('panel-ball').innerHTML = ballChip(n);
  $('panel-title').textContent = s.title;
  $('panel-line').textContent = s.line;
  panelBody.innerHTML = sectionBody(n);
  wire(panelBody);
  const prev = SECTIONS[(n + 6) % 8], next = SECTIONS[n % 8];
  $('panel-prev').textContent = `← ${prev.title}`;
  $('panel-next').textContent = `${next.title} →`;
  panel.hidden = false;
  document.body.classList.add('panel-open');
  panelBody.scrollTop = 0;
  $('panel-close').focus({ preventScroll: true });
  pim.setHalo(false);
  if (n === 1) pim.wave(clock + 1.2, 2);
  flyTo(rigs.st[n - 1], n === 8 || outside ? 2.2 : 1.5, n === 8, () => {});
}
function closePanel() {
  if (mode !== 'station') return;
  if (fly) { pending = closePanel; return; }
  panel.hidden = true;
  document.body.classList.remove('panel-open');
  section = 0;
  flyTo(rigs.table, outside ? 2.2 : 1.3, false, () => showTable(table.broken ? 'Pick another one?' : PIM_LINES.hello));
}
$('panel-close').addEventListener('click', closePanel);
$('panel-prev').addEventListener('click', () => openSection(((section + 6) % 8) + 1));
$('panel-next').addEventListener('click', () => openSection((section % 8) + 1));
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!menu.hidden) closeMenu(); else closePanel();
});

table.onAim = () => say(PIM_LINES.aim);
table.onShot = () => { say(PIM_LINES.shot); pim.setHalo(false); refreshTableUI(); };
table.onRest = () => {
  say(PIM_LINES.rest[Math.floor(Math.random() * PIM_LINES.rest.length)]);
  pim.setHalo(true);
  pim.wave(clock, 1.4);
  refreshTableUI();
};
table.onSelect = n => openSection(n);

$('enter').addEventListener('click', goInside);
$('back').addEventListener('click', goOutside);
breakBtn.addEventListener('click', () => table.breakShot());
$('rack').addEventListener('click', () => { table.rack(); pim.setHalo(false); say(PIM_LINES.hello); refreshTableUI(); });

// Peker/berøring på bordet
const ndc = new THREE.Vector2();
const toNdc = (e: PointerEvent) => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
const canPlay = () => mode === 'table' && !fly;
canvas.addEventListener('pointerdown', e => {
  closeMenu();
  if (canPlay() && table.pointerDown(toNdc(e), camera)) canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => { if (canPlay()) table.pointerMove(toNdc(e), camera); });
canvas.addEventListener('pointerup', () => { if (canPlay()) table.pointerUp(); });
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
  hemi.intensity = mix(1.25, 0.55, n);
  sun.intensity = (1 - n) * 2.0;
  scene.environmentIntensity = mix(0.7, 0.3, n);
  renderer.toneMappingExposure = mix(0.95, 1.15, n);
  street.setNight(n);
}
refreshTime();
setInterval(refreshTime, 60_000);

// ---------- Løkke ----------
let look = 0;
let clock = 0, last = performance.now(), signStep = calm ? SIGN_STEPS : 0, signAt = 0.7;
if (calm) street.setSign(SIGN_STEPS);
const wp = new THREE.Vector3();
function place(el: HTMLElement, p: THREE.Vector3, keepIn = false) {
  v.copy(p).project(camera);
  let x = ((v.x + 1) / 2) * innerWidth, y = ((1 - v.y) / 2) * innerHeight;
  if (keepIn) {
    const hw = el.offsetWidth / 2 + 8;
    x = Math.max(hw, Math.min(innerWidth - hw, x));
    y = Math.max(el.offsetHeight + 56, y);
  }
  el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
}

/** Navnelappene over kulene: nærmeste kule først, og lapper som ville dekket hverandre flyttes oppover. */
const placed: { x: number; y: number; w: number; h: number }[] = [];
function placeLabels() {
  const items = labelEls.map((el, i) => {
    table.ballWorld(i + 1, wp);
    wp.y += 0.19;
    v.copy(wp).project(camera);
    return { el, x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, w: el.offsetWidth, h: el.offsetHeight };
  }).sort((p, q) => q.y - p.y);
  placed.length = 0;
  for (const it of items) {
    const hw = it.w / 2 + 6;
    it.x = Math.max(hw, Math.min(innerWidth - hw, it.x));
    for (let n = 0; n < 40; n++) {
      const hit = placed.some(b => Math.abs(b.x - it.x) < (b.w + it.w) / 2 + 6 && Math.abs(b.y - it.y) < (b.h + it.h) / 2 + 5);
      if (!hit) break;
      it.y -= 6;
    }
    placed.push(it);
    it.el.style.transform = `translate(-50%, -100%) translate(${it.x}px, ${it.y}px)`;
  }
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (document.hidden) return;
  clock += dt;

  if (signStep < SIGN_STEPS && clock > signAt) {
    signStep++;
    signAt = clock + 0.07 + Math.random() * 0.12;
    street.setSign(signStep);
  }
  street.update(clock, calm);
  room.update(calm ? 0 : clock);

  // Pim går fra døråpningen til plassen sin ved bordet når du kommer inn
  inK += ((wantIn ? 1 : 0) - inK) * (calm ? 1 : 1 - Math.exp(-2.2 * dt));
  const k2 = easeInOut(Math.min(1, Math.max(0, inK)));
  pim.group.position.lerpVectors(pimA, pimB, k2);
  pim.group.rotation.y = pimRotB * k2;
  look += ((mode === 'table' ? (portrait ? 0.3 : 0.1) : 0) - look) * (1 - Math.exp(-4 * dt));
  pim.lookUp(look);
  pim.update(clock, dt);
  const clutter = !(portrait && inK > 0.5);
  pendants.forEach((p, i) => { p.visible = clutter; p.rotation.z = calm ? 0 : Math.sin(clock * 1.2 + i * 2) * 0.04; });
  room.overTable.forEach(o => (o.visible = clutter));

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
      setCam(f.to);
      f.done();
      if (pending) { const p = pending; pending = null; p(); }
    }
  }

  table.update(dt, camera);

  if (mode === 'table' && !fly) {
    if (labels.classList.contains('on')) placeLabels();
    place(bubble, wp.copy(pim.headTop).add(pim.group.position), true);
  }
  renderer.render(scene, camera);
}

addEventListener('resize', layout);
layout();
requestAnimationFrame(frame);

if (import.meta.env.DEV) (window as any).__kira = { table, goInside, goOutside, openSection, closePanel, camera, rigs, state: () => ({ mode, section, flying: !!fly }) };
