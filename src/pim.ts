import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';

/**
 * Pim som tegnefilmfigur. Stilisert etter bilder Fredrik sendte (05.12.2026): langt mørkt hår,
 * to fletter, rosa topp og hvitt skjørt. Ikke et portrett. Høyde ca. 2,6 enheter (≈ 1,6 m).
 */
export function buildPim(BAR_LIFT = 0.95) {
  const g = new THREE.Group();
  const fig = new THREE.Group();
  g.add(fig);
  const skin = mat('#f3c9a5', { roughness: 0.6 });
  const dress = mat('#ffb3c7', { roughness: 0.6 });
  const white = mat('#fffaf4', { roughness: 0.65 });
  const trim = mat('#fff3df', { roughness: 0.7 });
  const hair = mat('#2b1b15', { roughness: 0.35 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = fig) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // bein og sko
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.085, 0.5, 6, 10), skin, s * 0.15, 0.42, 0);
    add(new THREE.SphereGeometry(0.14, 14, 10), trim, s * 0.15, 0.09, 0.05).scale.set(0.95, 0.62, 1.5);
  }
  // rosa topp med hvit krage, og hvitt skjørt
  const V = (a: number[][]) => a.map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(V([[0.0, 1.52], [0.2, 1.5], [0.27, 1.3], [0.3, 1.1], [0.3, 1.02], [0, 1.02]]), 28), dress, 0, 0, 0);
  add(new THREE.LatheGeometry(V([[0, 1.1], [0.305, 1.1], [0.32, 1.04], [0.42, 0.82], [0.5, 0.66], [0.47, 0.62], [0, 0.62]]), 28), white, 0, 0, 0);
  add(new THREE.TorusGeometry(0.12, 0.04, 8, 20), white, 0, 1.5, 0.01).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 12), skin, 0, 1.57, 0);

  // hode
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0);
  fig.add(head);
  add(new THREE.SphereGeometry(0.44, 36, 28), skin, 0, 0, 0, head).scale.set(1, 0.95, 0.94);
  // hår: bakhode, midtskill med sveip til sidene, langt hår nedover ryggen og to fletter foran skuldrene
  const backHair = add(new THREE.SphereGeometry(0.475, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, 0, 0.02, -0.04, head);
  backHair.rotation.x = -0.62;
  for (const s of [-1, 1]) {
    const sweep = add(new THREE.SphereGeometry(0.462, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.27), hair, s * 0.012, 0.018, 0.0, head);
    sweep.rotation.set(0.22, 0, -s * 0.5);
    const lock = add(new THREE.SphereGeometry(0.15, 14, 12), hair, s * 0.41, -0.1, 0.03, head);
    lock.scale.set(0.5, 1.7, 0.95);
  }
  const long = add(new THREE.CapsuleGeometry(0.3, 0.5, 6, 16), hair, 0, 1.62, -0.2);
  long.scale.set(1, 1, 0.5);
  const tie = mat('#ff5fa8', { roughness: 0.6 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const k = i / 6;
      add(new THREE.SphereGeometry(0.075 - k * 0.018, 12, 10), hair, s * (0.4 - k * 0.14), 1.72 - k * 0.6, 0.1 + Math.sin(k * 2.6) * 0.13).scale.set(1, 1.15, 0.9);
    }
    add(new THREE.SphereGeometry(0.05, 10, 8), tie, s * 0.26, 1.07, 0.2);
    add(new THREE.ConeGeometry(0.05, 0.13, 10), hair, s * 0.26, 0.99, 0.2).rotation.x = Math.PI;
  }
  const flower = new THREE.Group();
  flower.position.set(0.33, 0.3, 0.22);
  flower.rotation.set(-0.5, 0.5, 0);
  head.add(flower);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(new THREE.SphereGeometry(0.06, 10, 8), mat('#ff8fc0', { roughness: 0.6 }), Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0, flower).scale.z = 0.5;
  }
  add(new THREE.SphereGeometry(0.045, 10, 8), mat('#ffd23f'), 0, 0, 0.03, flower);

  // ansikt: store øyne med glimt, kinn, smil
  const eyes = [-1, 1].map(s => {
    const e = new THREE.Group();
    e.position.set(s * 0.165, -0.035, 0.375);
    head.add(e);
    const ball = add(new THREE.SphereGeometry(0.068, 16, 14), mat('#1b120d', { roughness: 0.15 }), 0, 0, 0, e);
    ball.scale.set(0.92, 1.22, 0.55);
    ball.castShadow = false;
    const glint = add(new THREE.SphereGeometry(0.02, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.02, 0.035, 0.036, e);
    glint.castShadow = false;
    // vipper
    const lash = add(new THREE.TorusGeometry(0.07, 0.011, 6, 14, Math.PI * 0.8), mat('#1b120d'), 0, 0.012, 0.012, e);
    lash.rotation.z = Math.PI * 0.1;
    lash.castShadow = false;
    return e;
  });
  for (const s of [-1, 1]) {
    const cheek = add(new THREE.SphereGeometry(0.075, 12, 10), mat('#ff9aa8', { roughness: 0.9 }), s * 0.27, -0.14, 0.325, head);
    cheek.scale.set(1, 0.62, 0.35);
    cheek.castShadow = false;
  }
  const smile = add(new THREE.TorusGeometry(0.085, 0.017, 8, 20, Math.PI * 0.9), mat('#b0387a'), 0, -0.135, 0.395, head);
  smile.rotation.z = Math.PI * 1.05;
  smile.castShadow = false;
  add(new THREE.SphereGeometry(0.022, 8, 8), mat('#e8b08c'), 0, -0.07, 0.42, head).castShadow = false;

  // armer: korte ermer, underarm og hånd
  const arm = (s: number) => {
    const a = new THREE.Group();
    a.position.set(s * 0.25, 1.44, 0);
    fig.add(a);
    add(new THREE.SphereGeometry(0.11, 12, 10), dress, 0, 0, 0, a);
    add(new THREE.CapsuleGeometry(0.058, 0.44, 6, 10), skin, 0, -0.3, 0, a);
    add(new THREE.SphereGeometry(0.075, 12, 10), skin, 0, -0.58, 0, a);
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

  // ---------- Bartenderen: flaske, shaker, glass og stråle (bare synlig når hun står i baren) ----------
  // BAR_LIFT = hvor høyt hun står løftet bak disken; glasset skal stå på diskplata (1,725 over gulvet).
  const bar = new THREE.Group();
  bar.visible = false;
  fig.add(bar);
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 0.9, roughness: 0.22 });
  const juice = new THREE.MeshStandardMaterial({ color: '#ffb21f', roughness: 0.2, emissive: '#ffb21f', emissiveIntensity: 0.4 });
  const clear = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false });
  const COUNTER_Y = 1.725 - BAR_LIFT;
  const tin = new THREE.Group();
  add(new THREE.CylinderGeometry(0.085, 0.062, 0.3, 16), steel, 0, 0, 0, tin);
  const lid = new THREE.Group();
  add(new THREE.CylinderGeometry(0.05, 0.086, 0.1, 16), steel, 0, 0.2, 0, lid);
  add(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 12), steel, 0, 0.28, 0, lid);
  tin.add(lid);
  const bottle = new THREE.Group();
  add(new THREE.LatheGeometry([[0.055, -0.2], [0.06, -0.18], [0.06, 0.05], [0.03, 0.14], [0.022, 0.17], [0.022, 0.27]].map(([r, y]) => new THREE.Vector2(r, y)), 14), mat('#8a4b12', { roughness: 0.15 }), 0, 0, 0, bottle);
  add(new THREE.CylinderGeometry(0.062, 0.062, 0.12, 14, 1, true), mat('#f3ead2', { roughness: 0.8 }), 0, -0.08, 0, bottle);
  const stream = add(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), juice, 0, 0, 0, bar);
  stream.castShadow = false;
  // glasset står på disken foran henne
  const GLASS = new THREE.Vector3(0.04, COUNTER_Y, 0.84), RIM = 0.34;
  const glass = new THREE.Group();
  glass.position.copy(GLASS);
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16), clear, 0, 0.006, 0, glass);
  add(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), clear, 0, 0.1, 0, glass);
  add(new THREE.ConeGeometry(0.15, 0.15, 24, 1, true).rotateX(Math.PI), clear, 0, 0.275, 0, glass).castShadow = false;
  const drink = add(new THREE.ConeGeometry(0.13, 0.13, 24).rotateX(Math.PI).translate(0, 0.065, 0), juice, 0, 0.205, 0, glass);
  const garnish = add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14), mat('#b6e04a', { roughness: 0.5 }), 0.12, 0.34, 0, glass);
  garnish.rotation.z = Math.PI / 2;
  bar.add(tin, bottle, glass);

  const SH = [new THREE.Vector3(-0.25, 1.44, 0), new THREE.Vector3(0.25, 1.44, 0)]; // skuldre: venstre, høyre
  const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
  const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const hand = [V3(-0.3, 0.9, 0.2), V3(0.3, 0.9, 0.2)], want = [V3(0, 0, 0), V3(0, 0, 0)];
  const tinPos = V3(-0.35, COUNTER_Y + 0.15, 0.6), tinWant = V3(0, 0, 0), tinQ = new THREE.Quaternion(), tinQW = new THREE.Quaternion();
  const botQ = new THREE.Quaternion(), botQW = new THREE.Quaternion();
  const tmp = V3(0, 0, 0), tmp2 = V3(0, 0, 0), q = new THREE.Quaternion();
  const SHAKE_AXIS = V3(0.25, 0.5, 0.83).normalize(), POUR_TIN = V3(0, -0.45, 0.9).normalize(), POUR_BOT = V3(-0.82, -0.57, 0).normalize();
  const TIN_REST = V3(-0.42, COUNTER_Y + 0.15, 0.7), BOT_REST = V3(0.5, COUNTER_Y + 0.2, 0.7);
  const CYCLE = 12.4;
  let shaking = false, t0 = -1;
  const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  /** Setter armen så hånda havner i punktet (armen strekker seg litt, som i en tegnefilm). */
  const reach = (arm: THREE.Group, i: number) => {
    tmp.copy(hand[i]).sub(SH[i]);
    const len = tmp.length();
    arm.quaternion.setFromUnitVectors(DOWN, tmp.divideScalar(len));
    arm.scale.set(1, clamp(len / 0.58, 0.55, 1.3), 1);
  };

  /** Én runde: helle fra flaska, lokk på, shake over skulderen, skjenke i glasset, pynte, «ta-da». */
  function bartend(t: number, dt: number) {
    if (t0 < 0) t0 = t;
    const u = (t - t0) % CYCLE;
    const [L, R] = want;
    let lidOn = false, bottleOn = false, pour1 = false, pour2 = false, shakeK = 0, lean = 0, lookDown = 0.22;
    tinQW.identity(); botQW.identity();
    if (u < 3.0) {
      // 1: shakeren i venstre hånd, flaska i høyre – hell oppi
      tinWant.set(-0.1, 1.12, 0.5);
      L.set(-0.1, 1.1, 0.42);
      const tilt = ss(0.7, 1.2, u) * (1 - ss(2.3, 2.7, u));
      R.set(0.42 - tilt * 0.16, 1.2 + tilt * 0.36, 0.5);
      botQW.setFromUnitVectors(UP, tmp.copy(UP).lerp(POUR_BOT, tilt).normalize());
      bottleOn = u > 0.25;
      pour1 = u > 1.25 && u < 2.3;
      if (u > 2.75) R.copy(BOT_REST);
    } else if (u < 3.9) {
      // 2: flaska ned, lokket på
      tinWant.set(-0.05, 1.15, 0.5);
      L.set(-0.1, 1.08, 0.44);
      R.set(0.0, 1.42, 0.5);
      lidOn = u > 3.45;
    } else if (u < 7.4) {
      // 3: shake over skulderen – rykk fram og tilbake langs shakeren, med hele kroppen
      shakeK = ss(3.9, 4.5, u) * (1 - ss(7.0, 7.4, u));
      tinWant.set(0.3, 1.74, 0.32);
      tinQW.setFromUnitVectors(UP, SHAKE_AXIS);
      L.copy(tinWant).addScaledVector(SHAKE_AXIS, -0.14);
      R.copy(tinWant).addScaledVector(SHAKE_AXIS, 0.2);
      lidOn = true; lookDown = -0.05;
    } else if (u < 9.9) {
      // 4: lokket av, skjenk i glasset
      const tilt = ss(7.7, 8.2, u) * (1 - ss(9.5, 9.85, u));
      tmp.copy(UP).lerp(POUR_TIN, tilt).normalize();
      tinQW.setFromUnitVectors(UP, tmp);
      tinWant.set(GLASS.x, COUNTER_Y + RIM + 0.2, GLASS.z).addScaledVector(tmp, -0.17);
      tinWant.y += (1 - tilt) * 0.05;
      R.copy(tinWant);
      L.set(-0.2, 1.05, 0.5);
      lidOn = u < 7.55;
      pour2 = u > 8.25 && u < 9.45;
      lean = 0.16 * tilt;
    } else {
      // 5: shakeren ned, lime på kanten, «ta-da»
      tinWant.copy(TIN_REST);
      const ta = ss(10.5, 10.9, u) * (1 - ss(11.9, 12.3, u));
      R.set(0.3 + ta * 0.3, 1.25 + ta * 0.3, 0.55 - ta * 0.2);
      L.set(-0.3 - ta * 0.3, 1.05 + ta * 0.5, 0.5 - ta * 0.15);
      if (u < 10.2) R.copy(TIN_REST).setY(TIN_REST.y + 0.1);
      lookDown = 0.22 - ta * 0.3;
    }
    const k = 1 - Math.exp(-11 * dt);
    hand[0].lerp(L, k); hand[1].lerp(R, k);
    tinPos.lerp(tinWant, k); tinQ.slerp(tinQW, k); botQ.slerp(botQW, k);
    // selve shakingen: fire–fem harde rykk i sekundet, litt ujevnt, så den ikke ser mekanisk ut
    const beat = Math.sin(u * 29) * (0.75 + 0.25 * Math.sin(u * 7.3));
    const off = beat * 0.15 * shakeK;
    tin.position.copy(tinPos).addScaledVector(SHAKE_AXIS, off);
    tin.quaternion.copy(tinQ);
    if (shakeK > 0) tin.quaternion.multiply(q.setFromAxisAngle(UP, 0).setFromAxisAngle(tmp2.set(1, 0, 0), beat * 0.12 * shakeK));
    lid.visible = lidOn;
    for (const i of [0, 1]) { tmp2.copy(hand[i]); hand[i].addScaledVector(SHAKE_AXIS, off); reach(i ? armR : armL, i); hand[i].copy(tmp2); }
    // flaska følger høyre hånd mens hun heller, ellers står den på disken
    bottle.visible = true;
    if (bottleOn && u < 2.75) bottle.position.copy(hand[1]).addScaledVector(tmp.set(0, 1, 0).applyQuaternion(botQ), 0.02);
    else bottle.position.lerp(BOT_REST, k);
    bottle.quaternion.copy(botQ);
    // strålen: fra flaska ned i shakeren, eller fra shakeren ned i glasset
    stream.visible = pour1 || pour2;
    if (pour1) {
      tmp.set(0, 0.27, 0).applyQuaternion(botQ).add(bottle.position);
      const bottom = tin.position.y - 0.1;
      stream.position.set(tmp.x, (tmp.y + bottom) / 2, tmp.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
    } else if (pour2) {
      tmp.set(0, 0.15, 0).applyQuaternion(tin.quaternion).add(tin.position);
      const bottom = COUNTER_Y + 0.21;
      stream.position.set(GLASS.x, (tmp.y + bottom) / 2, GLASS.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
    }
    // glasset fylles, pyntes og byttes til neste runde
    const fill = ss(8.3, 9.45, u);
    drink.scale.setScalar(Math.max(0.001, fill));
    garnish.visible = u > 10.35;
    const swap = u > CYCLE - 0.3 ? 1 - (CYCLE - u) / 0.3 : u < 0.3 ? 1 - u / 0.3 : 0;
    glass.scale.setScalar(Math.max(0.001, 1 - swap));
    // kroppen er med: vrir seg og gynger i takt når hun shaker, lener seg fram når hun skjenker
    fig.rotation.y = shakeK * (0.3 + beat * 0.05);
    fig.rotation.x = lean;
    fig.position.y = Math.abs(beat) * 0.03 * shakeK;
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
    /** I baren: køen bort, bartenderutstyret fram. */
    setShaking(on: boolean) {
      shaking = on;
      bar.visible = on;
      cue.visible = !on;
      t0 = -1;
      if (!on) {
        armR.scale.set(1, 1, 1); armL.scale.set(1, 1, 1);
        armR.rotation.set(-0.25, 0, 0.62); armL.rotation.set(0, 0, -0.28);
        fig.rotation.set(0, 0, 0);
      } else {
        hand[0].set(-0.3, 0.9, 0.2); hand[1].set(0.3, 0.9, 0.2);
        tinPos.copy(TIN_REST); tinQ.identity(); botQ.identity(); bottle.position.copy(BOT_REST);
      }
    },
    update(t: number, dt: number) {
      if (shaking) {
        bartend(t, dt);
        const blink = (t % 3.7) < 0.12 ? 0.1 : 1;
        eyes.forEach(e => (e.scale.y = blink));
        return;
      }
      fig.position.y = Math.abs(Math.sin(t * 2.1)) * 0.025;
      head.rotation.z = Math.sin(t * 1.3) * 0.07;
      const blink = (t % 3.7) < 0.12 ? 0.1 : 1;
      eyes.forEach(e => (e.scale.y = blink));
      const waving = t < waveUntil;
      const target = waving ? -2.55 + Math.sin(t * 9) * 0.3 : -0.28;
      armL.rotation.z += (target - armL.rotation.z) * (1 - Math.exp(-10 * dt));
      haloT = clamp(haloT + (haloOn ? dt : -dt) * 2.2, 0, 1);
      halo.scale.setScalar(Math.max(0.001, easeOutBack(haloT)));
      halo.position.y = 2.86 + Math.sin(t * 2.6) * 0.04;
    },
  };
}
