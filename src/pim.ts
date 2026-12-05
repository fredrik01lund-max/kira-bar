import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';

/**
 * Pim som tegnefilmfigur. Stilisert etter bilder Fredrik sendte (05.12.2026): langt mørkt hår,
 * to fletter, rosa topp og hvitt skjørt. Ikke et portrett. Høyde ca. 2,6 enheter (≈ 1,6 m).
 */
export function buildPim() {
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

  // Shakeren (bare synlig når hun står i baren)
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 0.9, roughness: 0.22 });
  const shaker = new THREE.Group();
  add(new THREE.CylinderGeometry(0.085, 0.065, 0.3, 16), steel, 0, 0, 0, shaker);
  add(new THREE.CylinderGeometry(0.05, 0.085, 0.1, 16), steel, 0, 0.2, 0, shaker);
  add(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 12), steel, 0, 0.28, 0, shaker);
  shaker.visible = false;
  fig.add(shaker);
  let shaking = false;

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
    /** I baren: køen bort, shakeren fram. */
    setShaking(on: boolean) {
      shaking = on;
      shaker.visible = on;
      cue.visible = !on;
      if (!on) { armR.rotation.set(-0.25, 0, 0.62); armL.rotation.set(0, 0, armL.rotation.z); }
    },
    update(t: number, dt: number) {
      fig.position.y = Math.abs(Math.sin(t * 2.1)) * 0.025;
      head.rotation.z = Math.sin(t * 1.3) * 0.07;
      const blink = (t % 3.7) < 0.12 ? 0.1 : 1;
      eyes.forEach(e => (e.scale.y = blink));
      if (shaking) {
        // begge hender rundt shakeren, opp ved skulderen, raske rykk
        const k = Math.sin(t * 17), up = Math.sin(t * 1.1) * 0.12;
        armR.rotation.set(-1.5 + up + k * 0.16, 0, -0.2);
        armL.rotation.set(-1.5 + up + k * 0.16, 0, 0.62);
        shaker.position.set(0.14, 1.5 + up * 0.5 + k * 0.09, 0.58 + k * 0.03);
        shaker.rotation.set(0.5 + k * 0.25, 0, 0.5);
        head.rotation.z = Math.sin(t * 1.3) * 0.07 + 0.08;
      }
      const waving = !shaking && t < waveUntil;
      const target = waving ? -2.55 + Math.sin(t * 9) * 0.3 : -0.28;
      if (!shaking) armL.rotation.z += (target - armL.rotation.z) * (1 - Math.exp(-10 * dt));
      haloT = clamp(haloT + (haloOn ? dt : -dt) * 2.2, 0, 1);
      halo.scale.setScalar(Math.max(0.001, easeOutBack(haloT)));
      halo.position.y = 2.86 + Math.sin(t * 2.6) * 0.04;
    },
  };
}
