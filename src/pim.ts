import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';
import { rattle, clink, trickle } from './sound';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Hvor høyt Pim står løftet bak disken i baren (disken skal være i hoftehøyde). */
export const BAR_LIFT = 0.36;
/** Hvor langt bak forkanten av disken hun står. */
export const BAR_BACK = 1.25;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const UP = V3(0, 1, 0);

/** Et grep: tingen (sted + retning), hvilken side av den håndflata ligger mot, hvor langt opp på den, og hvor tykk den er. */
type Grip = { id: number; p: THREE.Vector3; q: THREE.Quaternion; side: THREE.Vector3; along: number; rad: number };
/** Hva en arm skal gjøre denne ramma. */
type Spec = { ik: number; free: THREE.Vector3; palm: THREE.Vector3 | null; grip: Grip | null; curl: number };
type Arm = {
  sh: THREE.Object3D; up: THREE.Object3D; fo: THREE.Object3D; ha: THREE.Object3D;
  L1: number; L2: number; palm: number; seg: number; h: number; cs: number;
  upQ0: THREE.Quaternion; upD0: THREE.Vector3; foL0: THREE.Quaternion; foAx: THREE.Vector3; haL0: THREE.Quaternion;
  handOff: THREE.Quaternion;
  fingers: { b: THREE.Object3D; q0: THREE.Quaternion; ax: THREE.Vector3; k: number }[];
  w: number; gk: number; gid: number; curl: number; W: THREE.Vector3; Q: THREE.Quaternion; ex: number; gap: number;
};

/**
 * Pim som animasjonsfigur. 3D-modellen er laget fra Fredriks tegning av henne og har et vanlig menneskeskjelett
 * (44 ledd med fingre). Kroppen spiller ferdige bevegelsesklipp (stå, vinke, danse, juble). Armene kan i tillegg
 * styres mot et punkt (skulder, albue og håndledd regnes ut), og hendene lukker seg rundt det hun holder.
 * Høyde 2,5 enheter (≈ 1,6 m), ansiktet mot +z. Arm 0 er på -x, arm 1 på +x.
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

  // ---------- Skjelettet ----------
  const SCALE = 2.5 / 1.6;   // modellen er 1,6 m høy
  const PALM_T = 0.022;      // fra knoklene i hånda ut til håndflata
  const SH_Y = 1.87;         // skulderhøyde
  let rig: {
    mixer: THREE.AnimationMixer; act: Record<string, THREE.AnimationAction>;
    spine: THREE.Object3D[]; neck: THREE.Object3D; head: THREE.Object3D; headQ0: THREE.Quaternion; arms: Arm[];
    touched: THREE.Object3D[]; saved: THREE.Quaternion[];
  } | null = null;
  const tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tq3 = new THREE.Quaternion(), eu = new THREE.Euler();
  const bm = new THREE.Matrix4();
  /** Retningen til et ledd i figurens rom. */
  const figQuat = (o: THREE.Object3D | null, out: THREE.Quaternion) => {
    out.identity();
    for (let p = o; p && p !== fig; p = p.parent) out.premultiply(p.quaternion);
    return out;
  };
  /** Stedet til et ledd i figurens rom. */
  const figPos = (o: THREE.Object3D, out: THREE.Vector3) => {
    out.set(0, 0, 0);
    for (let p: THREE.Object3D | null = o; p && p !== fig; p = p.parent) out.multiply(p.scale).applyQuaternion(p.quaternion).add(p.position);
    return out;
  };
  /** Vri et ledd med q, målt i figurens rom (oppå det klippet har gjort). */
  const rotFig = (b: THREE.Object3D, q: THREE.Quaternion) => {
    figQuat(b.parent, tq2);
    b.quaternion.premultiply(tq3.copy(tq2).invert().multiply(q).multiply(tq2));
  };
  const tA = V3(), tB = V3(), S = V3(), F = V3(), K = V3(), N = V3(), Wt = V3(), nrm = V3(), axis = V3(), upDir = V3(), foDir = V3(), pole = V3();
  /** Retningen som har fingrene langs F, tommelsida langs K og håndflata mot N. */
  const frame = (f: THREE.Vector3, k: THREE.Vector3, n: THREE.Vector3, h: number, out: THREE.Quaternion) =>
    out.setFromRotationMatrix(bm.makeBasis(f, k, tA.copy(n).multiplyScalar(h)));
  const qUp = new THREE.Quaternion(), qFo = new THREE.Quaternion(), qT = new THREE.Quaternion(), hl = new THREE.Quaternion(), tw = new THREE.Quaternion();
  const QI = new THREE.Quaternion();

  new GLTFLoader().load(`${import.meta.env.BASE_URL}models/pim.glb`, gltf => {
    const model = gltf.scene;
    model.scale.setScalar(SCALE);
    fig.add(model);
    const bones = new Map<string, THREE.Object3D>();
    model.traverse(o => {
      bones.set(o.name.replace(/^mixamorig:?/, ''), o);
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.frustumCulled = false;
        const mm = m.material as THREE.MeshStandardMaterial;
        mm.roughness = 0.75; mm.metalness = 0;
      }
    });
    const B = (n: string) => { const b = bones.get(n); if (!b) throw new Error('Pim mangler leddet ' + n); return b; };

    // Klippene: hun skal stå på stedet, og fingrene styres herfra (ikke av klippene)
    const hips = B('Hips');
    const act: Record<string, THREE.AnimationAction> = {};
    const mixer = new THREE.AnimationMixer(model);
    // Hvert klipp snus så hun står vendt fram, og flyttes så det går rundt midten av der hun står (da sklir ikke føttene).
    const TURN: Record<string, [number, number]> = { idle: [0.55, 1], wave: [0.05, 1], cheer: [0, 1], dance: [0.1, 0.5] }; // [snu, hvor mye hun flytter seg]
    for (const clip of gltf.animations) {
      const [turn, travel] = TURN[clip.name] ?? [0, 1], co = Math.cos(turn), si = Math.sin(turn);
      const qy = new THREE.Quaternion().setFromAxisAngle(UP, turn), qk = new THREE.Quaternion();
      clip.tracks = clip.tracks.filter(tr => {
        const dot = tr.name.lastIndexOf('.'), prop = tr.name.slice(dot + 1), n = tr.name.slice(0, dot).replace(/^mixamorig:?/, '');
        if (prop === 'scale') return false;
        if (/Hand(Thumb|Middle|Index|Ring|Pinky)/.test(n)) return false;
        const v = tr.values;
        if (prop === 'position') {
          if (n !== 'Hips') return false;
          let mx = 0, mz = 0;
          for (let i = 0; i < v.length; i += 3) { mx += v[i]; mz += v[i + 2]; }
          mx /= v.length / 3; mz /= v.length / 3;
          for (let i = 0; i < v.length; i += 3) {
            const dx = (v[i] - mx) * travel, dz = (v[i + 2] - mz) * travel;
            v[i] = hips.position.x + dx * co + dz * si;
            v[i + 2] = hips.position.z - dx * si + dz * co;
          }
        } else if (n === 'Hips') for (let i = 0; i < v.length; i += 4) qk.fromArray(v, i).premultiply(qy).toArray(v, i);
        return true;
      });
      const a = mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(clip.name === 'idle' ? 1 : 0);
      act[clip.name] = a;
    }

    // Armene målt i hvilestilling
    const arms = [0, 1].map(i => {
      const side = i ? 'Left' : 'Right'; // figurens venstre er på +x
      const sh = B(side + 'Shoulder'), up = B(side + 'Arm'), fo = B(side + 'ForeArm'), ha = B(side + 'Hand');
      const pUp = figPos(up, V3()), pFo = figPos(fo, V3()), pHa = figPos(ha, V3());
      const mid = B(side + 'HandMiddle1'), th = B(side + 'HandThumb1');
      const pMid = figPos(mid, V3()), pTh = figPos(th, V3());
      const F0 = pMid.clone().sub(pHa).normalize();
      const K0 = pTh.clone().sub(pHa); K0.addScaledVector(F0, -K0.dot(F0)).normalize();
      const N0 = F0.clone().cross(K0).normalize();
      if (N0.x * pHa.x > 0) N0.negate();                 // håndflata vender inn mot kroppen i hvilestilling
      const h = Math.sign(F0.clone().cross(K0).dot(N0));
      const cs = Math.sign(K0.clone().cross(F0).dot(N0)); // hvilken vei fingrene krummes for å lukke hånda
      const haQ0 = figQuat(ha, new THREE.Quaternion());
      const handOff = frame(F0, K0, N0, h, new THREE.Quaternion()).invert().multiply(haQ0);
      const fingers: Arm['fingers'] = [];
      for (let j = 1; j <= 3; j++) {
        const b = B(`${side}HandMiddle${j}`);
        fingers.push({ b, q0: b.quaternion.clone(), ax: K0.clone().applyQuaternion(figQuat(b, new THREE.Quaternion()).invert()), k: cs * (j === 1 ? 0.5 : 1) });
      }
      for (let j = 1; j <= 3; j++) {
        const b = B(`${side}HandThumb${j}`);
        const d = figPos(B(`${side}HandThumb${j + 1}`), V3()).sub(figPos(b, V3())).normalize();
        const ax = d.cross(N0).normalize().applyQuaternion(figQuat(b, new THREE.Quaternion()).invert());
        fingers.push({ b, q0: b.quaternion.clone(), ax, k: j === 1 ? 0.3 : 0.6 });
      }
      const upQ0 = figQuat(up, new THREE.Quaternion());
      return {
        sh, up, fo, ha, L1: pFo.distanceTo(pUp), L2: pHa.distanceTo(pFo), palm: pMid.distanceTo(pHa) * 0.88, seg: figPos(B(side + 'HandMiddle2'), V3()).distanceTo(pMid), h, cs,
        upQ0, upD0: pFo.clone().sub(pUp).normalize(), foL0: fo.quaternion.clone(), foAx: ha.position.clone().normalize(), haL0: ha.quaternion.clone(),
        handOff, fingers, w: 0, gk: 0, gid: 0, curl: 0.3, W: pHa.clone(), Q: haQ0.clone(), ex: 0, gap: 0,
      } as Arm;
    });
    const spine = [B('Spine'), B('Spine1'), B('Spine2')], neck = B('Neck'), head = B('Head');
    const touched = [...spine, neck, head, ...arms.flatMap(a => [a.up, a.fo, a.ha])];
    rig = { mixer, act, spine, neck, head, headQ0: figQuat(head, new THREE.Quaternion()).invert(), arms, touched, saved: touched.map(b => b.quaternion.clone()) };
  });

  // ---------- Det hun vil denne ramma (settes av stå/bartender, utføres av solve) ----------
  const spec: Spec[] = [0, 1].map(() => ({ ik: 0, free: V3(), palm: null, grip: null, curl: 0.2 }));
  const body = { lean: 0, twist: 0, yaw: 0, pitch: 0, roll: 0 }, bodyW = { lean: 0, twist: 0, yaw: 0, pitch: 0, roll: 0 };
  const focus = V3(), headAt = V3();
  /** Hvor hun ser: 0 = som klippet, 1 = på punktet focus, 2 = i retningen aimYaw/aimPitch. */
  let aim = 0, aimYaw = 0, aimPitch = 0;

  /** Skulder, albue og håndledd så hånda havner der den skal, og fingrene rundt det hun holder. */
  function solveArm(i: number, dt: number) {
    const a = rig!.arms[i], sp = spec[i];
    const id = sp.grip ? sp.grip.id : 0;
    if (id !== a.gid) { a.gid = id; a.gk = 0; }
    a.gk = id ? Math.min(1, a.gk + dt / 0.22) : 0;
    const gs = a.gk * a.gk * (3 - 2 * a.gk);
    const k = 1 - Math.exp(-(12 + 700 * gs * gs * gs) * dt);
    // fingrene styres alltid herfra
    const curlWant = sp.grip ? clamp(a.seg / (sp.grip.rad + 0.02), 0.2, 0.9) : sp.curl; // fingrene legger seg rundt tykkelsen
    a.curl += (curlWant - a.curl) * (1 - Math.exp(-14 * dt));
    for (const f of a.fingers) f.b.quaternion.copy(f.q0).multiply(tq.setFromAxisAngle(f.ax, a.curl * f.k));
    if (a.w < 0.002 && sp.ik <= 0) { a.w = 0; a.ex = 0; return; }
    if (a.w < 0.002) { figPos(a.ha, a.W); figQuat(a.ha, a.Q); } // armen tas over fra klippet der den er
    a.w += (sp.ik - a.w) * (1 - Math.exp(-7 * dt));
    figPos(a.up, S);
    let hasQ = false;
    if (sp.grip) {
      const gr = sp.grip;
      K.copy(UP).applyQuaternion(gr.q);
      tB.copy(gr.side).applyQuaternion(gr.q);
      N.copy(tB).negate();
      F.crossVectors(K, N).multiplyScalar(a.h);
      Wt.copy(gr.p).addScaledVector(K, gr.along).addScaledVector(tB, gr.rad + PALM_T).addScaledVector(F, -a.palm);
      frame(F, K, N, a.h, qT).multiply(a.handOff);
      hasQ = true;
    } else if (sp.palm) {
      N.copy(sp.palm).normalize();
      F.copy(sp.free).sub(S);
      F.addScaledVector(N, -F.dot(N)).normalize();
      K.crossVectors(N, F).multiplyScalar(a.h);
      Wt.copy(sp.free).addScaledVector(F, -a.palm);
      frame(F, K, N, a.h, qT).multiply(a.handOff);
      hasQ = true;
    } else Wt.copy(sp.free);
    a.W.lerp(Wt, k);
    // to ledd: overarm og underarm
    nrm.copy(a.W).sub(S);
    const len = nrm.length(), max = a.L1 + a.L2;
    a.ex = len - max * 0.93;
    a.gap = sp.grip && a.gk >= 1 ? Math.max(0, len - max * 0.995) : 0;
    const L = clamp(len, Math.abs(a.L1 - a.L2) + 0.03, max * 0.995);
    nrm.divideScalar(len || 1);
    const ang = Math.acos(clamp((a.L1 * a.L1 + L * L - a.L2 * a.L2) / (2 * a.L1 * L), -1, 1));
    pole.set(i ? 0.8 : -0.8, -0.6 + 0.8 * ss(-0.3, 0.1, a.W.y - S.y), -0.3).normalize(); // albuen ut og ned; ut til sida når hånda er høyt
    axis.crossVectors(nrm, pole).normalize();
    upDir.copy(nrm).applyAxisAngle(axis, ang);
    foDir.copy(nrm).multiplyScalar(L).addScaledVector(upDir, -a.L1).normalize();
    qUp.setFromUnitVectors(a.upD0, upDir).multiply(a.upQ0);
    qFo.copy(qUp).multiply(a.foL0);
    tA.copy(a.foAx).applyQuaternion(qFo);
    qFo.premultiply(tq.setFromUnitVectors(tA, foDir));
    // hånda: grepet, håndflata dit hun vil, eller rett fram i forlengelsen av underarmen
    if (!hasQ) qT.copy(qFo).multiply(a.haL0);
    a.Q.slerp(qT, k);
    hl.copy(qFo).invert().multiply(a.Q);
    // halve vridningen i håndleddet tas av underarmen, som på et menneske
    const pr = hl.x * a.foAx.x + hl.y * a.foAx.y + hl.z * a.foAx.z;
    tw.set(a.foAx.x * pr, a.foAx.y * pr, a.foAx.z * pr, hl.w);
    if (tw.lengthSq() > 1e-6) {
      tw.normalize();
      if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
      tw.slerp(QI, 0.5);
      qFo.multiply(tw);
      hl.premultiply(tw.invert());
    }
    figQuat(a.sh, tq);
    a.up.quaternion.slerp(tq.invert().multiply(qUp), a.w);
    a.fo.quaternion.slerp(tq.copy(qUp).invert().multiply(qFo), a.w);
    a.ha.quaternion.slerp(hl, a.w);
  }

  /** Ryggen lener og vrir seg, og hodet ser dit hun jobber. */
  function solveBody(dt: number) {
    const r = rig!;
    const k = 1 - Math.exp(-6 * dt);
    body.lean += (bodyW.lean - body.lean) * k; body.twist += (bodyW.twist - body.twist) * k; body.roll += (bodyW.roll - body.roll) * k;
    if (Math.abs(body.lean) > 1e-3 || Math.abs(body.twist) > 1e-3)
      for (const b of r.spine) rotFig(b, tq.setFromEuler(eu.set(body.lean / 3, body.twist / 3, 0, 'YXZ')));
    if (aim) {
      // hvor ansiktet peker nå (etter klippet og ryggen), og hvor mye som mangler på dit hun vil se
      tA.set(0, 0, 1).applyQuaternion(figQuat(r.head, tq).multiply(r.headQ0));
      const fy = Math.atan2(tA.x, tA.z), fp = -Math.atan2(tA.y, Math.hypot(tA.x, tA.z));
      if (aim === 1) {
        figPos(r.head, headAt);
        tA.copy(focus).sub(headAt);
        aimYaw = Math.atan2(tA.x, tA.z); aimPitch = -Math.atan2(tA.y, Math.hypot(tA.x, tA.z)) * 0.85;
      }
      bodyW.yaw = clamp(aimYaw - fy, -0.9, 0.9);
      bodyW.pitch = clamp(aimPitch - fp, -0.6, 0.9);
    }
    body.yaw += (bodyW.yaw - body.yaw) * k; body.pitch += (bodyW.pitch - body.pitch) * k;
    rotFig(r.neck, tq.setFromEuler(eu.set(body.pitch * 0.35, body.yaw * 0.35, body.roll * 0.35, 'YXZ')));
    rotFig(r.head, tq.setFromEuler(eu.set(body.pitch * 0.65, body.yaw * 0.65, body.roll * 0.65, 'YXZ')));
  }

  // ---------- Køen: står på gulvet, hun holder rundt den med hånda på +x ----------
  const CUE_BASE = V3(0.47, 0, 0.3), CUE_HOLD = V3(0.43, 1.47, 0.27), SH1_REST = V3(0.19, SH_Y, 0.03);
  const cue = new THREE.Group();
  cue.position.copy(CUE_BASE);
  cue.visible = false; // vises når hun selv er lastet inn, så køen ikke står alene
  fig.add(cue);
  add(new THREE.CylinderGeometry(0.022, 0.042, 2.5, 10), mat('#e8c58a', { roughness: 0.4 }), 0, 1.25, 0, cue);
  add(new THREE.CylinderGeometry(0.024, 0.022, 0.06, 10), mat('#7fd4ff'), 0, 2.52, 0, cue);
  const SIDE = [V3(-0.92, 0, -0.38).normalize(), V3(0.92, 0, -0.38).normalize()];
  const cueGrip: Grip = { id: 1, p: cue.position, q: cue.quaternion, side: V3(0.55, 0, -0.83).normalize(), along: 1.47, rad: 0.034 };
  let cueK = 1;

  // ---------- Bartenderen: is, flasker, shaker, glass og stråle (bare synlig når hun står i baren) ----------
  // Alt står på diskplata (1,725 over gulvet), tett inntil henne så hun rekker det uten å strekke seg.
  const bar = new THREE.Group();
  bar.visible = false;
  g.add(bar);
  const steel = new THREE.MeshStandardMaterial({ color: '#dfe3ea', metalness: 0.9, roughness: 0.22 });
  const liquidM = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.4 });
  const drinkM = liquidM('#ffb21f'), streamM = liquidM('#ffb21f'), mixM = new THREE.MeshStandardMaterial({ color: '#ff7a1f', roughness: 0.15 }), garnishM = mat('#b6e04a', { roughness: 0.5 });
  const clear = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false });
  const iceM = new THREE.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.8, roughness: 0.1 });
  const COUNTER_Y = 1.725 - BAR_LIFT;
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
    { g: spirit, rest: V3(0.3, COUNTER_Y + 0.2, 0.52), top: 0.27, rad: 0.06, pos: V3(), q: new THREE.Quaternion() },
    { g: mixer, rest: V3(0.47, COUNTER_Y + 0.15, 0.52), top: 0.2, rad: 0.05, pos: V3(), q: new THREE.Quaternion() },
  ];
  BOTTLES.forEach(b => b.g.position.copy(b.rest));
  // isbøtte med isbiter, og tre biter som faller ned i shakeren
  const BUCKET = V3(0.68, COUNTER_Y + 0.11, 0.46);
  add(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 16, 1, true), steel, BUCKET.x, BUCKET.y, BUCKET.z, bar);
  for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.07, 0.07, 0.07), iceM, BUCKET.x + Math.cos(k * 1.3) * 0.05, BUCKET.y + 0.1 + (k % 2) * 0.03, BUCKET.z + Math.sin(k * 1.3) * 0.05, bar).rotation.set(k, k * 2, 0);
  const cubes = [0, 1, 2].map(() => { const c = add(new THREE.BoxGeometry(0.06, 0.06, 0.06), iceM, 0, 0, 0, bar); c.visible = false; return c; });
  const stream = add(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), streamM, 0, 0, 0, bar);
  stream.castShadow = false;
  // glasset står midt på disken foran henne
  const GLASS = V3(0.04, COUNTER_Y, 0.56), GLASS_S = 0.8, RIM = 0.34 * GLASS_S;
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

  const tinPos = V3(), tinWant = V3(), tinQ = new THREE.Quaternion(), tinQW = new THREE.Quaternion();
  const tmp = V3(), tmp2 = V3(), q = new THREE.Quaternion();
  const SHAKE_AXIS = V3(0.25, 0.5, 0.83).normalize(), POUR_TIN = V3(-0.86, -0.45, 0.25).normalize(), POUR_BOT = V3(-0.92, -0.38, 0).normalize();
  const TIN_REST = V3(-0.2, COUNTER_Y + 0.15, 0.44), TIN_HOLD = V3(-0.08, COUNTER_Y + 0.17, 0.36), SHAKE_AT = V3(0.2, SH_Y + 0.14, 0.3);
  const DOWN = V3(0, -1, 0), PALM_UP = V3(0, 1, 0.25).normalize(), GUEST = V3(0, SH_Y + 0.35, 3);
  const REST_L = V3(-0.3, COUNTER_Y + 0.04, 0.42), REST_R = V3(0.12, COUNTER_Y + 0.04, 0.4);
  // grepene: begge hender rundt shakeren, høyre rundt flaskene og stetten på glasset
  const tinL: Grip = { id: 2, p: tin.position, q: tin.quaternion, side: SIDE[0], along: -0.08, rad: 0.07 };
  const tinR: Grip = { id: 3, p: tin.position, q: tin.quaternion, side: SIDE[1], along: 0.07, rad: 0.08 };
  const botG: Grip[] = BOTTLES.map((b, i) => ({ id: 4 + i, p: b.g.position, q: b.g.quaternion, side: SIDE[1], along: -0.04, rad: b.rad }));
  const glassG: Grip = { id: 6, p: glass.position, q: glass.quaternion, side: SIDE[1], along: 0.11 * GLASS_S, rad: 0.014 };
  const CYCLE = 15.2;
  let custom: { drink: string; mix: string; garnish: string } | null = null, served: (() => void) | null = null, prevU = 0, asleep = false;
  let dancing = false, danceK = 0, waveK = 0, sleepK = 0, cheerK = 0, cheerUntil = 0;
  let shaking = false, t0 = -1, round = -1, lastBeat = 0, lastDrip = 0, lastCube = -1;

  /**
   * Én runde: is i shakeren, sprit, mikser, lokk på, shake over skulderen, skjenke i glasset,
   * pynte, «ta-da» og skyve glasset fram til gjesten. Tingene bestemmer; hendene griper om dem.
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
    const [L, R] = spec;
    L.ik = R.ik = 1;
    L.grip = R.grip = null; L.palm = R.palm = null; L.curl = R.curl = 0.2;
    let lidOn = false, pour = -1, pourGlass = false, shakeK = 0, lean = 0;
    tinQW.identity();
    tinWant.copy(TIN_HOLD);
    BOTTLES.forEach(b => { b.pos.copy(b.rest); b.q.identity(); });
    aim = 1;
    focus.copy(TIN_HOLD);
    L.grip = tinL; // venstre hånd holder shakeren mens hun fyller den
    /** Høyre hånd tar flaske b, heller mellom a og z, og setter den tilbake. */
    const bottlePour = (b: number, a: number, z: number) => {
      const Bt = BOTTLES[b], tilt = ss(a + 0.6, a + 1.0, u) * (1 - ss(z - 0.75, z - 0.4, u));
      const move = ss(a + 0.3, a + 0.7, u) * (1 - ss(z - 0.45, z - 0.12, u));
      tmp2.copy(UP).lerp(POUR_BOT, tilt).normalize();
      Bt.q.setFromUnitVectors(UP, tmp2);
      // flaska flyttes slik at munningen havner rett over åpningen på shakeren
      tmp.set(TIN_HOLD.x + (1 - tilt) * 0.3, TIN_HOLD.y + 0.25 - (1 - tilt) * 0.06, TIN_HOLD.z).addScaledVector(tmp2, -Bt.top);
      Bt.pos.lerp(tmp, move);
      if (u < z - 0.1) R.grip = botG[b]; else { R.free.copy(Bt.rest).setY(Bt.rest.y + 0.12); R.palm = DOWN; }
      if (tilt > 0.97) pour = b;
      focus.copy(Bt.pos).lerp(TIN_HOLD, move);
    };
    if (u < 0.45) {
      // 0: venstre hånd tar shakeren der den står
      tinWant.copy(TIN_REST).lerp(TIN_HOLD, ss(0.28, 0.45, u));
      R.free.copy(REST_R); R.palm = DOWN;
      focus.copy(TIN_REST);
    } else if (u < 1.9) {
      // 1: is – høyre hånd til isbøtta, så over shakeren, og tre biter faller oppi
      const k = ss(0.75, 1.05, u);
      R.free.copy(BUCKET).setY(BUCKET.y + 0.24).lerp(tmp.set(TIN_HOLD.x + 0.03, TIN_HOLD.y + 0.34, TIN_HOLD.z + 0.02), k);
      R.palm = DOWN;
      R.curl = u < 1.05 ? 0.9 : 0.15; // en neve is, og så slipper hun
      focus.copy(BUCKET).lerp(TIN_HOLD, k);
      for (let c = 0; c < 3; c++) {
        const f = (u - 1.1 - c * 0.2) / 0.28;
        cubes[c].visible = f > 0 && f < 1;
        if (cubes[c].visible) { cubes[c].position.set(TIN_HOLD.x + (c - 1) * 0.02, TIN_HOLD.y + 0.27 - f * f * 0.2, TIN_HOLD.z); cubes[c].rotation.set(f * 4 + c, f * 3, c); }
        if (f >= 1 && lastCube < c) { lastCube = c; clink(); }
      }
    } else if (u < 4.3) bottlePour(0, 1.9, 4.3);       // 2: sprit
    else if (u < 6.3) bottlePour(1, 4.3, 6.3);         // 3: mikser
    else if (u < 7.1) {
      // 4: lokket på, og høyre hånd tar tak øverst
      lidOn = u > 6.7;
      if (u > 6.82) R.grip = tinR;
      else { R.free.set(TIN_HOLD.x, TIN_HOLD.y + 0.35 + 0.1 * (1 - ss(6.4, 6.7, u)), TIN_HOLD.z); R.palm = DOWN; }
    } else if (u < 10.6) {
      // 5: shake over skulderen – rykk fram og tilbake langs shakeren, med hele kroppen
      shakeK = ss(7.1, 7.7, u) * (1 - ss(10.2, 10.6, u));
      tinWant.copy(SHAKE_AT);
      tinQW.setFromUnitVectors(UP, SHAKE_AXIS);
      R.grip = tinR;
      lidOn = true;
      focus.copy(GUEST);
    } else if (u < 13.0) {
      // 6: lokket av, venstre hånd slipper, og høyre skjenker i glasset
      const tilt = ss(10.9, 11.4, u) * (1 - ss(12.6, 12.95, u));
      tmp.copy(UP).lerp(POUR_TIN, tilt).normalize();
      tinQW.setFromUnitVectors(UP, tmp);
      tinWant.set(GLASS.x, COUNTER_Y + RIM + 0.1 + (1 - tilt) * 0.05, GLASS.z).addScaledVector(tmp, -0.17);
      R.grip = tinR;
      if (u > 10.8) { L.grip = null; L.free.copy(REST_L); L.palm = DOWN; }
      lidOn = u < 10.75;
      pourGlass = u > 11.45 && u < 12.55;
      lean = 0.1 * tilt;
      focus.copy(GLASS).setY(COUNTER_Y + RIM);
    } else {
      // 7: shakeren ned, lime på kanten, «ta-da», og glasset skyves fram til gjesten
      tinWant.copy(TIN_REST);
      const ta = ss(13.6, 13.95, u) * (1 - ss(14.2, 14.45, u));
      L.grip = null;
      L.free.copy(REST_L).lerp(tmp.set(-0.46, SH_Y - 0.36, 0.36), ta); L.palm = ta > 0.3 ? PALM_UP : DOWN;
      if (u < 13.5) R.grip = tinR;
      else if (u < 14.42) { R.free.copy(REST_R).lerp(tmp.set(0.46, SH_Y - 0.36, 0.36), ta); R.palm = ta > 0.3 ? PALM_UP : DOWN; }
      else if (u < 15.08) R.grip = glassG;
      else { R.free.copy(REST_R); R.palm = DOWN; }
      focus.copy(GLASS).lerp(GUEST, ss(13.5, 13.8, u));
      lean = 0.16 * ss(14.6, 15.0, u) * (1 - ss(15.05, 15.2, u));
    }
    const k = 1 - Math.exp(-11 * dt);
    tinPos.lerp(tinWant, k); tinQ.slerp(tinQW, k);
    // selve shakingen: fire–fem harde rykk i sekundet, litt ujevnt, så den ikke ser mekanisk ut
    const beat = Math.sin(u * 29) * (0.75 + 0.25 * Math.sin(u * 7.3));
    const off = beat * 0.11 * shakeK;
    if (shakeK > 0.4 && beat * lastBeat < 0) rattle(shakeK);
    lastBeat = beat;
    tin.position.copy(tinPos).addScaledVector(SHAKE_AXIS, off);
    tin.quaternion.copy(tinQ);
    if (shakeK > 0) tin.quaternion.multiply(q.setFromAxisAngle(tmp2.set(1, 0, 0), beat * 0.12 * shakeK));
    lid.visible = lidOn;
    // flaskene følger hånda mens hun holder dem; ellers glir de rolig på plass (om runden blir avbrutt av en bestilling)
    BOTTLES.forEach((b, i) => {
      if (R.grip === botG[i]) { b.g.position.copy(b.pos); b.g.quaternion.copy(b.q); }
      else { b.g.position.lerp(b.pos, k); b.g.quaternion.slerp(b.q, k); }
    });
    // kroppen er med: vrir seg mot shakeren og gynger i takt, lener seg fram når hun skjenker
    bodyW.twist = shakeK * (0.3 + beat * 0.06);
    bodyW.lean = lean + shakeK * Math.abs(beat) * 0.04;
    bodyW.roll = shakeK * 0.1;
    // strålen: fra flaska ned i shakeren, eller fra shakeren ned i glasset
    stream.visible = pour >= 0 || pourGlass;
    if (pour >= 0) {
      const Bt = BOTTLES[pour];
      streamM.color.set(pour ? look.mix : SPIRIT_COL); streamM.emissive.copy(streamM.color);
      tmp.set(0, Bt.top, 0).applyQuaternion(Bt.g.quaternion).add(Bt.g.position);
      const bottom = tin.position.y - 0.1;
      stream.position.set(tin.position.x, (tmp.y + bottom) / 2, tin.position.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
      stream.visible = Math.hypot(tmp.x - tin.position.x, tmp.z - tin.position.z) < 0.07; // bare når munningen faktisk er over shakeren
    } else if (pourGlass) {
      streamM.color.set(look.drink); streamM.emissive.copy(streamM.color);
      tmp.set(0, 0.15, 0).applyQuaternion(tin.quaternion).add(tin.position);
      const bottom = COUNTER_Y + 0.21 * GLASS_S;
      stream.position.set(GLASS.x, (tmp.y + bottom) / 2, GLASS.z); stream.scale.y = Math.max(0.02, tmp.y - bottom);
    }
    if (stream.visible && t - lastDrip > 0.11) { lastDrip = t; trickle(); }
    // glasset fylles, pyntes, skyves fram og byttes til neste runde
    drink.scale.setScalar(Math.max(0.001, ss(11.5, 12.55, u)));
    garnish.visible = u > 13.35;
    const swap = u > CYCLE - 0.1 ? 1 - (CYCLE - u) / 0.1 : u < 0.3 ? 1 - u / 0.3 : 0;
    glass.scale.setScalar(Math.max(0.001, 1 - swap) * GLASS_S);
    glass.position.copy(GLASS).setZ(GLASS.z + ss(14.62, 15.02, u) * 0.13);
  }

  const WAVE_FROM = 1.5; // der armen er oppe i vinkeklippet
  let haloOn = false, haloT = 0, waveUntil = 0, lookA = 0, lastT = 0;

  /** Ved bordet: hun står med køen i hånda, vinker, danser eller sover. */
  function stand(t: number, dt: number) {
    const r = rig!, [A0, A1] = spec;
    const waving = !asleep && t < waveUntil;
    if (waving && waveK < 0.02) r.act.wave.time = WAVE_FROM;
    waveK = clamp(waveK + (waving ? dt / 0.3 : -dt / 0.45), 0, 1);
    danceK = clamp(danceK + (dancing && !asleep ? dt / 0.5 : -dt / 0.5), 0, 1);
    const cheering = !asleep && t < cheerUntil;
    if (cheering && cheerK < 0.02) r.act.cheer.time = 0;
    cheerK = clamp(cheerK + (cheering ? dt / 0.25 : -dt / 0.5), 0, 1);
    sleepK = clamp(sleepK + (asleep ? dt : -dt) / 0.6, 0, 1);
    // køen: slippes (og blir borte) når hun danser eller jubler
    cueK = clamp(cueK + (danceK > 0 || cheerK > 0 ? -dt : dt) / 0.25, 0, 1);
    cue.scale.setScalar(Math.max(0.001, easeOutBack(cueK)));
    cue.visible = cueK > 0.01;
    figPos(r.arms[1].up, tmp).sub(SH1_REST).multiplyScalar(0.6).add(CUE_HOLD); // hånda følger litt med når kroppen flytter seg
    tmp2.copy(tmp).sub(CUE_BASE);
    cueGrip.along = tmp2.length();
    cue.quaternion.setFromUnitVectors(UP, tmp2.normalize());
    A1.grip = cueK >= 1 ? cueGrip : null;
    A1.ik = cueK >= 1 ? 1 : 0;
    A1.palm = null; A1.curl = 0.2;
    // den andre armen følger klippet; når hun sover henger den rett ned
    A0.grip = null; A0.palm = null; A0.curl = 0.2;
    A0.ik = sleepK;
    A0.free.set(-0.27, SH_Y - 0.6, 0.08);
    // hun ser på deg; når hun danser følger hodet dansen, og når hun sover henger det
    aim = asleep || danceK > 0 || cheerK > 0 ? 0 : 2;
    aimYaw = 0; aimPitch = -lookA;
    bodyW.twist = 0;
    bodyW.lean = sleepK * (0.1 + Math.sin(t * 0.9) * 0.015);
    if (!aim) { bodyW.yaw = asleep ? 0.2 : 0; bodyW.pitch = asleep ? 0.6 + Math.sin(t * 0.9) * 0.05 : -lookA * 0.5; }
    bodyW.roll = asleep ? 0.22 : 0;
  }

  // Glorien («uskyldig»)
  const halo = add(new THREE.TorusGeometry(0.3, 0.035, 10, 40), new THREE.MeshStandardMaterial({ color: '#ffe55c', emissive: '#ffd21f', emissiveIntensity: 1.6, roughness: 0.3 }), 0, 2.75, 0);
  halo.rotation.x = Math.PI / 2 - 0.18;
  halo.castShadow = false;
  halo.scale.setScalar(0.001);

  return {
    group: g,
    headTop: new THREE.Vector3(0, 2.95, 0),
    /** Til feilsøking i utviklingsmodus. */
    get dbg() { return { rig, spec, body, fig, figPos, figQuat, tin, glass, BOTTLES, cue, u: () => (lastT - t0) % CYCLE, seek: (u: number) => { t0 = lastT - u; } }; },
    setHalo(on: boolean) { haloOn = on; },
    /** Vipp hodet litt bakover når kameraet står høyere enn henne. */
    lookUp(a: number) { lookA = a; },
    wave(t: number, seconds = 2.4) { waveUntil = t + seconds; },
    /** Jubler med begge armene (når hun vinner). */
    cheer(t: number, seconds = 4) { cheerUntil = t + seconds; },
    /** Lag akkurat denne drinken nå; done kalles når den står ferdig pyntet. */
    order(look: { drink: string; mix: string; garnish: string }, done: () => void) { custom = look; served = done; t0 = -1; prevU = 0; lastCube = -1; cubes.forEach(c => (c.visible = false)); },
    /** Stengt: hun står og sover. */
    setSleep(on: boolean) { asleep = on; },
    /** Danser når musikken er på. */
    setDance(on: boolean, _beat: number) { dancing = on; },
    /** I baren: køen bort, bartenderutstyret fram. */
    setShaking(on: boolean) {
      shaking = on;
      bar.visible = on;
      cue.visible = !on && !!rig;
      t0 = -1; round = -1;
      waveK = danceK = cheerK = 0;
      tinPos.copy(TIN_REST); tinQ.identity();
      tin.position.copy(TIN_REST); tin.quaternion.identity();
      BOTTLES.forEach(b => { b.g.position.copy(b.rest); b.g.quaternion.identity(); });
      cubes.forEach(c => (c.visible = false));
      if (rig) for (const a of rig.arms) { a.gid = 0; a.gk = 0; }
    },
    update(t: number, dt: number) {
      lastT = t;
      haloT = clamp(haloT + (haloOn ? dt : -dt) * 2.2, 0, 1);
      halo.scale.setScalar(Math.max(0.001, easeOutBack(haloT)));
      halo.position.y = 2.75 + Math.sin(t * 2.6) * 0.04;
      if (!rig) return;
      const r = rig;
      // klippet først (fra det klippet selv satte forrige ramme), så det vi legger oppå
      r.touched.forEach((b, i) => b.quaternion.copy(r.saved[i]));
      if (shaking) bartend(t, dt); else stand(t, dt);
      const sm = (x: number) => x * x * (3 - 2 * x);
      const wCheer = shaking ? 0 : sm(cheerK), wWave = shaking ? 0 : sm(waveK) * (1 - wCheer), wDance = shaking ? 0 : sm(danceK) * (1 - wWave - wCheer);
      r.act.cheer.setEffectiveWeight(wCheer);
      r.act.wave.setEffectiveWeight(wWave);
      r.act.dance.setEffectiveWeight(wDance);
      // bak disken og når hun sover står hun roligere (resten av vekta er den rette hvilestillingen)
      r.act.idle.setEffectiveWeight(Math.max(0, 1 - wCheer - wWave - wDance) * (shaking ? 0.45 : 1 - sleepK * 0.35));
      r.act.idle.timeScale = asleep ? 0.3 : shaking ? 0.55 : 1;
      r.mixer.update(dt);
      r.touched.forEach((b, i) => r.saved[i].copy(b.quaternion));
      solveBody(dt);
      solveArm(0, dt);
      solveArm(1, dt);
    },
  };
}
