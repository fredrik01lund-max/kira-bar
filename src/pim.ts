import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';
import { rattle, clink, trickle } from './sound';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Hvor høyt Pim står løftet bak disken i baren. */
export const BAR_LIFT = 0.54;

/**
 * Pim som animasjonsfigur (Pixar-aktig: store øyne med øyelokk, myk hud, hår i lokker). Stilisert etter
 * bilder Fredrik sendte (05.12.2026): langt mørkt hår, to fletter, rosa topp og hvitt skjørt. Ikke et portrett. Høyde ca. 2,6 enheter (≈ 1,6 m).
 */
export function buildPim() {
  const g = new THREE.Group();
  const fig = new THREE.Group();
  g.add(fig);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = fig) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- Pim er en ferdig 3D-modell (laget fra Fredriks tegning av henne). Animasjonene styrer en usynlig
  // kontrollrigg (hode, skuldre, albuer), og modellens skjelett følger riggen hver ramme. ----
  // Leddene målt på modellen (høyde 2,5, ansiktet mot +z). Indeks 0 = armen på -x, 1 = armen på +x.
  const P3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const NECK = P3(0, 1.97, 0.1), TAIL = P3(0.04, 2.3, -0.12);
  const SHJ = [P3(-0.22, 1.85, 0.03), P3(0.22, 1.85, 0.03)];
  const ELB = [P3(-0.325, 1.57, 0.03), P3(0.325, 1.57, 0.03)];
  const HAND = [P3(-0.49, 1.15, 0.07), P3(0.49, 1.15, 0.07)];
  const UP_LEN = ELB[0].distanceTo(SHJ[0]), FORE_LEN = HAND[0].distanceTo(ELB[0]);
  const DOWN0 = P3(0, -1, 0);
  const qUp = [0, 1].map(i => new THREE.Quaternion().setFromUnitVectors(DOWN0, ELB[i].clone().sub(SHJ[i]).normalize()));
  const qFore = [0, 1].map(i => new THREE.Quaternion().setFromUnitVectors(DOWN0, HAND[i].clone().sub(ELB[i]).normalize()));

  const head = new THREE.Group();
  head.position.copy(NECK);
  fig.add(head);
  const arm = (s: number) => {
    const a = new THREE.Group();
    a.position.copy(SHJ[s < 0 ? 0 : 1]);
    fig.add(a);
    const fore = new THREE.Group();
    fore.position.y = -UP_LEN;
    a.add(fore);
    a.userData.fore = fore;
    return a;
  };
  const setEyes = (_closed: number) => { /* modellen har ikke øyelokk */ };

  // Skjelettet: rot (kropp) → hode → hestehale, og skulder → underarm på hver side
  const bone = (p: THREE.Vector3, parent?: THREE.Bone, parentAt?: THREE.Vector3) => {
    const b = new THREE.Bone();
    b.position.copy(p).sub(parentAt ?? P3(0, 0, 0));
    parent?.add(b);
    return b;
  };
  const rootB = bone(P3(0, 0, 0));
  const headB = bone(NECK, rootB);
  const tailB = bone(TAIL, headB, NECK);
  const upB = [0, 1].map(i => bone(SHJ[i], rootB));
  const foreB = [0, 1].map(i => bone(ELB[i], upB[i], SHJ[i]));
  const BONES = [rootB, headB, tailB, upB[0], foreB[0], upB[1], foreB[1]];
  let model: THREE.SkinnedMesh | null = null;

  /** Vekter per hjørne: armene følger albue/skulder, hodet og hestehalen følger hodet, resten kroppen. */
  function skin(geo: THREE.BufferGeometry) {
    const pos = geo.attributes.position, n = pos.count;
    const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
    const v = P3(0, 0, 0), c = P3(0, 0, 0), ab = P3(0, 0, 0);
    const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    /** Avstand fra v til stykket a→b, og hvor langt langs (0–1). */
    const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
      ab.copy(b).sub(a);
      const t = clamp(c.copy(v).sub(a).dot(ab) / ab.lengthSq(), 0, 1);
      return { d: v.distanceTo(c.copy(a).addScaledVector(ab, t)), t };
    };
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i);
      const w = [0, 0, 0, 0, 0, 0, 0];
      let armSum = 0;
      for (let s = 0; s < 2; s++) {
        if ((s === 0) !== (v.x < 0)) continue;
        const tip = HAND[s].clone().addScaledVector(HAND[s].clone().sub(ELB[s]).normalize(), 0.3);
        const u = seg(SHJ[s], ELB[s]), f = seg(ELB[s], tip);
        const d = Math.min(u.d, f.d);
        let m = 1 - ss(0.09, 0.13, d);
        m *= ss(0.15, 0.19, Math.abs(v.x));
        if (u.d <= f.d) m *= ss(-0.05, 0.3, u.t);
        if (Math.abs(v.x) > 0.37 && v.y < ELB[s].y) m = 1; // hånda og fingrene henger utenfor skjørtet
        const along = u.d <= f.d ? u.t * UP_LEN : UP_LEN + f.t * FORE_LEN;
        const kf = ss(UP_LEN - 0.03, UP_LEN + 0.03, along);
        w[3 + s * 2] = m * (1 - kf);
        w[4 + s * 2] = m * kf;
        armSum += m;
      }
      const rest = 1 - armSum;
      const tailZone = ss(-0.06, -0.1, v.z) * ss(1.7, 1.76, v.y);
      const headK = Math.max(ss(1.93, 2.0, v.y), tailZone);
      const tailK = tailZone * ss(0.06, 0.22, v.distanceTo(TAIL));
      w[2] = rest * headK * tailK;
      w[1] = rest * headK * (1 - tailK);
      w[0] = rest * (1 - headK);
      const order = w.map((x, k) => [x, k]).sort((a, b) => b[0] - a[0]).slice(0, 4);
      const sum = order.reduce((a, o) => a + o[0], 0) || 1;
      order.forEach((o, k) => { idx[i * 4 + k] = o[1]; wt[i * 4 + k] = o[0] / sum; });
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
  }

  new GLTFLoader().load(`${import.meta.env.BASE_URL}models/pim.glb`, gltf => {
    let src: THREE.Mesh | null = null;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => { if (!src && (o as THREE.Mesh).isMesh) src = o as THREE.Mesh; });
    if (!src) return;
    const s = src as THREE.Mesh;
    const geo = s.geometry.clone().applyMatrix4(s.matrixWorld);
    skin(geo);
    const m = s.material as THREE.MeshStandardMaterial;
    m.roughness = 0.75; m.metalness = 0;
    const mesh = new THREE.SkinnedMesh(geo, m);
    mesh.add(rootB);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(BONES));
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    fig.add(mesh);
    model = mesh;
  });

  /** Skjelettet følger kontrollriggen (kalles etter hver animasjonsramme). */
  const qa = new THREE.Quaternion();
  function syncBones(t: number, sway: number) {
    if (!model) return;
    headB.quaternion.copy(head.quaternion);
    [armL, armR].forEach((a, i) => {
      upB[i].quaternion.copy(a.quaternion).multiply(qa.copy(qUp[i]).invert());
      foreB[i].quaternion.copy(qUp[i]).multiply((a.userData.fore as THREE.Group).quaternion).multiply(qa.copy(qFore[i]).invert());
    });
    // hestehalen svinger litt etter, mer når hun danser eller shaker
    tailB.rotation.set(Math.sin(t * 1.3) * 0.04 + sway * 0.5, 0, Math.sin(t * 1.7) * 0.06 + sway);
  }
  const armL = arm(-1);
  const armR = arm(1);
  armR.rotation.z = 0.62;
  armR.rotation.x = -0.25;
  // køen står på gulvet og holdes i høyre hånd
  const cue = add(new THREE.CylinderGeometry(0.022, 0.042, 2.5, 10), mat('#e8c58a', { roughness: 0.4 }), 0.6, 1.25, 0.16);
  cue.rotation.z = -0.03;
  /** Køen står der høyre hånd er. */
  const cueAt = () => {
    armR.updateMatrix();
    const f = armR.userData.fore as THREE.Group;
    f.updateMatrix();
    const p = P3(0, -FORE_LEN, 0).applyMatrix4(f.matrix).applyMatrix4(armR.matrix);
    cue.position.set(p.x + 0.03, 1.25, p.z + 0.03);
  };
  cueAt();
  add(new THREE.CylinderGeometry(0.024, 0.022, 0.06, 10), mat('#7fd4ff'), 0, 1.27, 0, cue);

  // ---------- Bartenderen: is, flasker, shaker, glass og stråle (bare synlig når hun står i baren) ----------
  // BAR_LIFT = hvor høyt hun står løftet bak disken; glasset skal stå på diskplata (1,725 over gulvet).
  const bar = new THREE.Group();
  bar.visible = false;
  g.add(bar); // står i ro på disken – følger ikke kroppen når hun shaker
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 0.9, roughness: 0.22 });
  const liquidM = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.4 });
  const drinkM = liquidM('#ffb21f'), streamM = liquidM('#ffb21f'), mixM = new THREE.MeshStandardMaterial({ color: '#ff7a1f', roughness: 0.15 }), garnishM = mat('#b6e04a', { roughness: 0.5 });
  const clear = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false });
  const iceM = new THREE.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.8, roughness: 0.1 });
  const COUNTER_Y = 1.725 - BAR_LIFT;
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const tin = new THREE.Group();
  add(new THREE.CylinderGeometry(0.085, 0.062, 0.3, 16), steel, 0, 0, 0, tin);
  const lid = new THREE.Group();
  add(new THREE.CylinderGeometry(0.05, 0.086, 0.1, 16), steel, 0, 0.2, 0, lid);
  add(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 12), steel, 0, 0.28, 0, lid);
  tin.add(lid);
  // to flasker: sprit (rav) og en mindre med farget mikser
  const spirit = new THREE.Group();
  add(lathe([[0.055, -0.2], [0.06, -0.18], [0.06, 0.05], [0.03, 0.14], [0.022, 0.17], [0.022, 0.27]]), mat('#8a4b12', { roughness: 0.15 }), 0, 0, 0, spirit);
  add(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 14, 1, true), mat('#f3ead2', { roughness: 0.8 }), 0, -0.08, 0, spirit);
  const mixer = new THREE.Group();
  add(lathe([[0.045, -0.15], [0.05, -0.13], [0.05, 0.02], [0.024, 0.09], [0.018, 0.11], [0.018, 0.2]]), mixM, 0, 0, 0, mixer);
  add(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), mat('#16161c'), 0, 0.2, 0, mixer);
  const BOTTLES = [
    { g: spirit, rest: V3(0.46, COUNTER_Y + 0.2, 0.72), top: 0.27, q: new THREE.Quaternion() },
    { g: mixer, rest: V3(0.66, COUNTER_Y + 0.15, 0.72), top: 0.2, q: new THREE.Quaternion() },
  ];
  BOTTLES.forEach(b => b.g.position.copy(b.rest));
  // isbøtte med isbiter, og tre biter som faller ned i shakeren
  const BUCKET = V3(-0.62, COUNTER_Y + 0.11, 0.74);
  add(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 16, 1, true), steel, BUCKET.x, BUCKET.y, BUCKET.z, bar);
  for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.07, 0.07, 0.07), iceM, BUCKET.x + Math.cos(k * 1.3) * 0.05, BUCKET.y + 0.1 + (k % 2) * 0.03, BUCKET.z + Math.sin(k * 1.3) * 0.05, bar).rotation.set(k, k * 2, 0);
  const cubes = [0, 1, 2].map(() => { const c = add(new THREE.BoxGeometry(0.06, 0.06, 0.06), iceM, 0, 0, 0, bar); c.visible = false; return c; });
  const stream = add(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), streamM, 0, 0, 0, bar);
  stream.castShadow = false;
  // glasset står midt på disken foran henne
  const GLASS = V3(0.04, COUNTER_Y, 0.84), RIM = 0.34;
  const glass = new THREE.Group();
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16), clear, 0, 0.006, 0, glass);
  add(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), clear, 0, 0.1, 0, glass);
  add(new THREE.ConeGeometry(0.15, 0.15, 24, 1, true).rotateX(Math.PI), clear, 0, 0.275, 0, glass).castShadow = false;
  const drink = add(new THREE.ConeGeometry(0.13, 0.13, 24).rotateX(Math.PI).translate(0, 0.065, 0), drinkM, 0, 0.205, 0, glass);
  const garnish = add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14), garnishM, 0.12, 0.34, 0, glass);
  garnish.rotation.z = Math.PI / 2;
  bar.add(tin, spirit, mixer, glass);

  /** Fire drinker på rundgang: farge i glasset, farge på mikseren, pynt. */
  const ROUNDS = [
    { drink: '#ffb21f', mix: '#ff7a1f', garnish: '#b6e04a' },
    { drink: '#ff6fae', mix: '#e23b5a', garnish: '#ffe14a' },
    { drink: '#6fd0ff', mix: '#2a8cff', garnish: '#ff9a2e' },
    { drink: '#bfe69a', mix: '#4fbf5a', garnish: '#d8f26a' },
  ];
  const SPIRIT_COL = '#f0d9a0';

  const SH = SHJ; // skuldrene
  /** Bartender-posisjonene ble laget for den gamle figuren (skuldre på 1,44); flyttes opp til de nye skuldrene. */
  const DY = SHJ[0].y - 1.44, Y = (y: number) => y + DY;
  const POLE = [V3(-0.75, -0.6, -0.25).normalize(), V3(0.75, -0.6, -0.25).normalize()]; // albuene peker ut og ned
  const DOWN = V3(0, -1, 0), UP = V3(0, 1, 0);
  const hand = [V3(-0.3, Y(0.9), 0.2), V3(0.3, Y(0.9), 0.2)], want = [V3(0, 0, 0), V3(0, 0, 0)];
  const tinPos = V3(0, 0, 0), tinWant = V3(0, 0, 0), tinQ = new THREE.Quaternion(), tinQW = new THREE.Quaternion();
  const tmp = V3(0, 0, 0), tmp2 = V3(0, 0, 0), axis = V3(0, 0, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const SHAKE_AXIS = V3(0.25, 0.5, 0.83).normalize(), POUR_TIN = V3(0, -0.45, 0.9).normalize(), POUR_BOT = V3(-0.82, -0.57, 0).normalize();
  const TIN_REST = V3(-0.3, COUNTER_Y + 0.15, 0.72), TIN_HOLD = V3(-0.1, Y(1.12), 0.58);
  const CYCLE = 15.2;
  let custom: { drink: string; mix: string; garnish: string } | null = null, served: (() => void) | null = null, prevU = 0, asleep = false;
  let dancing = false, danceK = 0, danceBeat = 0;
  let shaking = false, t0 = -1, round = -1, lastBeat = 0, lastDrip = 0, lastCube = -1;
  const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  /** Arm med albue: skulder og albue bøyes så hånda havner i punktet. */
  const reach = (arm: THREE.Group, i: number, target: THREE.Vector3) => {
    tmp.copy(target).sub(SH[i]);
    const len = tmp.length(), L = clamp(len, Math.abs(UP_LEN - FORE_LEN) + 0.05, UP_LEN + FORE_LEN - 0.004);
    tmp.divideScalar(len);
    const a = Math.acos(clamp((UP_LEN * UP_LEN + L * L - FORE_LEN * FORE_LEN) / (2 * UP_LEN * L), -1, 1));
    axis.crossVectors(tmp, POLE[i]).normalize();
    tmp2.copy(tmp).applyAxisAngle(axis, a);                 // overarmen
    arm.quaternion.setFromUnitVectors(DOWN, tmp2);
    tmp2.multiplyScalar(-UP_LEN).addScaledVector(tmp, L).normalize(); // underarmen, fra albue til hånd
    q.setFromUnitVectors(DOWN, tmp2);
    (arm.userData.fore as THREE.Group).quaternion.copy(q2.copy(arm.quaternion).invert()).multiply(q);
  };

  /**
   * Én runde: is i shakeren, sprit, mikser, lokk på, shake over skulderen, skjenke i glasset,
   * pynte, «ta-da» og skyve glasset fram til gjesten.
   */
  function bartend(t: number, dt: number) {
    if (t0 < 0) { t0 = t; lastCube = -1; }
    const u = (t - t0) % CYCLE, n = Math.floor((t - t0) / CYCLE) % ROUNDS.length;
    if (u < prevU && !served) custom = null; // den bestilte drinken er servert – tilbake til rundgangen
    prevU = u;
    const look = custom ?? ROUNDS[n];
    if (n !== round) { round = n; lastCube = -1; }
    drinkM.color.set(look.drink); drinkM.emissive.set(look.drink);
    mixM.color.set(look.mix); garnishM.color.set(look.garnish);
    if (served && u > 13.4) { const f = served; served = null; f(); }
    const [L, R] = want;
    let lidOn = false, held = -1, pour = -1, pourGlass = false, shakeK = 0, lean = 0, lookDown = 0.22;
    tinQW.identity();
    BOTTLES.forEach(b => b.q.identity());
    tinWant.copy(TIN_HOLD);
    L.set(-0.1, Y(1.1), 0.5);
    /** Høyre hånd henter flaske b, heller mellom a og z, og setter den tilbake. */
    const bottlePour = (b: number, a: number, z: number) => {
      const B = BOTTLES[b], tilt = ss(a + 0.6, a + 1.0, u) * (1 - ss(z - 0.75, z - 0.4, u));
      const grab = ss(a, a + 0.35, u) * (1 - ss(z - 0.3, z, u));
      // hånda plasseres slik at flaskemunningen havner rett over åpningen på shakeren
      tmp2.copy(UP).lerp(POUR_BOT, tilt).normalize();
      B.q.setFromUnitVectors(UP, tmp2);
      tmp.set(TIN_HOLD.x + (1 - tilt) * 0.34, TIN_HOLD.y + 0.3 - (1 - tilt) * 0.12, TIN_HOLD.z).addScaledVector(tmp2, -B.top);
      R.copy(B.rest).lerp(tmp, ss(a + 0.3, a + 0.7, u) * (1 - ss(z - 0.45, z - 0.1, u)));
      if (grab > 0.5) held = b;
      if (tilt > 0.97) pour = b;
    };
    if (u < 1.9) {
      // 1: is – høyre hånd til isbøtta, så over shakeren, og tre biter faller oppi
      const k = ss(0.5, 0.95, u);
      R.copy(BUCKET).setY(BUCKET.y + 0.2).lerp(tmp.set(TIN_HOLD.x + 0.02, Y(1.44), TIN_HOLD.z), k);
      for (let c = 0; c < 3; c++) {
        const f = (u - 1.0 - c * 0.2) / 0.28;
        cubes[c].visible = f > 0 && f < 1;
        if (cubes[c].visible) { cubes[c].position.set(TIN_HOLD.x + (c - 1) * 0.02, Y(1.38) - f * f * 0.22, TIN_HOLD.z); cubes[c].rotation.set(f * 4 + c, f * 3, c); }
        if (f >= 1 && lastCube < c) { lastCube = c; clink(); }
      }
    } else if (u < 4.3) bottlePour(0, 1.9, 4.3);       // 2: sprit
    else if (u < 6.3) bottlePour(1, 4.3, 6.3);         // 3: mikser
    else if (u < 7.1) {
      // 4: lokket på
      L.set(-0.1, Y(1.08), 0.5);
      R.set(TIN_HOLD.x, Y(1.42), TIN_HOLD.z);
      lidOn = u > 6.7;
    } else if (u < 10.6) {
      // 5: shake over skulderen – rykk fram og tilbake langs shakeren, med hele kroppen
      shakeK = ss(7.1, 7.7, u) * (1 - ss(10.2, 10.6, u));
      tinWant.set(0.3, Y(1.74), 0.32);
      tinQW.setFromUnitVectors(UP, SHAKE_AXIS);
      L.copy(tinWant).addScaledVector(SHAKE_AXIS, -0.14);
      R.copy(tinWant).addScaledVector(SHAKE_AXIS, 0.2);
      lidOn = true; lookDown = -0.05;
    } else if (u < 13.0) {
      // 6: lokket av, skjenk i glasset
      const tilt = ss(10.9, 11.4, u) * (1 - ss(12.6, 12.95, u));
      tmp.copy(UP).lerp(POUR_TIN, tilt).normalize();
      tinQW.setFromUnitVectors(UP, tmp);
      tinWant.set(GLASS.x, COUNTER_Y + RIM + 0.2, GLASS.z).addScaledVector(tmp, -0.17);
      tinWant.y += (1 - tilt) * 0.05;
      R.copy(tinWant);
      L.set(-0.2, Y(1.05), 0.5);
      lidOn = u < 10.75;
      pourGlass = u > 11.45 && u < 12.55;
      lean = 0.07 * tilt;
    } else {
      // 7: shakeren ned, lime på kanten, «ta-da», og glasset skyves fram til gjesten
      tinWant.copy(TIN_REST);
      const ta = ss(13.5, 13.9, u) * (1 - ss(14.3, 14.6, u));
      R.set(0.3 + ta * 0.3, Y(1.25) + ta * 0.3, 0.55 - ta * 0.2);
      L.set(-0.3 - ta * 0.3, Y(1.05) + ta * 0.5, 0.5 - ta * 0.15);
      if (u < 13.3) R.copy(TIN_REST).setY(TIN_REST.y + 0.12);
      if (u > 14.5) R.set(GLASS.x + 0.05, COUNTER_Y + 0.2, GLASS.z - 0.05 + ss(14.5, 15.0, u) * 0.2);
      lookDown = 0.22 - ta * 0.3;
    }
    const k = 1 - Math.exp(-11 * dt);
    hand[0].lerp(L, k); hand[1].lerp(R, k);
    tinPos.lerp(tinWant, k); tinQ.slerp(tinQW, k);
    // selve shakingen: fire–fem harde rykk i sekundet, litt ujevnt, så den ikke ser mekanisk ut
    const beat = Math.sin(u * 29) * (0.75 + 0.25 * Math.sin(u * 7.3));
    const off = beat * 0.15 * shakeK;
    if (shakeK > 0.4 && beat * lastBeat < 0) rattle(shakeK);
    lastBeat = beat;
    // kroppen er med: vrir seg og gynger i takt når hun shaker, lener seg fram når hun skjenker
    fig.rotation.y = shakeK * (0.3 + beat * 0.05);
    fig.rotation.x = lean;
    fig.position.y = Math.abs(beat) * 0.03 * shakeK;
    fig.updateMatrix();
    tin.position.copy(tinPos).addScaledVector(SHAKE_AXIS, off).applyMatrix4(fig.matrix);
    tin.quaternion.copy(fig.quaternion).multiply(tinQ);
    if (shakeK > 0) tin.quaternion.multiply(q.setFromAxisAngle(tmp2.set(1, 0, 0), beat * 0.12 * shakeK));
    lid.visible = lidOn;
    [armL, armR].forEach((a, i) => reach(a, i, tmp2.copy(hand[i]).addScaledVector(SHAKE_AXIS, off)));
    // flaskene følger høyre hånd mens hun heller, ellers står de på disken
    BOTTLES.forEach((b, i) => {
      if (held === i) b.g.position.copy(hand[1]); else b.g.position.lerp(b.rest, k);
      b.g.quaternion.slerp(b.q, k);
    });
    // strålen: fra flaska ned i shakeren, eller fra shakeren ned i glasset
    stream.visible = pour >= 0 || pourGlass;
    if (pour >= 0) {
      const B = BOTTLES[pour];
      streamM.color.set(pour ? look.mix : SPIRIT_COL); streamM.emissive.copy(streamM.color);
      tmp.set(0, B.top, 0).applyQuaternion(B.g.quaternion).add(B.g.position);
      const bottom = tin.position.y - 0.1;
      stream.position.set(tin.position.x, (tmp.y + bottom) / 2, tin.position.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
      stream.visible = Math.hypot(tmp.x - tin.position.x, tmp.z - tin.position.z) < 0.07; // bare når munningen faktisk er over shakeren
    } else if (pourGlass) {
      streamM.color.set(look.drink); streamM.emissive.copy(streamM.color);
      tmp.set(0, 0.15, 0).applyQuaternion(tin.quaternion).add(tin.position);
      const bottom = COUNTER_Y + 0.21;
      stream.position.set(GLASS.x, (tmp.y + bottom) / 2, GLASS.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
    }
    if (stream.visible && t - lastDrip > 0.11) { lastDrip = t; trickle(); }
    // glasset fylles, pyntes, skyves fram og byttes til neste runde
    drink.scale.setScalar(Math.max(0.001, ss(11.5, 12.55, u)));
    garnish.visible = u > 13.35;
    const swap = u > CYCLE - 0.2 ? 1 - (CYCLE - u) / 0.2 : u < 0.3 ? 1 - u / 0.3 : 0;
    glass.scale.setScalar(Math.max(0.001, 1 - swap));
    glass.position.copy(GLASS).setZ(GLASS.z + ss(14.5, 15.0, u) * 0.3);
    head.rotation.x = lookDown;
    head.rotation.z = shakeK * 0.12 + Math.sin(t * 1.3) * 0.04;
  }

  // Glorien («uskyldig»)
  const halo = add(new THREE.TorusGeometry(0.3, 0.035, 10, 40), new THREE.MeshStandardMaterial({ color: '#ffe55c', emissive: '#ffd21f', emissiveIntensity: 1.6, roughness: 0.3 }), 0, 2.7, 0);
  halo.rotation.x = Math.PI / 2 - 0.18;
  halo.castShadow = false;
  halo.scale.setScalar(0.001);

  let haloOn = false, haloT = 0, waveUntil = 0;

  return {
    group: g,
    headTop: new THREE.Vector3(0, 2.95, 0),
    setHalo(on: boolean) { haloOn = on; },
    /** Vipp hodet litt bakover når kameraet står høyere enn henne. */
    lookUp(a: number) { head.rotation.x = -a; },
    wave(t: number, seconds = 2.4) { waveUntil = t + seconds; },
    /** Lag akkurat denne drinken nå; done kalles når den står ferdig pyntet. */
    order(look: { drink: string; mix: string; garnish: string }, done: () => void) { custom = look; served = done; t0 = -1; prevU = 0; lastCube = -1; cubes.forEach(c => (c.visible = false)); },
    /** Stengt: hun står og sover. */
    setSleep(on: boolean) { asleep = on; },
    /** Danser litt i takt (b = hvor hardt bassen slår, 0–1). */
    setDance(on: boolean, b: number) { dancing = on; danceBeat += (b - danceBeat) * 0.35; },
    /** I baren: køen bort, bartenderutstyret fram. */
    setShaking(on: boolean) {
      shaking = on;
      bar.visible = on;
      cue.visible = !on;
      t0 = -1; round = -1;
      for (const a of [armL, armR]) { a.scale.set(1, 1, 1); (a.userData.fore as THREE.Group).quaternion.identity(); }
      if (!on) {
        armR.rotation.set(-0.25, 0, 0.62); armL.rotation.set(0, 0, -0.28);
        cueAt();
        fig.rotation.set(0, 0, 0);
      } else {
        hand[0].set(-0.3, Y(0.9), 0.2); hand[1].set(0.3, Y(0.9), 0.2);
        tinPos.copy(TIN_REST); tinQ.identity();
        BOTTLES.forEach(b => { b.g.position.copy(b.rest); b.g.quaternion.identity(); });
        cubes.forEach(c => (c.visible = false));
      }
    },
    update(t: number, dt: number) {
      if (shaking) {
        bartend(t, dt);
        setEyes((t % 3.7) < 0.13 ? 1 : 0);
        syncBones(t, fig.rotation.y * 0.25);
        return;
      }
      fig.position.y = Math.abs(Math.sin(t * 2.1)) * 0.025;
      head.rotation.z = Math.sin(t * 1.3) * 0.07;
      danceK += ((dancing && !asleep ? 1 : 0) - danceK) * (1 - Math.exp(-4 * dt));
      if (danceK > 0.01) { // musikken er på: hun vugger med
        fig.position.y = danceK * (0.02 + danceBeat * 0.07) + (1 - danceK) * fig.position.y;
        fig.rotation.z = Math.sin(t * 3.4) * 0.07 * danceK;
        head.rotation.z = Math.sin(t * 3.4 + 0.6) * 0.16 * danceK;
      } else fig.rotation.z = 0;
      setEyes((t % 3.7) < 0.13 ? 1 : 0);
      if (asleep) {
        setEyes(0.97);
        head.rotation.z = 0.3 + Math.sin(t * 0.9) * 0.04;
        head.rotation.x = 0.28 + Math.sin(t * 0.9) * 0.05;
        fig.position.y = Math.sin(t * 0.9) * 0.012;
      }
      const waving = !asleep && t < waveUntil;
      const target = waving ? -2.55 + Math.sin(t * 9) * 0.3 : -0.28 - danceK * (0.9 + Math.sin(t * 6.8) * 0.45);
      armL.rotation.z += (target - armL.rotation.z) * (1 - Math.exp(-10 * dt));
      haloT = clamp(haloT + (haloOn ? dt : -dt) * 2.2, 0, 1);
      halo.scale.setScalar(Math.max(0.001, easeOutBack(haloT)));
      halo.position.y = 2.7 + Math.sin(t * 2.6) * 0.04;
      syncBones(t, danceK * Math.sin(t * 3.4 + 1) * 0.14);
    },
  };
}
