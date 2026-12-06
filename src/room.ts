import * as THREE from 'three';
import { glows } from './glow';
import { makeCanvas, tex, mat } from './util';
import { drawMural } from './mural';
import { FLAGS, FLAG_COLS, FLAG_ROWS } from './flags';

// Mål: ca. 1,55 enheter per meter (inngangsdøra er 3,3 høy).
// Terrassen ligger rett innenfor fasaden, selve baren bak glassveggen innerst.
export const BACK_Z = -12;      // glassvegg / bakvegg på terrassen
export const BAR_END = -22.5;   // bakveggen i baren
export const COUNTER_Z = -18.2; // forkanten av bardisken
export const BAR_X0 = -1, BAR_X1 = 10;
export const BAR_CX = 4.8;      // midten av bardisken
// Steder kameraet besøker når du velger en kule
export const FOOD_TABLE = [7.2, -6.6], BDAY_TABLE = [-6.9, -3.1], TALK_TABLE = [1.7, -14.3], KARAOKE = [-8.9, -10.4], TV_WALL = [-9.9, -6.0];

/** Samler mange like former i ett tegnekall (bokser, sylindre, kuler), hver med egen farge. */
class Batch {
  private list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  add(sx: number, sy: number, sz: number, x: number, y: number, z: number, color: string, parent?: THREE.Matrix4, rx = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz));
    if (parent) m.premultiply(parent);
    this.list.push({ m, c: new THREE.Color(color) });
  }
  build(geo: THREE.BufferGeometry, material: THREE.Material) {
    const im = new THREE.InstancedMesh(geo, material, this.list.length);
    this.list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
    return im;
  }
}
const at = (x: number, z: number, ry = 0, s = 1.33) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));

function tiles(cols: string[], rx: number, ry: number) {
  const [c, g] = makeCanvas(256, 256);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = cols[(x * 3 + y * 5) % cols.length]; g.fillRect(x * 64, y * 64, 64, 64); }
  g.strokeStyle = 'rgba(30,15,8,.5)'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.strokeRect(i * 64, 0, 0, 256); g.strokeRect(0, i * 64, 256, 0); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
}
function planks() {
  const [c, g] = makeCanvas(256, 256);
  const cols = ['#8a6844', '#7d5d3b', '#94714b', '#86633f'];
  for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % 4]; g.fillRect(0, i * 32, 256, 32); g.fillStyle = 'rgba(40,22,10,.45)'; g.fillRect(0, i * 32, 256, 2); g.fillRect((i * 97) % 256, i * 32, 2, 32); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
  return t;
}
function stone() {
  const [c, g] = makeCanvas(256, 64);
  g.fillStyle = '#5f646f'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 260; i++) {
    const v = 70 + Math.random() * 90;
    g.fillStyle = `rgba(${v},${v + 4},${v + 12},.6)`;
    g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 64, 4 + Math.random() * 10, 3 + Math.random() * 6, Math.random() * 3, 0, 7); g.fill();
  }
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1);
  return t;
}
function dartboard() {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#111'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 2 - Math.PI / 20, a1 = a0 + Math.PI / 10;
    const wedge = (r0: number, r1: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(128, 128, r1, a0, a1); g.arc(128, 128, r0, a1, a0, true); g.closePath(); g.fill(); };
    wedge(16, 100, i % 2 ? '#f2e6c9' : '#1a1a1a');
    wedge(56, 64, i % 2 ? '#2f9e58' : '#d5332b');
    wedge(100, 108, i % 2 ? '#2f9e58' : '#d5332b');
  }
  g.fillStyle = '#2f9e58'; g.beginPath(); g.arc(128, 128, 16, 0, 7); g.fill();
  g.fillStyle = '#d5332b'; g.beginPath(); g.arc(128, 128, 7, 0, 7); g.fill();
  return tex(c);
}
function marquee() {
  const [c, g] = makeCanvas(768, 128);
  g.font = 'bold 96px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#ffb300'; g.shadowBlur = 22; g.fillStyle = '#ffd84a';
  g.fillText('KIRA BAR', 384, 68);
  return tex(c);
}
function fridgeFront() {
  const [c, g] = makeCanvas(128, 256);
  g.fillStyle = '#e9f4ff'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#1a66c9'; g.fillRect(0, 0, 128, 34);
  g.fillStyle = '#fff'; g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.fillText('COLD DRINKS', 64, 23);
  const cols = ['#2f9e58', '#e23b2e', '#f6c81a', '#ff6a2b', '#1f6fd1', '#ffffff'];
  for (let r = 0; r < 5; r++) {
    g.fillStyle = '#b9c9da'; g.fillRect(6, 78 + r * 40, 116, 3);
    for (let i = 0; i < 9; i++) { g.fillStyle = cols[(i + r * 2) % cols.length]; g.fillRect(9 + i * 12.5, 50 + r * 40, 9, 28); }
  }
  g.strokeStyle = '#8fa2b8'; g.lineWidth = 3; g.strokeRect(64, 36, 0, 220);
  return tex(c);
}
/** Lyset bak flaskene: en lysstripe under hver hylle som faller nedover, mørkere ut mot sidene. */
function shelfLight() {
  const [c, g] = makeCanvas(256, 192);
  for (let r = 0; r < 3; r++) {
    const gr = g.createLinearGradient(0, r * 64, 0, r * 64 + 64);
    gr.addColorStop(0, '#d2ffe6'); gr.addColorStop(0.1, '#5cf2a8'); gr.addColorStop(0.5, '#1fd683'); gr.addColorStop(1, '#0c8f52');
    g.fillStyle = gr; g.fillRect(0, r * 64, 256, 64);
  }
  const side = g.createLinearGradient(0, 0, 256, 0);
  side.addColorStop(0, 'rgba(0,40,24,.55)'); side.addColorStop(0.2, 'rgba(0,40,24,0)'); side.addColorStop(0.8, 'rgba(0,40,24,0)'); side.addColorStop(1, 'rgba(0,40,24,.55)');
  g.fillStyle = side; g.fillRect(0, 0, 256, 192);
  return tex(c);
}
/** Gjenskinn i den blanke diskplata: grønne og fargede striper fra hylla, sterkest innerst. */
function counterShine() {
  const [c, g] = makeCanvas(256, 64);
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 64);
  const cols = ['#21e58a', '#21e58a', '#7dffc0', '#21e58a', '#ffd84a', '#21e58a', '#58b8ff', '#21e58a', '#ff8ab0', '#21e58a'];
  for (let i = 0; i < 64; i++) {
    const x = i * 4 + ((i * 7) % 3), a = 0.25 + ((i * 37) % 10) / 14;
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, cols[(i * 3) % cols.length]); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x, 0, 3 + (i % 3), 64);
  }
  g.globalAlpha = 1;
  const edge = g.createLinearGradient(0, 0, 256, 0);
  edge.addColorStop(0, '#000'); edge.addColorStop(0.12, 'rgba(0,0,0,0)'); edge.addColorStop(0.88, 'rgba(0,0,0,0)'); edge.addColorStop(1, '#000');
  g.fillStyle = edge; g.fillRect(0, 0, 256, 64);
  return tex(c);
}
/** Lys som faller nedover steinfronten fra lista under diskkanten, og litt opp fra gulvlista. */
function washLight() {
  const [c, g] = makeCanvas(8, 128);
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#c99a5c'); gr.addColorStop(0.22, '#5a4024'); gr.addColorStop(0.6, '#000'); gr.addColorStop(0.86, '#000'); gr.addColorStop(1, '#5a4220');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  return tex(c);
}
function glowSpot(color: string) {
  const [c, g] = makeCanvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c);
}

export function buildRoom(tableX: number, tableZ: number) {
  const g = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
  const boxM = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z);
  const basic = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const boxes = new Batch(), cyls = new Batch(), balls = new Batch(), glowBalls = new Batch();
  const barW = BAR_X1 - BAR_X0, barD = BACK_Z - BAR_END, barMX = (BAR_X0 + BAR_X1) / 2, barMZ = (BACK_Z + BAR_END) / 2;

  // ---------- Gulv ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 40), mat('#0e1128', { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  add(ground, 0, -0.03, -20);
  const terraceFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), new THREE.MeshStandardMaterial({ map: tiles(['#5e3d28', '#523420', '#68452d', '#593a26'], 6, 3.6), roughness: 0.55 }));
  terraceFloor.rotation.x = -Math.PI / 2; terraceFloor.receiveShadow = true;
  add(terraceFloor, 0, 0.001, -6);
  const barFloor = new THREE.Mesh(new THREE.PlaneGeometry(barW, barD), new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.5, emissive: '#3a2616', emissiveIntensity: 0.3 }));
  barFloor.rotation.x = -Math.PI / 2;
  add(barFloor, barMX, 0.002, barMZ);

  // ---------- Terrassens vegger ----------
  const wall = mat('#a9a3c8', { roughness: 0.9 });
  boxM(0.3, 4.4, 12, wall, -10.15, 2.2, -6);
  boxM(0.3, 4.6, 12 + barD, wall, 10.15, 2.3, BAR_END / 2);
  // bakvegg, venstre del: dragemaleriet, dartskive og en TV
  boxM(BAR_X0 + 10, 4.4, 0.3, wall, (-10 + BAR_X0) / 2, 2.2, BACK_Z - 0.15);
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.64), new THREE.MeshStandardMaterial({ map: tex(drawMural()), roughness: 0.85 }));
  add(mural, -5.95, 2.05, BACK_Z + 0.02);
  boxM(1.1, 1.1, 0.06, mat('#c9a36a', { roughness: 0.95 }), -1.75, 2.5, BACK_Z + 0.04);
  const dart = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshStandardMaterial({ map: dartboard(), roughness: 0.8 }));
  add(dart, -1.75, 2.5, BACK_Z + 0.08);
  // Hemmeligheter: piler som kastes, og dragen som blunker
  const DART = new THREE.Vector3(-1.75, 2.5, BACK_Z + 0.1);
  const dartGeo = new THREE.CylinderGeometry(0.01, 0.075, 0.46, 4).rotateX(-Math.PI / 2).translate(0, 0, 0.1);
  const darts = ['#ff3b6b', '#2fd0ff', '#ffd23a'].map(c => {
    const d = add(new THREE.Mesh(dartGeo, mat(c, { roughness: 0.4, emissive: c, emissiveIntensity: 0.3 })));
    d.visible = false;
    return d;
  });
  let dartN = 0, dartT = -9;
  const dartFrom = new THREE.Vector3(), dartTo = new THREE.Vector3();
  const lidMat = mat('#f2a93b', { roughness: 0.8 });
  const PXU = 6.6 / 1400;
  const lids = [192, 308].map(ex => {
    const l = add(new THREE.Mesh(new THREE.CircleGeometry(1, 20), lidMat), -5.95 + (ex - 700) * PXU, 2.05 + (280 - 216) * PXU, BACK_Z + 0.03);
    l.scale.set(40 * PXU, 46 * PXU, 1);
    l.visible = false;
    return l;
  });
  let blinkT = -9, singT = -9, now = 0;

  // ---------- Glassvegg med åpen skyvedør inn til baren ----------
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc4e8', transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.3, depthWrite: false });
  const posts = [BAR_X0, 1.2, 3.6, 5.8, 8, BAR_X1];
  posts.forEach(x => boxes.add(0.14, 4.4, 0.16, x, 2.2, BACK_Z, '#15151c'));
  boxes.add(barW, 0.14, 0.16, barMX, 3.3, BACK_Z, '#15151c');
  boxes.add(barW, 0.16, 0.16, barMX, 4.36, BACK_Z, '#15151c');
  for (let i = 0; i < posts.length - 1; i++) {
    const w = posts[i + 1] - posts[i] - 0.14, mx = (posts[i] + posts[i + 1]) / 2;
    boxM(w, 0.95, 0.03, glass, mx, 3.84, BACK_Z);
    if (i === 1) boxM(w, 3.2, 0.03, glass, mx + w * 0.85, 1.63, BACK_Z - 0.1); // døra er skjøvet til side
    else boxM(w, 3.2, 0.03, glass, mx, 1.63, BACK_Z);
  }

  // ---------- Baren ----------
  const barWall = mat('#8f92a6', { roughness: 0.95, emissive: '#30323f', emissiveIntensity: 0.7 });
  boxM(0.3, 4.6, barD, barWall, BAR_X0 - 0.15, 2.3, barMZ);
  boxM(barW + 0.6, 4.6, 0.3, barWall, barMX, 2.3, BAR_END - 0.15);
  // taket vises bare nedenfra, så du kan se ned i baren ovenfra
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(barW, barD), new THREE.MeshStandardMaterial({ color: '#a7b6c9', roughness: 1, emissive: '#3c5870', emissiveIntensity: 0.6 }));
  ceil.rotation.x = Math.PI / 2;
  add(ceil, barMX, 4.59, barMZ);
  for (const z of [-13.5, -16, -18.5, -21]) boxes.add(barW, 0.14, 0.14, barMX, 4.52, z, '#2b2e45');

  // disk: steinfront, mørk marmorplate, lyslister
  const cx = BAR_CX, cw = 8;
  const counterFront = new THREE.MeshStandardMaterial({ map: stone(), roughness: 0.9, emissive: '#3a3f48', emissiveIntensity: 0.55 });
  boxM(cw, 1.62, 0.34, counterFront, cx, 0.81, COUNTER_Z - 0.17);
  const addM = (t: THREE.Texture, o: number) => new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const wash = add(new THREE.Mesh(new THREE.PlaneGeometry(cw, 1.56), addM(washLight(), 0.3)), cx, 0.8, COUNTER_Z + 0.004);
  const counterTop = new THREE.MeshStandardMaterial({ color: '#1a1420', roughness: 0.12, metalness: 0.3 });
  boxM(cw + 0.3, 0.09, 1.1, counterTop, cx, 1.68, COUNTER_Z - 0.42);
  glows(boxM(cw, 0.07, 0.07, basic('#ffd27a'), cx, 0.05, COUNTER_Z + 0.04));
  glows(boxM(cw + 0.3, 0.05, 0.05, basic('#ffe9b0'), cx, 1.6, COUNTER_Z + 0.12));
  const floorGlow = (w: number, d: number, color: string, x: number, y: number, z: number, o: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: glowSpot(color), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    return add(m, x, y, z);
  };
  const underGlow = floorGlow(cw + 2, 3.4, '#ffcf70', cx, 0.012, COUNTER_Z + 0.9, 0.8);
  // seks blå barstoler
  for (let i = 0; i < 6; i++) {
    const p = at(cx - 3.25 + i * 1.3, COUNTER_Z + 0.8, Math.PI, 1.3);
    cyls.add(0.56, 0.12, 0.56, 0, 0.98, 0, '#2c4a7c', p);
    boxes.add(0.52, 0.34, 0.07, 0, 1.25, -0.24, '#2c4a7c', p);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) cyls.add(0.04, 0.95, 0.04, lx, 0.47, lz, '#0d0d12', p);
    cyls.add(0.5, 0.025, 0.5, 0, 0.36, 0, '#0d0d12', p);
  }
  // hylla bak baren: mørk ramme, grønt lys, flasker
  const sz = BAR_END + 0.45;
  boxM(6.8, 3.6, 0.5, mat('#17171f', { roughness: 0.5 }), cx, 2.0, sz - 0.1);
  const shelfBack = new THREE.MeshBasicMaterial({ map: shelfLight(), toneMapped: false });
  boxM(4.5, 1.95, 0.06, shelfBack, cx, 2.65, sz + 0.17);
  // en tynn lyslist under hver hylle: det er den som gløder, ikke hele bakveggen
  for (const y of [2.255, 2.905, 3.555]) glows(boxM(4.5, 0.03, 0.03, basic('#c8ffe2'), cx, y, sz + 0.22));
  for (const y of [1.65, 2.3, 2.95, 3.6]) boxes.add(6.7, 0.06, 0.42, cx, y, sz + 0.2, '#101016');
  for (const s of [-1, 1]) { boxM(0.95, 1.95, 0.06, basic('#ffe2b0'), cx + s * 2.8, 2.65, sz + 0.17); boxes.add(0.08, 3.4, 0.42, cx + s * 2.28, 2.0, sz + 0.2, '#101016'); }
  // Flaskene: seks ulike fasonger (whisky, vin/likør, gin, rom, vodka, musserende) med etikett og kork.
  // Ingen merkenavn – bare form og farge.
  const SHAPES: { pts: number[][]; label: [number, number, number]; cap: [number, number] }[] = [
    { pts: [[0.07, 0], [0.075, 0.02], [0.075, 0.25], [0.05, 0.31], [0.026, 0.34], [0.026, 0.43]], label: [0.077, 0.07, 0.13], cap: [0.03, 0.05] },   // whisky
    { pts: [[0.058, 0], [0.06, 0.02], [0.06, 0.27], [0.03, 0.39], [0.022, 0.42], [0.022, 0.52]], label: [0.062, 0.08, 0.12], cap: [0.025, 0.06] },  // vin / høy likør
    { pts: [[0.085, 0], [0.09, 0.02], [0.09, 0.2], [0.07, 0.25], [0.034, 0.28], [0.034, 0.35]], label: [0.092, 0.05, 0.11], cap: [0.04, 0.045] },   // gin, bred og lav
    { pts: [[0.06, 0], [0.095, 0.05], [0.1, 0.12], [0.085, 0.2], [0.035, 0.27], [0.026, 0.3], [0.026, 0.4]], label: [0.101, 0.08, 0.07], cap: [0.03, 0.05] }, // rom, rund
    { pts: [[0.055, 0], [0.057, 0.02], [0.057, 0.36], [0.03, 0.41], [0.024, 0.43], [0.024, 0.49]], label: [0.059, 0.12, 0.16], cap: [0.028, 0.04] }, // vodka, høy og rett
    { pts: [[0.068, 0], [0.072, 0.03], [0.072, 0.22], [0.045, 0.36], [0.025, 0.44], [0.025, 0.5]], label: [0.074, 0.07, 0.1], cap: [0.03, 0.11] },   // musserende
  ];
  const GLASS = ['#8a4b12', '#17472a', '#dfe9ee', '#2a67c9', '#1b120c', '#8c1d2a', '#e0b93a', '#b9d8c2', '#5a2a0e'];
  const LABEL = ['#f3ead2', '#16161c', '#c8242c', '#e2b23c', '#ffffff', '#1f3f7a', '#2f7d4a'];
  const CAPS = ['#16161c', '#c9a23a', '#c8242c', '#d9d9de'];
  const spots: { k: number; x: number; y: number; z: number; s: number; n: number }[] = [];
  [1.68, 2.33, 2.98].forEach((y, r) => {
    for (let i = 0; i < 17; i++) spots.push({ k: (i * 5 + r * 2 + ((i * i) % 3)) % 6, x: cx - 3.1 + i * 0.3875, y, z: sz + 0.26, s: 1.05 + ((i * 7 + r * 3) % 4) * 0.04, n: i * 3 + r * 5 });
  });
  // noen flasker på disken også
  [[cx - 3.1, 0], [cx - 2.8, 3], [cx - 2.5, 4], [cx + 2.6, 2], [cx + 2.9, 5], [cx + 3.2, 1]].forEach(([x, k], i) => spots.push({ k, x, y: 1.725, z: COUNTER_Z - 0.6, s: 1.15, n: i * 4 + 1 }));
  {
    const glassM = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.15 });
    const paper = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), q0 = new THREE.Quaternion();
    const labels = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), paper, spots.length);
    const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), paper, spots.length);
    SHAPES.forEach((sh, k) => {
      const mine = spots.filter(p => p.k === k);
      const body = new THREE.InstancedMesh(new THREE.LatheGeometry(sh.pts.map(([r, y]) => new THREE.Vector2(r, y)), 14), glassM, mine.length);
      mine.forEach((p, i) => {
        body.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y, p.z), q0, new THREE.Vector3(p.s, p.s, p.s)));
        body.setColorAt(i, col.set(GLASS[(p.n + k * 2) % GLASS.length]));
      });
      g.add(body);
    });
    spots.forEach((p, i) => {
      const sh = SHAPES[p.k], [lr, ly, lh] = sh.label, [cr, ch] = sh.cap, top = sh.pts[sh.pts.length - 1][1];
      labels.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y + (ly + lh / 2) * p.s, p.z), q0, new THREE.Vector3(lr * p.s, lh * p.s, lr * p.s)));
      labels.setColorAt(i, col.set(LABEL[(p.n * 2 + p.k) % LABEL.length]));
      caps.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y + (top + ch / 2 - 0.01) * p.s, p.z), q0, new THREE.Vector3(cr * p.s, ch * p.s, cr * p.s)));
      caps.setColorAt(i, col.set(p.k === 5 ? '#c9a23a' : CAPS[(p.n + p.k) % CAPS.length]));
    });
    g.add(labels, caps);
  }
  const topGlow = floorGlow(7, 3, '#21e58a', cx, 1.74, COUNTER_Z - 0.5, 0.4);
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(cw + 0.2, 1.04), addM(counterShine(), 0));
  shine.rotation.x = -Math.PI / 2;
  add(shine, cx, 1.728, COUNTER_Z - 0.42);
  // flasker og glass på disken
  // «KIRA · BAR» i lysbokstaver
  const sign = add(glows(new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.65), new THREE.MeshBasicMaterial({ map: marquee(), transparent: true, toneMapped: false }))), cx, 4.12, sz + 0.2);
  // kjøleskap og høyttaler
  boxM(1.05, 2.95, 0.8, mat('#e9eef5', { roughness: 0.4, emissive: '#56616e', emissiveIntensity: 0.5 }), BAR_X0 + 0.85, 1.475, BAR_END + 0.6);
  add(new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.8), new THREE.MeshBasicMaterial({ map: fridgeFront(), toneMapped: false })), BAR_X0 + 0.85, 1.48, BAR_END + 1.01);
  boxes.add(0.5, 0.8, 0.45, BAR_X1 - 0.5, 3.6, BAR_END + 0.5, '#0c0c12');

  const chair = (x: number, z: number, ry: number, seat: string, legs: string) => {
    const p = at(x, z, ry);
    boxes.add(0.56, 0.12, 0.56, 0, 0.52, 0, seat, p);
    boxes.add(0.56, 0.52, 0.1, 0, 0.84, -0.25, seat, p, -0.14);
    for (const s of [-1, 1]) boxes.add(0.08, 0.2, 0.5, s * 0.27, 0.68, -0.02, seat, p);
    for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) cyls.add(0.045, 0.48, 0.045, lx, 0.24, lz, legs, p);
  };
  // bord inne i baren: treplate, grå fløyelsstoler
  for (const [x, z] of [[1.7, -14.3], [8.2, -14.5]]) {
    boxes.add(2.4, 0.09, 1.15, x, 1.15, z, '#9a744c');
    for (const s of [-1, 1]) cyls.add(0.08, 1.1, 0.08, x + s * 0.95, 0.55, z, '#15151c');
    for (const s of [-1, 1]) for (const k of [-1, 1]) chair(x + k * 0.6, z + s * 1.05, s > 0 ? Math.PI : 0, '#b8b6bd', '#d6b25a');
  }

  // papirparasoller under taket i baren
  const parasols: THREE.Object3D[] = [];
  const pc = ['#ff9a3c', '#8fdc2f', '#2f55c9', '#8fdc2f', '#ff9a3c', '#ff7ab8'];
  [[2.2, -14.4, 1.25], [7.6, -14.0, 1.35], [4.9, -15.6, 1.0], [3.2, -17.0, 0.8], [6.6, -17.2, 0.85], [8.9, -16.3, 0.7]].forEach(([x, z, r], i) => {
    const p = new THREE.Group();
    const top = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.32, 16, 1, true), new THREE.MeshStandardMaterial({ color: pc[i], side: THREE.DoubleSide, roughness: 0.9, flatShading: true, emissive: pc[i], emissiveIntensity: 0.5 }));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), mat('#3a2412'));
    stick.position.y = -0.2;
    p.add(top, stick);
    p.rotation.z = (i % 2 ? 1 : -1) * 0.1;
    add(p, x, 4.2 - (i % 3) * 0.12, z);
    parasols.push(p);
  });
  // papirlykter innenfor glassveggen
  const lc = ['#ff7ab8', '#ff9a3c', '#ffd23f', '#8fdc2f', '#7fd4ff'];
  for (let i = 0; i < 14; i++) glowBalls.add(0.36, 0.36, 0.36, BAR_X0 + 0.7 + i * 0.75, 3.75 + Math.sin(i * 1.7) * 0.1, BACK_Z - 0.6, lc[i % lc.length]);

  // ---------- Terrassen: møbler og pynt ----------
  // spisebord med hvit duk, blomster og fløyelsstoler
  for (const [x, z] of [[6.4, -2.9], [7.2, -6.6], [5.6, -9.9], [-6.9, -3.1], [-7.4, -6.9]]) {
    boxes.add(1.55, 0.06, 1.55, x, 1.17, z, '#fbf8f2');
    boxes.add(1.57, 0.42, 1.57, x, 0.95, z, '#efeae0');
    cyls.add(0.18, 0.76, 0.18, x, 0.38, z, '#2a2a32');
    const plain = !(x === FOOD_TABLE[0] && z === FOOD_TABLE[1]) && !(x === BDAY_TABLE[0] && z === BDAY_TABLE[1]);
    if (plain) {
      cyls.add(0.15, 0.28, 0.15, x, 1.34, z, '#e7b3d6');
      for (let k = 0; k < 5; k++) balls.add(0.13, 0.13, 0.13, x + Math.cos(k * 1.26) * 0.1, 1.56 + (k % 2) * 0.06, z + Math.sin(k * 1.26) * 0.1, k % 2 ? '#fff6d0' : '#ffd23f');
    }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; chair(x + Math.sin(a) * 1.25, z + Math.cos(a) * 1.25, a + Math.PI, x < 0 ? '#9fd8c4' : '#d9cfd0', '#d6b25a'); }
  }
  // lite kafébord ved inngangen
  cyls.add(1.1, 0.07, 1.1, -4.3, 1.1, -1.9, '#1d1a16'); cyls.add(0.12, 1.08, 0.12, -4.3, 0.54, -1.9, '#3a2a1c');
  chair(-5.5, -1.9, Math.PI / 2, '#5a3c28', '#3a2a1c'); chair(-3.1, -1.9, -Math.PI / 2, '#5a3c28', '#3a2a1c');
  // køstativ på bakveggen
  boxes.add(1.3, 0.1, 0.12, -3.1, 2.9, BACK_Z + 0.08, '#5b3418'); boxes.add(1.3, 0.1, 0.16, -3.1, 0.5, BACK_Z + 0.1, '#5b3418');
  for (let i = 0; i < 4; i++) cyls.add(0.06, 2.9, 0.06, -3.55 + i * 0.3, 1.95, BACK_Z + 0.16, '#e8c58a');

  // søyler med lyseblå gardiner ved inngangen
  const curtain = new THREE.LatheGeometry([[0.1, 0], [0.34, 0.1], [0.3, 0.9], [0.13, 1.5], [0.2, 1.9], [0.34, 3.9], [0.3, 4.2]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  for (const x of [-4.6, 4.6]) {
    boxes.add(0.22, 4.4, 0.22, x, 2.2, -0.75, '#2a2a36');
    add(new THREE.Mesh(curtain, mat('#a9d6e6', { roughness: 0.9, flatShading: true })), x + (x < 0 ? 0.42 : -0.42), 0, -0.9);
    boxes.add(0.3, 0.07, 0.3, x + (x < 0 ? 0.42 : -0.42), 1.5, -0.9, '#e9f3f6');
  }
  // takbjelker over terrassen, med fargede lyspærer i tau
  for (const z of [-6.2, -9.8]) boxes.add(20, 0.16, 0.16, 0, 4.42, z, '#2a2a36');
  const bulbC = ['#3f6bff', '#ff3f7f', '#35e07a', '#ffd23f', '#35e07a', '#ff3f7f', '#3f6bff', '#ffd23f'];
  [[-7.5, -6.2], [-3.9, -6.2], [3.9, -6.2], [8.2, -6.2], [-8.2, -9.8], [-3.4, -9.8], [3.2, -9.8], [8.6, -9.8]].forEach(([x, z], i) => {
    cyls.add(0.045, 0.75, 0.045, x, 4.0, z, '#b9a47c');
    balls.add(0.15, 0.15, 0.15, x, 3.62, z, '#b9a47c');
    glowBalls.add(0.26, 0.3, 0.26, x, 3.42, z, bulbC[i]);
  });

  // TV-er: to på venstre vegg og én over dartskiva
  const [tvC, tvG] = makeCanvas(256, 144);
  const tvTex = tex(tvC);
  const tvMat = new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false });
  for (const z of [-3.8, -8.2]) {
    boxes.add(0.1, 1.2, 2.05, -9.94, 3.0, z, '#08080c');
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), tvMat);
    scr.rotation.y = Math.PI / 2;
    add(scr, -9.88, 3.0, z);
  }
  boxes.add(1.75, 1.02, 0.1, -1.75, 3.72, BACK_Z + 0.06, '#08080c');
  add(new THREE.Mesh(new THREE.PlaneGeometry(1.63, 0.92), tvMat), -1.75, 3.72, BACK_Z + 0.12);

  // Verdens flagg på snorer i taket (bildet lages av tools/flags.mjs)
  const overTable: THREE.Object3D[] = [];
  const flagTex = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'img/flags.webp');
  flagTex.colorSpace = THREE.SRGBColorSpace; flagTex.anisotropy = 4;
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false });
  const cordMat = new THREE.LineBasicMaterial({ color: '#f1ead8' });
  const ROW_Z = [-4.4, -6.25, -8.1, -9.85], PER = Math.ceil(FLAGS.length / ROW_Z.length), GAP = 19 / PER, FLW = 0.33, FLH = 0.22;
  const flagRows = ROW_Z.map((z, r) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], cord: number[] = [];
    for (let i = 0; i < PER; i++) {
      const n = r * PER + i;
      const u = (i / (PER - 1)) * 2 - 1, x = u * (PER - 1) * GAP / 2, y = -0.22 * (1 - u * u);
      cord.push(x, y, 0);
      if (n >= FLAGS.length) continue;
      const a = 0.3 * Math.sin(n * 1.7), dx = Math.cos(a) * FLW / 2, dz = Math.sin(a) * FLW / 2, v = pos.length / 3;
      pos.push(x - dx, y, -dz, x + dx, y, dz, x - dx, y - FLH, -dz, x + dx, y - FLH, dz);
      const c = n % FLAG_COLS, q = Math.floor(n / FLAG_COLS), e = 0.0008;
      uv.push(c / FLAG_COLS + e, 1 - q / FLAG_ROWS - e, (c + 1) / FLAG_COLS - e, 1 - q / FLAG_ROWS - e, c / FLAG_COLS + e, 1 - (q + 1) / FLAG_ROWS + e, (c + 1) / FLAG_COLS - e, 1 - (q + 1) / FLAG_ROWS + e);
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const row = add(new THREE.Mesh(geo, flagMat), 0, 4.42, z);
    row.add(new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cord, 3)), cordMat));
    if (z > -7) overTable.push(row);
    return row;
  });

  // ---------- Ting kameraet stopper ved ----------
  // Mat: tre tallerkener og en suppeskål på et av bordene
  {
    const [x, z] = FOOD_TABLE, y = 1.2;
    for (const [dx, dz] of [[-0.38, 0.3], [0.4, 0.28], [0, -0.38]]) cyls.add(0.56, 0.03, 0.56, x + dx, y + 0.015, z + dz, '#ffffff');
    balls.add(0.34, 0.2, 0.34, x - 0.38, y + 0.06, z + 0.3, '#d9a441');                       // stekt ris
    for (let k = 0; k < 4; k++) balls.add(0.1, 0.1, 0.1, x - 0.2 + (k % 2) * 0.07, y + 0.08, z + 0.22 + k * 0.05, k % 2 ? '#e23b2e' : '#3a9d4a');
    for (let k = 0; k < 9; k++) balls.add(0.11, 0.09, 0.11, x + 0.4 + Math.cos(k * 0.7) * 0.14, y + 0.07 + (k % 3) * 0.02, z + 0.28 + Math.sin(k * 0.7) * 0.14, ['#ff9a6b', '#3a9d4a', '#e23b2e', '#f4f0e6', '#7a3fb0'][k % 5]); // sjømatsalat
    cyls.add(0.4, 0.16, 0.4, x, y + 0.1, z - 0.38, '#f4f0e6'); cyls.add(0.34, 0.02, 0.34, x, y + 0.185, z - 0.38, '#e8742c'); // suppe
    for (let k = 0; k < 3; k++) balls.add(0.07, 0.04, 0.07, x - 0.06 + k * 0.06, y + 0.2, z - 0.4 + (k % 2) * 0.06, k === 1 ? '#3a9d4a' : '#ff9a6b');
    for (const [dx, dz] of [[-0.62, -0.25], [0.62, -0.3]]) { cyls.add(0.12, 0.26, 0.12, x + dx, y + 0.13, z + dz, '#cfe6f5'); }
  }
  // Bursdag: kake med lys og ballonger
  const balloons: THREE.Mesh[] = [];
  {
    const [x, z] = BDAY_TABLE, y = 1.2;
    cyls.add(0.62, 0.24, 0.62, x, y + 0.12, z, '#ff9ac4'); cyls.add(0.64, 0.06, 0.64, x, y + 0.26, z, '#fff6ec');
    cyls.add(0.74, 0.03, 0.74, x, y + 0.015, z, '#ffffff');
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2, cx2 = x + Math.cos(a) * 0.2, cz2 = z + Math.sin(a) * 0.2;
      cyls.add(0.025, 0.16, 0.025, cx2, y + 0.37, cz2, ['#7fd4ff', '#ffd23f', '#8fdc2f'][k % 3]);
      glowBalls.add(0.05, 0.08, 0.05, cx2, y + 0.49, cz2, '#ffd86b');
      balls.add(0.07, 0.07, 0.07, x + Math.cos(a + 0.5) * 0.28, y + 0.3, z + Math.sin(a + 0.5) * 0.28, '#e23b2e');
    }
    const bc = ['#ff4d6d', '#ffd23f', '#3bceac', '#7fd4ff', '#c86bff'];
    bc.forEach((c, i) => {
      const bx = x - 0.95 + (i % 3) * 0.32 - (i > 2 ? 0.1 : 0), bz = z - 0.75 + (i > 2 ? 0.3 : 0), by = 2.75 + (i * 37 % 5) * 0.13;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), mat(c, { roughness: 0.25, emissive: c, emissiveIntensity: 0.18 }));
      m.scale.y = 1.2;
      add(m, bx, by, bz);
      m.userData.y = by;
      balloons.push(m);
      cyls.add(0.012, by - 1.2, 0.012, bx, (by + 1.2) / 2 - 0.15, bz, '#f1ede4');
    });
  }
  // Samtaler: to glass og et lys på et bord inne i baren
  {
    const [x, z] = TALK_TABLE, y = 1.2;
    cyls.add(0.13, 0.3, 0.13, x - 0.35, y + 0.15, z + 0.1, '#e8a53a'); cyls.add(0.13, 0.05, 0.13, x - 0.35, y + 0.32, z + 0.1, '#fff8e6');
    cyls.add(0.13, 0.3, 0.13, x + 0.4, y + 0.15, z - 0.12, '#e8a53a'); cyls.add(0.13, 0.05, 0.13, x + 0.4, y + 0.32, z - 0.12, '#fff8e6');
    cyls.add(0.1, 0.1, 0.1, x + 0.02, y + 0.05, z, '#b0387a'); glowBalls.add(0.06, 0.09, 0.06, x + 0.02, y + 0.15, z, '#ffd86b');
  }
  // Quiz og karaoke: liten scene med mikrofon, høyttaler og diskokule
  {
    const [x, z] = KARAOKE;
    cyls.add(2.6, 0.12, 2.6, x + 0.1, 0.06, z - 0.2, '#5b2d86');
    cyls.add(0.5, 0.04, 0.5, x + 0.4, 0.14, z + 0.3, '#15151c'); cyls.add(0.04, 1.85, 0.04, x + 0.4, 1.05, z + 0.3, '#c9ccd6');
    balls.add(0.16, 0.2, 0.16, x + 0.4, 2.05, z + 0.3, '#22222c');
    boxes.add(0.7, 1.2, 0.55, x - 0.55, 0.72, z - 0.7, '#0c0c12'); cyls.add(0.42, 0.04, 0.42, x - 0.55, 0.95, z - 0.4, '#3a3a48', undefined, Math.PI / 2); cyls.add(0.22, 0.04, 0.22, x - 0.55, 0.42, z - 0.4, '#3a3a48', undefined, Math.PI / 2);
    cyls.add(0.012, 0.6, 0.012, x + 0.2, 4.1, z, '#c9ccd6');
  }
  const disco = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: '#e8ecff', metalness: 1, roughness: 0.12, flatShading: true }));
  add(disco, KARAOKE[0] + 0.2, 3.65, KARAOKE[1]);
  // Lysprikker fra discokula: vandrer over gulv og vegger når musikken spiller eller noen synger
  const DOTS = 64, dotB = new THREE.Vector3(KARAOKE[0] + 0.2, 3.65, KARAOKE[1]);
  const dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), addM(glowSpot('#ffffff'), 0), DOTS);
  dots.frustumCulled = false; dots.visible = false;
  {
    const c = new THREE.Color(), tint = ['#ffffff', '#ffd6f2', '#cfe8ff', '#fff3c4', '#d8ffe6'];
    for (let i = 0; i < DOTS; i++) dots.setColorAt(i, c.set(tint[i % tint.length]));
  }
  g.add(dots);
  const dotM = new THREE.Matrix4(), dotP = new THREE.Vector3(), dotS = new THREE.Vector3(), dotQ = new THREE.Quaternion();
  const Q_FLOOR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), Q_LEFT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), Q_BACK = new THREE.Quaternion();
  const placeDots = (spin: number) => {
    for (let i = 0; i < DOTS; i++) {
      const a = i * 2.39996 + spin, e = -(0.1 + ((i * 0.618) % 1) * 1.15);
      const dx = Math.cos(e) * Math.cos(a), dy = Math.sin(e), dz = Math.cos(e) * Math.sin(a);
      let k = (0.012 - dotB.y) / dy, size = 0.3 + k * 0.022, q = Q_FLOOR;
      dotP.set(dotB.x + dx * k, 0.012, dotB.z + dz * k);
      if (dotP.x < -9.98 && dx < 0) { k = (-9.98 - dotB.x) / dx; dotP.set(-9.98, dotB.y + dy * k, dotB.z + dz * k); q = Q_LEFT; }
      else if (dotP.z < BACK_Z + 0.02 && dz < 0) { k = (BACK_Z + 0.02 - dotB.z) / dz; dotP.set(dotB.x + dx * k, dotB.y + dy * k, BACK_Z + 0.02); q = Q_BACK; }
      const ok = dotP.x > -9.99 && dotP.x < 10 && dotP.z < -0.6 && dotP.z > BACK_Z && dotP.y >= 0 && dotP.y < 4.3 && (q !== Q_BACK || dotP.x < BAR_X0);
      dots.setMatrixAt(i, dotM.compose(dotP, q, dotS.setScalar(ok ? size : 0)));
    }
    dots.instanceMatrix.needsUpdate = true;
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let flickAt = 6;
  const micHit = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 1.5), new THREE.MeshBasicMaterial({ visible: false })), KARAOKE[0] + 0.3, 1.3, KARAOKE[1] + 0.2);
  const tableParty = add(new THREE.PointLight('#ff4fd8', 0, 11, 1.5), 0, 3.5, -6.2);
  let party = 0, partyBeat = 0;
  const partyLight = add(new THREE.PointLight('#ff4fd8', 0, 9, 1.6), KARAOKE[0] + 0.2, 3.2, KARAOKE[1]);
  // Cocktails på bardisken (litt større enn i virkeligheten, så de synes)
  const drinks = new THREE.Group();
  add(drinks, cx, 1.725, COUNTER_Z - 0.3);
  {
    const glassM = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
    const liquid = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.35 });
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0, parent: THREE.Object3D = drinks) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
    // høyt glass med appelsinfarge og sitronskive
    put(new THREE.CylinderGeometry(0.1, 0.075, 0.46, 20, 1, true), glassM, -1.0, 0.23);
    put(new THREE.CylinderGeometry(0.09, 0.07, 0.4, 20), liquid('#ff8a1f'), -1.0, 0.21);
    put(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 20), liquid('#ffe14a'), -0.93, 0.47).rotation.z = Math.PI / 2;
    // sour i lavt glass med skum
    put(new THREE.CylinderGeometry(0.13, 0.11, 0.24, 20, 1, true), glassM, -0.5, 0.12);
    put(new THREE.CylinderGeometry(0.12, 0.105, 0.17, 20), liquid('#efd98e'), -0.5, 0.095);
    put(new THREE.CylinderGeometry(0.122, 0.12, 0.05, 20), mat('#fffaf0', { roughness: 0.9 }), -0.5, 0.2);
    put(new THREE.SphereGeometry(0.035, 8, 8), liquid('#ff8a1f'), -0.47, 0.24);
    // (plassen i midten er ledig: der skjenker Pim cocktailen hun lager)
    // blå drink med parasoll
    put(new THREE.CylinderGeometry(0.11, 0.07, 0.4, 20, 1, true), glassM, 0.5, 0.2);
    put(new THREE.CylinderGeometry(0.1, 0.065, 0.34, 20), liquid('#2aa8ff'), 0.5, 0.18);
    const stick = put(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), mat('#e8c58a'), 0.56, 0.45); stick.rotation.z = -0.35;
    put(new THREE.ConeGeometry(0.13, 0.07, 10), mat('#ff5fa8', { side: THREE.DoubleSide }), 0.61, 0.6).rotation.z = -0.35;
    // mojito med mynte
    put(new THREE.CylinderGeometry(0.1, 0.09, 0.4, 20, 1, true), glassM, 1.0, 0.2);
    put(new THREE.CylinderGeometry(0.09, 0.08, 0.34, 20), liquid('#bfe69a'), 1.0, 0.18);
    for (let k = 0; k < 4; k++) put(new THREE.SphereGeometry(0.04, 8, 6), mat('#2f9e4a'), 1.0 + Math.cos(k * 1.6) * 0.045, 0.38, Math.sin(k * 1.6) * 0.045);
    put(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), mat('#ff4d6d'), 1.04, 0.32).rotation.z = 0.2;
  }

  // ---------- Bygg samlingene ----------
  const std = new THREE.MeshStandardMaterial({ roughness: 0.65 });
  g.add(boxes.build(new THREE.BoxGeometry(1, 1, 1), std), cyls.build(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), std), balls.build(new THREE.SphereGeometry(0.5, 12, 10), std));
  g.add(glows(glowBalls.build(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ toneMapped: false }))));

  // ---------- Lys ----------
  const spot = new THREE.SpotLight('#fff1dc', 110, 24, 0.5, 0.75, 1.6);
  spot.position.set(tableX + 0.3, 6.6, tableZ + 1.6);
  spot.target.position.set(tableX, 1, tableZ);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.bias = -0.0004;
  spot.shadow.radius = 4;
  g.add(spot, spot.target);
  const doorLight = add(new THREE.PointLight('#ff9a5a', 30, 16, 1.8), 0, 3.2, -2.4);
  const fill = add(new THREE.PointLight('#d9b8ff', 38, 22, 1.7), -3.5, 3.8, -9.5);
  const barLight = add(new THREE.PointLight('#d6ffe9', 44, 18, 1.6), cx, 3.7, -15.8);
  // Om kvelden dempes rommet, så lampene blir øyer av lys. Om dagen er alt som før.
  const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
  const WALL_DAY = new THREE.Color('#a9a3c8'), WALL_NIGHT = new THREE.Color('#5d5884'), BARWALL_DAY = new THREE.Color('#8f92a6'), BARWALL_NIGHT = new THREE.Color('#4b4d66');
  const SPOT_DAY = new THREE.Color('#fff1dc'), SPOT_NIGHT = new THREE.Color('#ffd9a6'), BAR_DAY = new THREE.Color('#ffe9cf'), BAR_NIGHT = new THREE.Color('#ffd2a8');
  const floorM = barFloor.material as THREE.MeshStandardMaterial, terraceM = terraceFloor.material as THREE.MeshStandardMaterial, ceilM = ceil.material as THREE.MeshStandardMaterial;
  let night = 0;
  const setNight = (n: number) => {
    night = n;
    floorM.emissiveIntensity = mixN(0.3, 0.07, n); floorM.roughness = mixN(0.5, 0.26, n);
    terraceM.roughness = mixN(0.55, 0.42, n);
    wall.color.copy(WALL_DAY).lerp(WALL_NIGHT, n); barWall.color.copy(BARWALL_DAY).lerp(BARWALL_NIGHT, n);
    barWall.emissiveIntensity = mixN(0.7, 0.1, n);
    ceilM.emissiveIntensity = mixN(0.6, 0.08, n);
    counterFront.emissiveIntensity = mixN(0.55, 0.14, n);
    counterTop.roughness = mixN(0.12, 0.07, n);
    (wash.material as THREE.MeshBasicMaterial).opacity = mixN(0.2, 0.42, n);
    (underGlow.material as THREE.MeshBasicMaterial).opacity = mixN(0.8, 0.32, n);
    (topGlow.material as THREE.MeshBasicMaterial).opacity = mixN(0.4, 0.12, n);
    (shine.material as THREE.MeshBasicMaterial).opacity = mixN(0.15, 0.75, n);
    spot.color.copy(SPOT_DAY).lerp(SPOT_NIGHT, n); spot.intensity = mixN(110, 150, n); spot.angle = mixN(0.5, 0.4, n); spot.penumbra = mixN(0.75, 0.95, n);
    doorLight.intensity = mixN(30, 13, n);
    fill.intensity = mixN(38, 6, n);
    barLight.color.copy(BAR_DAY).lerp(BAR_NIGHT, n); barLight.intensity = mixN(38, 17, n); barLight.position.set(cx, mixN(3.7, 2.9, n), mixN(-15.8, -16.7, n));
  };

  // TV-sløyfe: ballen triller i mål
  let tvLast = -1;
  const SOUP = [FOOD_TABLE[0], 1.42, FOOD_TABLE[1] - 0.38];
  let ticker: string[] = [];
  const drawTv = (t: number) => {
    const k = (t % 7) / 7;
    tvG.fillStyle = '#2c9c4b'; tvG.fillRect(0, 0, 256, 144);
    tvG.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 256; i += 32) tvG.fillRect(i, 0, 16, 144);
    tvG.strokeStyle = '#eafff0'; tvG.lineWidth = 2;
    tvG.strokeRect(8, 8, 240, 128); tvG.beginPath(); tvG.moveTo(128, 8); tvG.lineTo(128, 136); tvG.stroke();
    tvG.beginPath(); tvG.arc(128, 72, 22, 0, 7); tvG.stroke();
    tvG.strokeRect(208, 40, 40, 64); tvG.strokeRect(8, 40, 40, 64);
    tvG.fillStyle = '#fff'; tvG.fillRect(246, 56, 6, 32);
    const bx = k < 0.7 ? 60 + (k / 0.7) * 186 : 246, by = 72 + Math.sin(k * 16) * (k < 0.7 ? 26 * (1 - k) : 0);
    for (const [px, py, c] of [[bx - 40, by + 18, '#e23b2e'], [bx - 80, 50, '#e23b2e'], [200, 72 + Math.sin(t * 3) * 14, '#1f6fd1'], [150, 100, '#1f6fd1']] as const) { tvG.fillStyle = c; tvG.beginPath(); tvG.arc(px, py, 6, 0, 7); tvG.fill(); }
    tvG.fillStyle = '#fff'; tvG.beginPath(); tvG.arc(bx, by, 5, 0, 7); tvG.fill();
    if (k > 0.72) { tvG.fillStyle = Math.floor(t * 6) % 2 ? '#ffe55c' : '#fff'; tvG.font = 'bold 44px Arial'; tvG.textAlign = 'center'; tvG.fillText('GOAL!', 128, 88); }
    tvG.fillStyle = '#0b1030'; tvG.fillRect(8, 8, 74, 18); tvG.fillStyle = '#fff'; tvG.font = 'bold 12px Arial'; tvG.textAlign = 'left'; tvG.fillText('KIRA TV', 22, 21);
    if (ticker.length) {
      // dagens kamper ruller nederst på skjermen, én om gangen
      const line = ticker[Math.abs(Math.floor(t / 4) || 0) % ticker.length] ?? '';
      tvG.fillStyle = 'rgba(11,16,48,.92)'; tvG.fillRect(0, 112, 256, 32);
      tvG.fillStyle = line.startsWith('LIVE') ? '#ff5a4a' : '#ffd23f'; tvG.fillRect(0, 112, 5, 32);
      tvG.fillStyle = '#fff'; tvG.font = 'bold 15px Arial'; tvG.textAlign = 'left';
      tvG.fillText(line, 12, 133, 238);
    }
    tvTex.needsUpdate = true;
  };
  // Damp over suppa på matbordet
  const steam = [0, 1, 2, 3].map(i => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false }));
    m.userData.i = i;
    g.add(m);
    return m;
  });
  drawTv(0);

  return {
    group: g,
    /** Pynt rett over bordet – skjules når kameraet står høyt (stående skjerm). */
    overTable,
    /** Dagens kamper som tekstlinjer til TV-en. */
    setTicker(lines: string[]) { ticker = lines; },
    /** Ting du kan trykke på for en liten overraskelse. */
    secrets: [['dart', dart], ['dragon', mural], ['mic', micHit], ['mic', disco]] as [string, THREE.Object3D][],
    /** Kaster en pil. Svaret er avstanden fra midten (0 = blink, 1 = kanten). */
    throwDart() {
      const a = Math.random() * 6.283, r = 0.4 * Math.pow(Math.random(), 0.7);
      dartTo.set(DART.x + Math.cos(a) * r, DART.y + Math.sin(a) * r, DART.z + 0.15);
      dartFrom.set(DART.x + 1.2, 1.7, DART.z + 5.5);
      dartN = (dartN + 1) % darts.length; dartT = now;
      return r / 0.4;
    },
    blink() { blinkT = now; },
    /** Kveld (1) eller dag (0): demper rommet og løfter lampene. */
    setNight,
    /** Festlys når musikken spiller (k = av/på 0–1, b = bassen 0–1). */
    setParty(k: number, b: number) { party = k; partyBeat = b; },
    debug: () => ({ now, blinkT, singT, dartT }),
    sing() { singT = now; },
    update(t: number) {
      parasols.forEach((p, i) => (p.rotation.y = t * 0.22 * (i % 2 ? 1 : -1) + i));
      const f = Math.floor(t * 12);
      if (f !== tvLast) { tvLast = f; drawTv(t); }
      balloons.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(t * 1.1 + i * 1.9) * 0.06; });
      now = t;
      const sk = Math.max(0, 1 - (t - singT) / 5);
      disco.rotation.y = t * (0.6 + party * 1.6) + (t - singT < 5 ? (t - singT) * 6 * sk : 0);
      tableParty.intensity = party * (14 + partyBeat * 34) * (1 - night * 0.35); // rommet er mørkere om kvelden, så festlyset trenger mindre
      // discoprikker
      const dk0 = calm ? 0 : Math.max(party, sk);
      dots.visible = dk0 > 0.02;
      if (dots.visible) { (dots.material as THREE.MeshBasicMaterial).opacity = dk0 * (0.5 + partyBeat * 0.25); placeDots(-disco.rotation.y * 0.5); }
      // neonskiltet blafrer et kort øyeblikk nå og da, og hylla puster svakt (med bassen når musikken spiller)
      if (!calm) {
        const fd = t - flickAt;
        if (fd > 0.4) flickAt = t + 5 + ((t * 7.13) % 1) * 8;
        (sign.material as THREE.MeshBasicMaterial).opacity = (fd > 0 && fd < 0.05) || (fd > 0.12 && fd < 0.16) ? 0.4 : 1;
        shelfBack.color.setScalar(0.93 + 0.05 * Math.sin(t * 0.9) + party * partyBeat * 0.2);
      }
      if (party > 0) tableParty.color.setHSL((t * 0.12) % 1, 1, 0.6);
      partyLight.intensity = sk * 60 * (0.6 + 0.4 * Math.sin(t * 14));
      if (sk > 0) partyLight.color.setHSL((t * 0.9) % 1, 1, 0.6);
      flagRows.forEach((r, i) => (r.rotation.x = Math.sin(t * (0.9 + party * 1.2) + i * 1.3) * (0.07 + party * 0.05)));
      const bk = t - blinkT;
      lids.forEach(l => (l.visible = bk < 0.16 || (bk > 0.34 && bk < 0.5)));
      const d = darts[dartN], dk = Math.min(1, (t - dartT) / 0.38);
      if (t - dartT < 9) {
        d.visible = true;
        d.position.lerpVectors(dartFrom, dartTo, dk);
        d.position.y += Math.sin(dk * Math.PI) * 0.5;
        d.rotation.set((1 - dk) * -0.5 + dk * 0.3, -0.5, 0);
      }
      for (const s of steam) {
        const k = (t * 0.35 + s.userData.i * 0.25) % 1;
        s.position.set(SOUP[0] + Math.sin(t * 1.3 + s.userData.i * 2) * 0.05 * k, SOUP[1] + k * 0.55, SOUP[2] + Math.cos(t * 1.1 + s.userData.i) * 0.04 * k);
        s.scale.setScalar(0.5 + k * 1.3);
        (s.material as THREE.MeshBasicMaterial).opacity = 0.32 * Math.sin(k * Math.PI);
      }
    },
  };
}
