import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';
import { rattle, clink, trickle } from './sound';

/**
 * Pim som animasjonsfigur (Pixar-aktig: store øyne med øyelokk, myk hud, hår i lokker). Stilisert etter
 * bilder Fredrik sendte (05.12.2026): langt mørkt hår, to fletter, rosa topp og hvitt skjørt. Ikke et portrett. Høyde ca. 2,6 enheter (≈ 1,6 m).
 */
export function buildPim(BAR_LIFT = 0.95) {
  const g = new THREE.Group();
  const fig = new THREE.Group();
  g.add(fig);
  // ---- Materialer: myk hud med varm glans i kantene og silkeaktig hår (Pixar-aktig) ----
  const phys = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, ...o });
  const skin = phys('#f1c19c', { roughness: 0.5, sheen: 0.8, sheenColor: new THREE.Color('#ffae92'), sheenRoughness: 0.5 });
  const dress = phys('#ffaec6', { roughness: 0.75, sheen: 0.9, sheenColor: new THREE.Color('#ffe3ee'), sheenRoughness: 0.45 });
  const white = phys('#fffaf4', { roughness: 0.8, sheen: 0.6, sheenColor: new THREE.Color('#ffffff') });
  const hair = phys('#2a1912', { roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.3, sheen: 0.7, sheenColor: new THREE.Color('#8a5f4c'), sheenRoughness: 0.35 });
  const dark = phys('#24140e', { roughness: 0.5 });
  const tie = phys('#ff5fa8', { roughness: 0.45, clearcoat: 0.6 });
  const shoe = phys('#ff7fa8', { roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = fig) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const face = (m: THREE.Mesh) => { m.castShadow = false; return m; };
  /** Bøyd, avsmalnende lokk langs punktene, tykkelse r0 → r1 (hårlokker, øyenbryn, dusker). */
  const strand = (pts: number[][], r0: number, r1: number, m: THREE.Material, parent: THREE.Object3D) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    const TS = 20, RS = 10;
    const geo = new THREE.TubeGeometry(curve, TS, 1, RS, false);
    const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= TS; i++) {
      const k = i / TS;
      curve.getPointAt(k, c);
      const r = THREE.MathUtils.lerp(r0, r1, Math.pow(k, 1.4));
      for (let j = 0; j <= RS; j++) {
        const n = i * (RS + 1) + j;
        v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(r).add(c);
        pos.setXYZ(n, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // ---- Bein og sko (ballerinasko med hvit sokkekant) ----
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.08, 0.5, 8, 16), skin, s * 0.13, 0.43, 0);
    add(new THREE.TorusGeometry(0.075, 0.018, 8, 20), white, s * 0.13, 0.17, 0).rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(0.13, 20, 14), shoe, s * 0.13, 0.08, 0.05).scale.set(0.85, 0.55, 1.45);
  }

  // ---- Rosa topp med Peter Pan-krage, hvitt skjørt med folder ----
  const V = (a: number[][]) => a.map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(V([[0, 1.53], [0.12, 1.53], [0.21, 1.5], [0.26, 1.42], [0.28, 1.3], [0.28, 1.2], [0.26, 1.1], [0.27, 1.03], [0, 1.03]]), 40), dress, 0, 0, 0);
  {
    const geo = new THREE.LatheGeometry(V([[0, 1.1], [0.27, 1.1], [0.295, 1.06], [0.36, 0.93], [0.45, 0.77], [0.52, 0.65], [0.5, 0.61], [0, 0.61]]), 72);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
      if (r < 0.01) continue;
      const k = clamp((1.06 - y) / 0.42, 0, 1), f = 1 + 0.055 * k * Math.sin(Math.atan2(z, x) * 14);
      p.setX(i, x * f); p.setZ(i, z * f);
    }
    geo.computeVertexNormals();
    add(geo, white, 0, 0, 0);
  }
  add(new THREE.TorusGeometry(0.278, 0.022, 10, 40), dress, 0, 1.085, 0).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const collar = add(new THREE.SphereGeometry(0.1, 20, 12), white, s * 0.075, 1.51, 0.1);
    collar.scale.set(1.05, 0.3, 0.85);
    collar.rotation.z = -s * 0.28;
  }
  add(new THREE.CylinderGeometry(0.072, 0.085, 0.17, 20), skin, 0, 1.58, 0);

  // ---- Hode: stor hjerneskalle, myke kinn, liten hake ----
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0);
  fig.add(head);
  {
    const geo = new THREE.SphereGeometry(0.44, 48, 36);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const y = v.y / 0.44;
      if (y < 0) { const k = y * y; v.x *= 1 - 0.24 * k; v.z *= 1 - 0.06 * k; v.y *= 1 - 0.12 * Math.sqrt(k); }
      const cheek = Math.exp(-((y + 0.28) ** 2) / 0.04) * Math.max(0, v.z / 0.44);
      v.x *= 1 + 0.045 * cheek;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    add(geo, skin, 0, 0, 0, head).scale.set(1, 0.96, 0.95);
  }
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.07, 14, 10), skin, s * 0.42, -0.05, 0, head).scale.set(0.45, 1, 0.8);
  face(add(new THREE.SphereGeometry(0.036, 16, 12), skin, 0, -0.085, 0.405, head)).scale.set(1.15, 0.8, 0.9);

  // øyne: hvite, brun iris, pupill, to glimt og et øyelokk som blunker
  const irisM = phys('#5b3420', { roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const scleraM = phys('#fbfaf7', { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 });
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const ER = 0.09, ES = [0.85, 1.05, 0.62];
  const lids: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(s * 0.155, -0.02, 0.35);
    e.rotation.y = s * 0.12;
    head.add(e);
    face(add(new THREE.SphereGeometry(ER, 28, 20), scleraM, 0, 0, 0, e)).scale.set(ES[0], ES[1], ES[2]);
    face(add(new THREE.SphereGeometry(0.052, 24, 16), irisM, -s * 0.004, -0.004, 0.046, e)).scale.set(1, 1.05, 0.25);
    face(add(new THREE.SphereGeometry(0.027, 16, 12), dark, -s * 0.004, -0.004, 0.051, e)).scale.set(1, 1.05, 0.3);
    face(add(new THREE.SphereGeometry(0.013, 10, 8), shine, 0.016, 0.02, 0.057, e)).scale.z = 0.3;
    face(add(new THREE.SphereGeometry(0.007, 8, 6), shine, -0.014, -0.022, 0.055, e)).scale.z = 0.3;
    const pivot = new THREE.Group();
    pivot.scale.set(ES[0] * 1.08, ES[1] * 1.08, ES[2] * 1.22);
    e.add(pivot);
    const eyelid = new THREE.Group();
    pivot.add(eyelid);
    face(add(new THREE.SphereGeometry(ER, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, 0, 0, eyelid));
    face(add(new THREE.TorusGeometry(ER, 0.009, 6, 28, Math.PI), dark, 0, 0, 0, eyelid)).rotation.x = Math.PI / 2;
    // vipper: tre små buer i ytre krok
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * (s > 0 ? 0.12 + i * 0.1 : 0.88 - i * 0.1);
      const l = face(add(new THREE.ConeGeometry(0.008, 0.04, 6), dark, Math.cos(a) * ER * 1.02, 0.012, Math.sin(a) * ER * 1.02, eyelid));
      l.rotation.set(0.6, 0, -s * (0.9 + i * 0.25));
    }
    lids.push(eyelid);
    // øyenbryn
    strand([[0, 0, 0], [s * 0.05, 0.016, -0.004], [s * 0.1, 0.004, -0.018]], 0.013, 0.006, dark, head).position.set(s * 0.09, 0.125, 0.39);
  }
  const setEyes = (closed: number) => lids.forEach(l => (l.rotation.x = THREE.MathUtils.lerp(-0.45, 1.62, closed)));
  setEyes(0);

  // munn: åpent smil med tenner og tunge
  {
    const m = new THREE.Group();
    m.position.set(0, -0.175, 0.392);
    m.rotation.x = -0.2;
    head.add(m);
    const outline = new THREE.Shape();
    outline.moveTo(-0.075, 0); outline.quadraticCurveTo(0, 0.014, 0.075, 0); outline.quadraticCurveTo(0, -0.115, -0.075, 0);
    face(add(new THREE.ShapeGeometry(outline, 16), phys('#6e1f2d', { roughness: 0.7 }), 0, 0, 0, m));
    const teeth = new THREE.Shape();
    teeth.moveTo(-0.062, -0.002); teeth.quadraticCurveTo(0, 0.01, 0.062, -0.002); teeth.lineTo(0.052, -0.02); teeth.quadraticCurveTo(0, -0.014, -0.052, -0.02);
    face(add(new THREE.ShapeGeometry(teeth, 12), white, 0, 0, 0.002, m));
    face(add(new THREE.CircleGeometry(0.03, 16), phys('#ff7d8e', { roughness: 0.5 }), 0, -0.04, 0.002, m)).scale.set(1.2, 0.55, 1);
    strand([[-0.078, 0.002, 0], [-0.04, -0.045, 0.002], [0, -0.06, 0.003], [0.04, -0.045, 0.002], [0.078, 0.002, 0]], 0.009, 0.006, phys('#d9677e', { roughness: 0.4 }), m);
  }
  // rosa kinn (myk sminke-glød)
  {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g2 = c.getContext('2d')!;
    const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,120,140,0.55)'); grd.addColorStop(1, 'rgba(255,120,140,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
    const blush = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    for (const s of [-1, 1]) {
      const b = face(add(new THREE.CircleGeometry(0.085, 20), blush, s * 0.25, -0.13, 0.338, head));
      b.rotation.y = s * 0.62;
      b.scale.y = 0.7;
    }
  }

  // ---- Hår: kalott, midtskill med lokker som rammer inn ansiktet, langt hår bak og to fletter ----
  add(new THREE.SphereGeometry(0.468, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 0.02, -0.03, head).rotation.x = -0.7;
  for (const s of [-1, 1]) {
    // lokkene ligger tett inntil hodet (radius ≈ 0.47) og faller rett ned fra der hodet er bredest
    const on = (x: number, y: number, z: number, r = 0.465) => { const l = Math.hypot(x, y, z); return [x / l * r, y / l * r, z / l * r]; };
    for (let i = 0; i < 5; i++) {
      const b = i * 0.09;
      strand([
        on(s * 0.02, 1, 0.42 - b),
        on(s * (0.45 + b * 0.5), 0.8, 0.75 - b * 1.6),
        on(s * 0.9, 0.3, 0.6 - b * 1.8, 0.47),
        [s * (0.455 - b * 0.03), -0.14, 0.2 - b * 1.1],
        [s * (0.44 - b * 0.03), -0.4, 0.13 - b * 1.1],
      ], 0.052 - i * 0.003, 0.02, hair, head);
    }
  }
  for (let a = 110; a <= 250; a += 20) {
    const r = (a * Math.PI) / 180, sx = Math.sin(r), cz = Math.cos(r);
    strand([[sx * 0.1, 0.44, cz * 0.1], [sx * 0.46, 0.12, cz * 0.46], [sx * 0.46, -0.42, cz * 0.44]], 0.08, 0.045, hair, head);
  }
  for (let i = 0; i < 7; i++) {
    const x = -0.27 + i * 0.09;
    strand([[x * 0.8, 2.15, -0.3], [x * 1.05, 1.75, -0.41], [x * 1.1, 1.4, -0.36], [x, 1.14, -0.33 - Math.abs(x) * 0.05]], 0.095, 0.03, hair, fig);
  }
  for (const s of [-1, 1]) {
    const P = (k: number) => new THREE.Vector3(s * (0.38 - 0.13 * k), 1.82 - 0.72 * k, 0.06 + 0.17 * Math.sin(k * 2.2));
    const N = 12;
    for (let n = 0; n < N; n++) {
      const k = n / (N - 1), p = P(k), side = n % 2 ? 1 : -1;
      const lobe = add(new THREE.SphereGeometry(0.068 - 0.022 * k, 16, 12), hair, p.x + side * 0.02, p.y, p.z);
      lobe.scale.set(1, 1.3, 0.85);
      lobe.rotation.z = side * 0.55;
    }
    const end = P(1);
    add(new THREE.SphereGeometry(0.045, 14, 10), tie, end.x, end.y - 0.06, end.z).scale.set(1.2, 0.8, 1.2);
    strand([[end.x, end.y - 0.07, end.z], [end.x + s * 0.01, end.y - 0.14, end.z + 0.01], [end.x + s * 0.03, end.y - 0.22, end.z]], 0.045, 0.012, hair, fig);
  }
  // blomst i håret
  const flower = new THREE.Group();
  flower.position.set(0.33, 0.3, 0.24);
  flower.rotation.set(-0.5, 0.5, 0);
  head.add(flower);
  const petal = phys('#ff8fc0', { roughness: 0.55, sheen: 1, sheenColor: new THREE.Color('#ffd6e8') });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pm = add(new THREE.SphereGeometry(0.055, 14, 10), petal, Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0, flower);
    pm.scale.set(1, 0.7, 0.35);
    pm.rotation.z = a;
  }
  add(new THREE.SphereGeometry(0.04, 12, 10), phys('#ffd23f', { roughness: 0.4 }), 0, 0, 0.025, flower);

  // ---- Armer: puffermer, overarm, albue, underarm og hånd med tommel ----
  const UPPER = 0.29;
  const arm = (s: number) => {
    const a = new THREE.Group();
    a.position.set(s * 0.25, 1.44, 0);
    fig.add(a);
    add(new THREE.SphereGeometry(0.115, 18, 14), dress, 0, -0.01, 0, a).scale.set(1, 0.92, 1);
    add(new THREE.TorusGeometry(0.083, 0.016, 8, 20), white, 0, -0.085, 0, a).rotation.x = Math.PI / 2;
    add(new THREE.CapsuleGeometry(0.055, 0.2, 8, 16), skin, 0, -0.16, 0, a);
    const fore = new THREE.Group();
    fore.position.y = -UPPER;
    a.add(fore);
    add(new THREE.SphereGeometry(0.056, 14, 10), skin, 0, 0, 0, fore);
    add(new THREE.CapsuleGeometry(0.05, 0.2, 8, 16), skin, 0, -0.15, 0, fore);
    add(new THREE.SphereGeometry(0.066, 16, 12), skin, 0, -UPPER - 0.01, 0, fore).scale.set(0.9, 1.12, 0.65);
    const thumb = add(new THREE.CapsuleGeometry(0.02, 0.04, 4, 8), skin, -s * 0.045, -UPPER + 0.005, 0.02, fore);
    thumb.rotation.z = -s * 0.6;
    a.userData.fore = fore;
    return a;
  };
  const armL = arm(-1);
  const armR = arm(1);
  armR.rotation.z = 0.62;
  armR.rotation.x = -0.25;
  // køen står på gulvet og holdes i høyre hånd
  const cue = add(new THREE.CylinderGeometry(0.022, 0.042, 2.5, 10), mat('#e8c58a', { roughness: 0.4 }), 0.6, 1.25, 0.16);
  cue.rotation.z = -0.03;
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

  const SH = [V3(-0.25, 1.44, 0), V3(0.25, 1.44, 0)]; // skuldre: venstre, høyre
  const POLE = [V3(-0.75, -0.6, -0.25).normalize(), V3(0.75, -0.6, -0.25).normalize()]; // albuene peker ut og ned
  const DOWN = V3(0, -1, 0), UP = V3(0, 1, 0);
  const hand = [V3(-0.3, 0.9, 0.2), V3(0.3, 0.9, 0.2)], want = [V3(0, 0, 0), V3(0, 0, 0)];
  const tinPos = V3(0, 0, 0), tinWant = V3(0, 0, 0), tinQ = new THREE.Quaternion(), tinQW = new THREE.Quaternion();
  const tmp = V3(0, 0, 0), tmp2 = V3(0, 0, 0), axis = V3(0, 0, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  const SHAKE_AXIS = V3(0.25, 0.5, 0.83).normalize(), POUR_TIN = V3(0, -0.45, 0.9).normalize(), POUR_BOT = V3(-0.82, -0.57, 0).normalize();
  const TIN_REST = V3(-0.3, COUNTER_Y + 0.15, 0.72), TIN_HOLD = V3(-0.1, 1.12, 0.58);
  const CYCLE = 15.2;
  let custom: { drink: string; mix: string; garnish: string } | null = null, served: (() => void) | null = null, prevU = 0, asleep = false;
  let dancing = false, danceK = 0, danceBeat = 0;
  let shaking = false, t0 = -1, round = -1, lastBeat = 0, lastDrip = 0, lastCube = -1;
  const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  /** Arm med albue: skulder og albue bøyes så hånda havner i punktet. */
  const reach = (arm: THREE.Group, i: number, target: THREE.Vector3) => {
    tmp.copy(target).sub(SH[i]);
    const len = tmp.length(), L = clamp(len, 0.14, UPPER * 2 - 0.004);
    tmp.divideScalar(len);
    const a = Math.acos(L / (UPPER * 2));
    axis.crossVectors(tmp, POLE[i]).normalize();
    tmp2.copy(tmp).applyAxisAngle(axis, a);                 // overarmen
    arm.quaternion.setFromUnitVectors(DOWN, tmp2);
    tmp2.multiplyScalar(-UPPER).addScaledVector(tmp, L).normalize(); // underarmen, fra albue til hånd
    q.setFromUnitVectors(DOWN, tmp2);
    (arm.userData.fore as THREE.Group).quaternion.copy(q2.copy(arm.quaternion).invert()).multiply(q);
    arm.scale.set(1, clamp(len / (UPPER * 2), 1, 1.18), 1);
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
    L.set(-0.1, 1.1, 0.5);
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
      R.copy(BUCKET).setY(BUCKET.y + 0.2).lerp(tmp.set(TIN_HOLD.x + 0.02, 1.44, TIN_HOLD.z), k);
      for (let c = 0; c < 3; c++) {
        const f = (u - 1.0 - c * 0.2) / 0.28;
        cubes[c].visible = f > 0 && f < 1;
        if (cubes[c].visible) { cubes[c].position.set(TIN_HOLD.x + (c - 1) * 0.02, 1.38 - f * f * 0.22, TIN_HOLD.z); cubes[c].rotation.set(f * 4 + c, f * 3, c); }
        if (f >= 1 && lastCube < c) { lastCube = c; clink(); }
      }
    } else if (u < 4.3) bottlePour(0, 1.9, 4.3);       // 2: sprit
    else if (u < 6.3) bottlePour(1, 4.3, 6.3);         // 3: mikser
    else if (u < 7.1) {
      // 4: lokket på
      L.set(-0.1, 1.08, 0.5);
      R.set(TIN_HOLD.x, 1.42, TIN_HOLD.z);
      lidOn = u > 6.7;
    } else if (u < 10.6) {
      // 5: shake over skulderen – rykk fram og tilbake langs shakeren, med hele kroppen
      shakeK = ss(7.1, 7.7, u) * (1 - ss(10.2, 10.6, u));
      tinWant.set(0.3, 1.74, 0.32);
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
      L.set(-0.2, 1.05, 0.5);
      lidOn = u < 10.75;
      pourGlass = u > 11.45 && u < 12.55;
      lean = 0.07 * tilt;
    } else {
      // 7: shakeren ned, lime på kanten, «ta-da», og glasset skyves fram til gjesten
      tinWant.copy(TIN_REST);
      const ta = ss(13.5, 13.9, u) * (1 - ss(14.3, 14.6, u));
      R.set(0.3 + ta * 0.3, 1.25 + ta * 0.3, 0.55 - ta * 0.2);
      L.set(-0.3 - ta * 0.3, 1.05 + ta * 0.5, 0.5 - ta * 0.15);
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
  const halo = add(new THREE.TorusGeometry(0.3, 0.035, 10, 40), new THREE.MeshStandardMaterial({ color: '#ffe55c', emissive: '#ffd21f', emissiveIntensity: 1.6, roughness: 0.3 }), 0, 2.86, 0);
  halo.rotation.x = Math.PI / 2 - 0.18;
  halo.castShadow = false;
  halo.scale.setScalar(0.001);

  let haloOn = false, haloT = 0, waveUntil = 0;

  return {
    group: g,
    headTop: new THREE.Vector3(0, 3.12, 0),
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
        fig.rotation.set(0, 0, 0);
      } else {
        hand[0].set(-0.3, 0.9, 0.2); hand[1].set(0.3, 0.9, 0.2);
        tinPos.copy(TIN_REST); tinQ.identity();
        BOTTLES.forEach(b => { b.g.position.copy(b.rest); b.g.quaternion.identity(); });
        cubes.forEach(c => (c.visible = false));
      }
    },
    update(t: number, dt: number) {
      if (shaking) {
        bartend(t, dt);
        setEyes((t % 3.7) < 0.13 ? 1 : 0);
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
      halo.position.y = 2.86 + Math.sin(t * 2.6) * 0.04;
    },
  };
}
