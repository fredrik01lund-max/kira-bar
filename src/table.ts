import * as THREE from 'three';
import { makeCanvas, tex, clamp, mat } from './util';
import { Pool } from './physics';
import { clack, thud, cueHit, pot } from './sound';
import { SECTIONS } from './content';

export const L = 5, W = 2.5, R = 0.185, FELT_Y = 1.5;
/** Bordet er modellert stort og skaleres ned i rommet. LEG_DROP forlenger beina så høyden stemmer. */
export const TS = 0.57, LEG_DROP = 0.65;
const RAIL = 0.34, CUSH = 0.12, MAX_PULL = 1.8;
/** Sikting: dødsone og fullt utslag, målt i skjermhøyder (NDC). */
const DEAD = 0.03, FULL = 0.62;

/** Legger en flat strek fra (x1, z1) til (x2, z2) på filten. */
function place(m: THREE.Mesh, x1: number, z1: number, x2: number, z2: number) {
  const dx = x2 - x1, dz = z2 - z1;
  m.position.set((x1 + x2) / 2, FELT_Y + 0.014, (z1 + z2) / 2);
  m.scale.x = Math.max(Math.hypot(dx, dz), 0.001);
  m.rotation.y = -Math.atan2(dz, dx);
}

export { SECTIONS };

function ballTexture(n: number, color: string) {
  const [c, g] = makeCanvas(256, 128);
  g.fillStyle = n === 0 ? '#fbf8ef' : color;
  g.fillRect(0, 0, 256, 128);
  if (n === 0) {
    g.fillStyle = '#e23b2e';
    for (const x of [0, 128, 256]) { g.beginPath(); g.arc(x, 64, 7, 0, 7); g.fill(); }
  } else {
    for (const x of [0, 128, 256]) {
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(x, 64, 31, 0, 7); g.fill();
      g.fillStyle = '#111';
      g.font = 'bold 44px Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(n), x, 67);
    }
  }
  return tex(c);
}

export class Table {
  group = new THREE.Group();
  pool = new Pool(L / 2, W / 2, R);
  meshes: THREE.Mesh[] = [];
  atRest = true;
  broken = false;
  onRest = () => {};
  onShot = () => {};
  onAim = () => {};
  onSelect = (_n: number) => {};
  onPot = (_i: number) => {};
  /** Kraften mens du drar (0–1), −1 når du slipper. */
  onPower = (_k: number) => {};
  /** Trykk uten å dra, utenfor kulene. */
  onMiss = () => {};
  /** Parti i gang: kulene er ikke meny, hele skjermen er sikting. */
  playing = false;
  /** Låst = du kan ikke støte (Pims tur, eller partiet er slutt). */
  locked = false;

  private aimHolder = new THREE.Group();
  private cue: THREE.Mesh;
  private guide = new THREE.Group();
  private segs: THREE.Mesh[] = [];
  private ghost: THREE.Mesh;
  private dragged = false;
  private power = 0;
  private down = new THREE.Vector2();
  private downP = new THREE.Vector3();
  private aiming = false;
  private pull = 0;
  private dir = new THREE.Vector2(1, 0);
  private strike = 0;
  private strikeDur = 0.1;
  private strikeFrom = 0;
  private speed = 0;
  private candidate = -1;
  private ray = new THREE.Raycaster();
  private dummy = new THREE.Object3D();
  private qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);

  constructor() {
    const g = this.group;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };
    const felt = mat('#1f6fd1', { roughness: 0.95 });
    const cush = mat('#1a5cb4', { roughness: 0.9 });
    const wood = mat('#5b3418', { roughness: 0.35 });
    const dark = mat('#2c1a0e', { roughness: 0.5 });

    add(new THREE.BoxGeometry(L + 0.3, 0.1, W + 0.3), felt, 0, FELT_Y - 0.05, 0).receiveShadow = true;
    const oz = W / 2 + CUSH / 2, ox = L / 2 + CUSH / 2;
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(L, 0.15, CUSH), cush, 0, FELT_Y + 0.075, s * oz).receiveShadow = true;
      add(new THREE.BoxGeometry(CUSH, 0.15, W + 2 * CUSH), cush, s * ox, FELT_Y + 0.075, 0).receiveShadow = true;
      add(new THREE.BoxGeometry(L + 2 * (CUSH + RAIL), 0.34, RAIL), wood, 0, FELT_Y, s * (W / 2 + CUSH + RAIL / 2)).castShadow = true;
      add(new THREE.BoxGeometry(RAIL, 0.34, W + 2 * CUSH), wood, s * (L / 2 + CUSH + RAIL / 2), FELT_Y, 0).castShadow = true;
    }
    add(new THREE.BoxGeometry(L + 0.5, 0.5, W + 0.5), dark, 0, FELT_Y - 0.4, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.22, 0.15, FELT_Y - 0.6 + LEG_DROP, 16), wood, sx * (L / 2 - 0.2), (FELT_Y - 0.6 - LEG_DROP) / 2, sz * (W / 2 - 0.15)).castShadow = true;
    }
    // Hull (stengt i fysikken – kulene er menyen og skal ikke forsvinne)
    const hole = new THREE.MeshBasicMaterial({ color: '#04070f' });
    const holeGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 24);
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) {
      add(holeGeo, hole, sx * (L / 2 + 0.03), FELT_Y + 0.172, sz * (W / 2 + (sx === 0 ? 0.13 : 0.03)));
    }
    // Gullprikker på vanten
    const dot = new THREE.MeshStandardMaterial({ color: '#f2b632', roughness: 0.3, metalness: 0.6 });
    const dotGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.01, 12);
    for (const sz of [-1, 1]) for (const x of [-1.9, -1.25, -0.62, 0.62, 1.25, 1.9]) {
      add(dotGeo, dot, x, FELT_Y + 0.173, sz * (W / 2 + CUSH + RAIL / 2));
    }

    // Kuler: 0 = hvit, 1–8 = seksjoner
    const sphere = new THREE.SphereGeometry(R, 40, 28);
    for (let i = 0; i <= 8; i++) {
      const m = new THREE.MeshPhysicalMaterial({
        map: ballTexture(i, i ? SECTIONS[i - 1].color : '#fff'),
        roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08,
      });
      const mesh = new THREE.Mesh(sphere, m);
      mesh.castShadow = true;
      g.add(mesh);
      this.meshes.push(mesh);
      this.pool.balls.push({ x: 0, z: 0, vx: 0, vz: 0 });
    }

    // Kø og siktepunkter
    this.pool.onHit = (kind, v) => (kind === 'ball' ? clack(v / 9) : thud(v / 9));
    g.add(this.aimHolder);
    this.cue = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.022, 3.2, 12), mat('#e8c58a', { roughness: 0.4 }));
    this.cue.rotation.z = Math.PI / 2;
    this.cue.castShadow = true;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.08, 12), mat('#7fd4ff'));
    tip.position.y = -1.6;
    this.cue.add(tip);
    this.aimHolder.add(this.cue);
    const gm = (o: number) => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: o, depthWrite: false });
    for (const [w, o] of [[0.05, 0.95], [0.07, 1], [0.045, 0.6]]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1, w).rotateX(-Math.PI / 2), gm(o));
      this.guide.add(s);
      this.segs.push(s);
    }
    this.ghost = new THREE.Mesh(new THREE.RingGeometry(R * 0.74, R, 32).rotateX(-Math.PI / 2), gm(0.9));
    this.guide.add(this.ghost);
    this.guide.visible = false;
    g.add(this.guide);
    this.aimHolder.visible = false;
    g.scale.setScalar(TS);
    g.position.y = LEG_DROP * TS;
    this.rack();
  }

  rack() {
    const b = this.pool.balls;
    const set = (i: number, x: number, z: number) => { b[i].x = x; b[i].z = z; b[i].vx = b[i].vz = 0; b[i].out = false; };
    this.pool.potted.length = 0;
    set(0, -1.45, 0);
    const dx = R * 2 * 0.87 + 0.004, dz = R * 2 + 0.006, x0 = 0.85;
    const rows = [[1], [2, 3], [4, 8, 5], [6, 7]];
    rows.forEach((row, r) => row.forEach((n, k) => set(n, x0 + r * dx, (k - (row.length - 1) / 2) * dz)));
    const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.85, 0.53).normalize());
    this.meshes.forEach((m, i) => {
      m.position.set(b[i].x, FELT_Y + R, b[i].z);
      m.quaternion.copy(up);
      m.visible = true;
    });
    this.atRest = true;
    this.broken = false;
    this.strike = 0;
    this.aiming = false;
    this.aimHolder.visible = false;
    this.guide.visible = false;
  }

  /** Legg en kule tilbake på bordet, på nærmeste ledige plass ved (x, z). */
  respot(i: number, x: number, z: number) {
    const b = this.pool.balls;
    const free = (px: number, pz: number) => b.every((o, k) => k === i || o.out || Math.hypot(o.x - px, o.z - pz) > R * 2.05);
    let px = x, pz = z;
    search: for (let ring = 0; ring < 12; ring++) for (let k = 0; k < 8; k++) {
      px = clamp(x + Math.cos(k * 0.785) * ring * 0.2, -L / 2 + R, L / 2 - R);
      pz = clamp(z + Math.sin(k * 0.785) * ring * 0.2, -W / 2 + R, W / 2 - R);
      if (free(px, pz)) break search;
    }
    Object.assign(b[i], { x: px, z: pz, vx: 0, vz: 0, out: false });
    this.meshes[i].position.set(px, FELT_Y + R, pz);
    this.meshes[i].visible = true;
  }

  /** Støt i en bestemt retning (Pim, eller «Shoot!» med siktehjelp). */
  aimShot(angle: number, power: number, dur: number) {
    if (!this.atRest) return;
    this.dir.set(Math.cos(angle), Math.sin(angle));
    this.pull = 0.5 + power;
    this.showAim(this.pull);
    this.shoot(power, dur);
  }

  /** Treffpunkt på bordflata i bordets egne koordinater. */
  private hit(ndc: THREE.Vector2, cam: THREE.Camera) {
    this.ray.setFromCamera(ndc, cam);
    const y = this.group.localToWorld(new THREE.Vector3(0, FELT_Y + R, 0)).y;
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p)) return null;
    return this.group.worldToLocal(p);
  }

  pointerDown(ndc: THREE.Vector2, cam: THREE.Camera) {
    if (!this.atRest || this.locked) return false;
    const p = this.hit(ndc, cam);
    if (!p) return false;
    this.candidate = -1;
    if (!this.playing) {
      // utenfor et parti er kulene menyen: trykk på en kule velger den
      let best = R * 2.4;
      for (let i = 1; i <= 8; i++) {
        if (this.pool.balls[i].out) continue;
        const d = Math.hypot(p.x - this.pool.balls[i].x, p.z - this.pool.balls[i].z);
        if (d < best) { best = d; this.candidate = i; }
      }
      if (this.candidate > 0) return true;
    }
    // ellers: dra hvor som helst på skjermen for å sikte, som i et poolspill på telefonen
    this.aiming = true;
    this.dragged = false;
    this.power = 0;
    this.pull = 0;
    this.down.copy(ndc);
    this.downP.copy(p);
    return true;
  }

  pointerMove(ndc: THREE.Vector2, cam: THREE.Camera) {
    if (!this.aiming) return;
    const aspect = (cam as THREE.PerspectiveCamera).aspect || 1;
    // Kraften følger fingeren på skjermen (en tredel av skjermhøyden = fullt støt), retningen følger bordet.
    const len = Math.hypot((ndc.x - this.down.x) * aspect, ndc.y - this.down.y);
    if (len < DEAD && !this.dragged) return;
    if (!this.dragged) { this.dragged = true; this.onAim(); }
    const p = this.hit(ndc, cam);
    if (p) {
      const dx = p.x - this.downP.x, dz = p.z - this.downP.z, l = Math.hypot(dx, dz);
      if (l > 0.03) this.dir.set(-dx / l, -dz / l);
    }
    this.power = clamp((len - DEAD) / FULL, 0, 1);
    this.pull = this.power * MAX_PULL;
    this.showAim(this.pull);
    this.showGuide();
    this.onPower(this.power);
  }

  pointerUp() {
    if (this.aiming) {
      this.aiming = false;
      this.guide.visible = false;
      this.onPower(-1);
      if (this.dragged && this.power > 0.06) this.shoot(this.power, 0.09);
      else { this.aimHolder.visible = false; if (!this.dragged) this.onMiss(); }
    } else if (this.candidate > 0 && this.atRest) {
      this.onSelect(this.candidate);
    }
    this.candidate = -1;
  }

  /** Siktelinja: hvor den hvite treffer, og hvor kula den treffer går. */
  private showGuide() {
    const b = this.pool.balls, c = b[0], dx = this.dir.x, dz = this.dir.y;
    let t = Infinity, hit = -1;
    if (dx > 1e-6) t = Math.min(t, (L / 2 - R - c.x) / dx); else if (dx < -1e-6) t = Math.min(t, (-L / 2 + R - c.x) / dx);
    if (dz > 1e-6) t = Math.min(t, (W / 2 - R - c.z) / dz); else if (dz < -1e-6) t = Math.min(t, (-W / 2 + R - c.z) / dz);
    for (let i = 1; i <= 8; i++) {
      if (b[i].out) continue;
      const ox = b[i].x - c.x, oz = b[i].z - c.z, proj = ox * dx + oz * dz;
      if (proj <= 0) continue;
      const perp2 = ox * ox + oz * oz - proj * proj;
      if (perp2 >= 4 * R * R) continue;
      const ti = proj - Math.sqrt(4 * R * R - perp2);
      if (ti < t) { t = ti; hit = i; }
    }
    t = Math.max(t, 0);
    const gx = c.x + dx * t, gz = c.z + dz * t;
    const [line, obj, cueLine] = this.segs;
    this.guide.visible = true;
    place(line, c.x + dx * R, c.z + dz * R, gx, gz);
    this.ghost.position.set(gx, FELT_Y + 0.014, gz);
    obj.visible = cueLine.visible = hit > 0;
    if (hit > 0) {
      const nx = (b[hit].x - gx) / (2 * R), nz = (b[hit].z - gz) / (2 * R), along = dx * nx + dz * nz;
      const lo = 0.25 + along * 0.95;
      place(obj, b[hit].x + nx * R, b[hit].z + nz * R, b[hit].x + nx * (R + lo), b[hit].z + nz * (R + lo));
      const tx = dx - nx * along, tz = dz - nz * along, tl = Math.hypot(tx, tz);
      cueLine.visible = tl > 0.08;
      if (cueLine.visible) place(cueLine, gx + (tx / tl) * R, gz + (tz / tl) * R, gx + (tx / tl) * (R + tl * 0.7), gz + (tz / tl) * (R + tl * 0.7));
    }
  }

  /** Knappen «Break!»: rett fram med litt tilfeldig vinkel. */
  breakShot() {
    if (!this.atRest || this.locked) return;
    const c = this.pool.balls[0];
    let a = (Math.random() - 0.5) * 0.08;
    if (this.broken) {
      // etter første støt: sikt på nærmeste kule
      let best = Infinity;
      for (let i = 1; i <= 8; i++) {
        const b = this.pool.balls[i], d = Math.hypot(b.x - c.x, b.z - c.z);
        if (b.out) continue;
        if (d < best) { best = d; a = Math.atan2(b.z - c.z, b.x - c.x); }
      }
    }
    this.dir.set(Math.cos(a), Math.sin(a));
    this.pull = 1.5;
    this.showAim(this.pull);
    this.shoot(this.broken ? 0.6 : 0.92, 0.38);
  }

  private shoot(power: number, dur: number) {
    this.guide.visible = false;
    this.speed = 3.5 + power * 13.5;
    this.strike = this.strikeDur = dur;
    this.strikeFrom = this.pull;
    this.atRest = false;
    this.broken = true;
    this.onShot();
  }

  private showAim(pull: number) {
    const c = this.pool.balls[0];
    this.aimHolder.visible = true;
    this.aimHolder.position.set(c.x, FELT_Y + R, c.z);
    this.aimHolder.rotation.y = Math.atan2(-this.dir.y, this.dir.x);
    this.cue.position.set(-(R + 0.05 + pull) - 1.6, 0.06 + pull * 0.05, 0);
    this.cue.rotation.z = Math.PI / 2 + 0.03 + pull * 0.03;
  }

  update(dt: number, cam: THREE.Camera) {
    const balls = this.pool.balls;
    if (this.strike > 0) {
      this.strike -= dt;
      const k = clamp(this.strike / this.strikeDur, 0, 1);
      // Trekk litt ekstra tilbake først, så fram
      const pull = this.strikeDur > 0.2 ? this.strikeFrom * (k > 0.35 ? 1 + (1 - k) * 0.3 : k / 0.35 * 1.2) : this.strikeFrom * k;
      this.showAim(pull);
      if (this.strike <= 0) {
        cueHit(clamp((this.speed - 3.5) / 13.5, 0, 1));
        balls[0].vx = this.dir.x * this.speed;
        balls[0].vz = this.dir.y * this.speed;
        this.aimHolder.visible = false;
      }
    }
    this.pool.step(dt);
    for (const i of this.pool.potted.splice(0)) { this.meshes[i].visible = false; pot(); this.onPot(i); }
    const q = new THREE.Quaternion(), axis = new THREE.Vector3();
    balls.forEach((b, i) => {
      const m = this.meshes[i];
      m.position.x = b.x; m.position.z = b.z;
      const s = Math.hypot(b.vx, b.vz);
      if (s > 0.001) {
        axis.set(b.vz / s, 0, -b.vx / s);
        q.setFromAxisAngle(axis, (s * dt) / R);
        m.quaternion.premultiply(q);
      }
    });
    const moving = this.pool.moving || this.strike > 0;
    if (!moving && !this.atRest) { this.atRest = true; this.onRest(); }
    if (this.atRest) {
      // Kulene «snur seg» så tallet peker mot deg
      const lc = this.group.worldToLocal(cam.getWorldPosition(new THREE.Vector3()));
      const k = 1 - Math.exp(-5 * dt);
      for (let i = 1; i <= 8; i++) {
        this.dummy.position.copy(this.meshes[i].position);
        this.dummy.lookAt(lc);
        this.dummy.quaternion.multiply(this.qy);
        this.meshes[i].quaternion.slerp(this.dummy.quaternion, k);
      }
    }
  }

  ballWorld(i: number, out: THREE.Vector3) {
    return this.meshes[i].getWorldPosition(out);
  }
}
