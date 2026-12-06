import * as THREE from 'three';
import { mat, easeOutBack, clamp } from './util';
import { rattle, clink, trickle, clack } from './sound';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Hvor høyt Pim står løftet bak disken i baren (disken skal være i hoftehøyde). */
export const BAR_LIFT = 0.42;
/** Hvor langt bak forkanten av disken hun står. */
export const BAR_BACK = 1.25;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ss = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const UP = V3(0, 1, 0);

/** Et grep: tingen (sted + retning), hvilken side av den håndflata ligger mot, hvor langt opp på den, og hvor tykk den er. */
type Grip = { id: number; p: THREE.Vector3; q: THREE.Quaternion; side: THREE.Vector3; along: number; rad: number; free?: number };
/** Hva en arm skal gjøre denne ramma. */
type Spec = { ik: number; free: THREE.Vector3; palm: THREE.Vector3 | null; grip: Grip | null; lock: number; curl: number };
type Arm = {
  sh: THREE.Object3D; up: THREE.Object3D; fo: THREE.Object3D; ha: THREE.Object3D;
  L1: number; L2: number; palm: number; seg: number; h: number; cs: number;
  upQ0: THREE.Quaternion; upD0: THREE.Vector3; foL0: THREE.Quaternion; foAx: THREE.Vector3; haL0: THREE.Quaternion;
  handOff: THREE.Quaternion;
  fingers: { b: THREE.Object3D; q0: THREE.Quaternion; ax: THREE.Vector3; k: number }[];
  w: number; gk: number; gt: number; gid: number; curl: number; W: THREE.Vector3; V: THREE.Vector3; Tp: THREE.Vector3; Q: THREE.Quaternion; ex: number; gap: number;
  gS: THREE.Vector3; hasS: boolean; // sida av tingen hånda tok tak på (i tingens eget rom)
  E: THREE.Vector3; hasE: boolean; // albuen (glattet), så hånda kan legges i forlengelsen av underarmen
};

/**
 * Pim som animasjonsfigur. 3D-modellen er laget fra Fredriks tegning av henne og har et vanlig menneskeskjelett
 * (44 ledd med fingre). Kroppen spiller utsnitt av ferdige bevegelsesklipp (stå, vinke, danse, juble), valgt så hun
 * står vendt mot deg. Armene kan i tillegg styres mot et punkt (skulder, albue og håndledd regnes ut), hånda
 * strekker seg rolig fram til tingen før den griper, og fingrene lukker seg rundt det hun holder.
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
  /** Et bein: lår, legg og fot, og om foten står i gulvet akkurat nå. */
  type Leg = { up: THREE.Object3D; lo: THREE.Object3D; foot: THREE.Object3D; toe: THREE.Object3D; down: boolean; planted: boolean; anchor: THREE.Vector3; rel: number; step: number; from: THREE.Vector3; cur: THREE.Vector3; yaw: number; yawFrom: number; len: number };
  let rig: {
    mixer: THREE.AnimationMixer; act: Record<string, THREE.AnimationAction>;
    spine: THREE.Object3D[]; neck: THREE.Object3D; head: THREE.Object3D; headQ0: THREE.Quaternion; arms: Arm[];
    touched: THREE.Object3D[]; saved: THREE.Quaternion[]; dur: Record<string, number>; legs: Leg[];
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
  const tA = V3(), tB = V3(), tC = V3(), S = V3(), F = V3(), K = V3(), N = V3(), Wt = V3(), nrm = V3(), axis = V3(), upDir = V3(), foDir = V3(), pole = V3();
  /** Retningen som har fingrene langs F, tommelsida langs K og håndflata mot N. */
  const frame = (f: THREE.Vector3, k: THREE.Vector3, n: THREE.Vector3, h: number, out: THREE.Quaternion) =>
    out.setFromRotationMatrix(bm.makeBasis(f, k, tA.copy(n).multiplyScalar(h)));
  const qUp = new THREE.Quaternion(), qFo = new THREE.Quaternion(), qT = new THREE.Quaternion(), hl = new THREE.Quaternion(), tw = new THREE.Quaternion(), qS = new THREE.Quaternion();
  const QI = new THREE.Quaternion();

  // ---- Ansiktet. Modellen har ingen ledd i ansiktet, så uttrykkene lages slik:
  // munnen formes (to former oppå nettet: smil og åpen munn), og øyelokkene tegnes oppå teksturen der øynene er.
  // Målene er i modellens egne mål (1,6 høy, ansiktet mot +z).
  const faceU = { value: new THREE.Vector4() }; // venstre øye lukket, høyre øye lukket, glad bue, åpen munn
  let faceMesh: THREE.SkinnedMesh | null = null;
  const jewels: THREE.Object3D[] = [];
  /** Utseendet etter bildene av Pim: x = hårfargen (0 = som tegnet, 1 = lyst brunt med rosa lengder), y = røde lepper, z = vis hårmasken (feilsøking). */
  const lookU = { value: new THREE.Vector4(1, 1, 0, 0) };
  /** Kantlys om kvelden (styrke): rosa på den ene sida, blått på den andre, som fra neonskiltene. */
  const rimU = { value: 0 };
  /** Blikket (x, y: hvor pupillene ser, -1 til 1) og svingen i hestehalen (i modellens mål). */
  const gazeU = { value: new THREE.Vector2() }, swayU = { value: new THREE.Vector3() };
  /** Øyevippene: buen langs det øvre øyelokket (høyde, helning utover, løft) og hvor sterkt de tegnes. */
  const lashU = { value: new THREE.Vector4(0.62, 0.31, -0.28, 1) };
  const FACE_GLSL = /* glsl */`
  #ifdef USE_MAP
  {
    float front = step(0.09, vRest.z);
    // blikket: det malte øyet flyttes litt innenfor øyeåpningen
    {
      float ex = vRest.x + 0.0006;
      vec2 e = vec2((abs(ex) - 0.03756) / 0.0235, (vRest.y - 1.3942) / 0.0125);
      // bare der øyet ligger i ansiktsfeltet i teksturen (småflater andre steder i bildet ville hentet feil farge)
      float w = front * (1.0 - smoothstep(0.35, 0.95, length(e))) * step(0.37, vMapUv.x) * step(vMapUv.x, 0.6) * step(vMapUv.y, 0.285);
      diffuseColor.rgb = texture2D(map, vMapUv - uGaze * 0.0045 * w).rgb; // (i teksturen går v nedover, som blikket)
    }
    // håret: alt som følger hodet og ikke er hud, får ny farge (mørkt blir lyst brunt, det rosa blir lysere rosa)
    {
      vec3 c = diffuseColor.rgb;
      float r = max(c.r, 0.001);
      // ikke leppene, nesa og øynene; brynene farges for seg (mørkere enn håret)
      vec2 eb = vec2(abs(abs(vRest.x + 0.0006) - 0.03756) / 0.027, abs(vRest.y - 1.3942) / 0.012);
      float inFace = front * max(step(abs(vRest.x), 0.06) * step(1.3, vRest.y) * step(vRest.y, 1.376), step(max(eb.x, eb.y), 1.0));
      float brow = front * step(abs(vRest.x), 0.066) * step(1.4062, vRest.y) * step(vRest.y, 1.44);
      // i ansiktet er grensa strengere, ellers tas rødmen i kinnene for hår
      float onFace = front * step(abs(vRest.x), 0.095) * step(1.3, vRest.y) * step(vRest.y, 1.44);
      float skinAt = mix(0.22, 0.17, onFace);
      float hair = smoothstep(0.03, 0.12, vHair) * (1.0 - smoothstep(skinAt, skinAt + mix(0.14, 0.08, onFace), c.g / r)) * (1.0 - inFace);
      float pk = smoothstep(0.08, 0.18, c.b / r);
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float sh = clamp(lum / mix(0.04, 0.235, pk), 0.45, mix(1.35, 1.05, pk));
      vec3 nc = mix(mix(vec3(0.40, 0.21, 0.09), vec3(0.24, 0.11, 0.045), brow), vec3(0.80, 0.26, 0.40), pk * (1.0 - brow)) * sh;
      diffuseColor.rgb = mix(c, nc, hair * uLook.x);
      if (uLook.z > 0.5) diffuseColor.rgb = mix(c, vec3(1.0, 0.0, 1.0), hair);
      // leppene: rødere
      float lips = front * step(abs(vRest.x), 0.036) * step(1.3, vRest.y) * step(vRest.y, 1.342) * (1.0 - smoothstep(0.2, 0.34, c.g / r));
      diffuseColor.rgb = mix(diffuseColor.rgb, c * vec3(0.95, 0.5, 0.55), lips * uLook.y);
    }
    // øyevipper: en tykkere mørk kant langs det øvre øyelokket, tykkest ytterst
    // (enkeltvipper ble prøvd, men de forsvinner i folden i øyelokket)
    {
      float ex = vRest.x + 0.0006;
      vec2 e = vec2((abs(ex) - 0.03756) / 0.0235, (vRest.y - 1.3942) / 0.0125);
      if (front > 0.5 && abs(e.x) < 1.9 && e.y > -0.6 && e.y < 2.4) {
        float xx = clamp(e.x, -1.0, 1.05);
        float yU = uLash.x * sqrt(max(0.0, 1.0 - xx * xx * 0.9)) + uLash.y * xx + uLash.z;
        float outer = smoothstep(-0.9, 1.0, e.x);
        float dy = e.y - yU;
        float band = smoothstep(-0.07, 0.0, dy) * (1.0 - smoothstep(mix(0.1, 0.3, outer), mix(0.18, 0.42, outer), dy)) * step(e.x, 1.08) * smoothstep(-0.95, -0.6, e.x);
        // en liten vinge ytterst, der vippene samler seg
        vec2 m = e * vec2(0.0235, 0.0125), wa = vec2(0.95, uLash.x * 0.31 + uLash.y * 0.95 + uLash.z + 0.12) * vec2(0.0235, 0.0125);
        vec2 wdir = normalize(vec2(0.82, 0.57));
        float wh = clamp(dot(m - wa, wdir) / 0.0075, 0.0, 1.0);
        float lash = 1.0 - smoothstep(mix(0.0016, 0.0002, wh) * 0.6, mix(0.0016, 0.0002, wh), length(m - wa - wdir * 0.0075 * wh));
        // når øyet lukkes, tegner øyelokket sin egen vippestrek
        float openK = 1.0 - smoothstep(0.05, 0.4, ex < 0.0 ? uFace.x : uFace.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.015, 0.012), max(band, lash) * uLash.w * openK);
        if (uLook.z > 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0, 1.0, 0.0), max(band, lash));
      }
    }
    // øyelokk: hud tegnes over øyet ovenfra (og nedenfra når det lukkes helt), med en mørk vippestrek i kanten
    float sx = vRest.x + 0.0006;
    vec2 d = vec2((abs(sx) - 0.03756) / 0.0235, (vRest.y - 1.3942) / 0.0125);
    float cl = sx < 0.0 ? uFace.x : uFace.y;
    if (front > 0.5 && cl > 0.001 && abs(d.x) < 1.3 && abs(d.y) < 1.5) {
      float inside = 1.0 - smoothstep(0.9, 1.15, length(d));
      float bow = 1.0 - d.x * d.x;
      float L = mix(-0.15 - 0.3 * bow, -0.5 + 0.65 * bow, uFace.z);
      float yT = mix(1.5, L, cl), yB = mix(-1.5, L, smoothstep(0.55, 1.0, cl));
      float cover = inside * clamp(smoothstep(yT - 0.08, yT + 0.08, d.y) + 1.0 - smoothstep(yB - 0.08, yB + 0.08, d.y), 0.0, 1.0);
      vec3 skin = texture2D(map, sx < 0.0 ? vec2(0.4233, 0.1455) : vec2(0.5249, 0.1455)).rgb;
      float line = inside * (1.0 - smoothstep(0.1, 0.24, abs(d.y - yT))) * smoothstep(0.15, 0.5, cl) * (1.0 - smoothstep(0.7, 1.0, abs(d.x)));
      diffuseColor.rgb = mix(diffuseColor.rgb, skin * 0.97, cover);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.02, 0.015), line * 0.9);
    }
    // munnen innvendig: flatene mellom leppene strekkes når munnen åpnes, og farges mørke (med tenner øverst)
    float qx = vRest.x / 0.031;
    float mx = clamp(1.0 - qx * qx, 0.0, 1.0);
    float gap = smoothstep(0.03, 0.2, vLow) * (1.0 - smoothstep(0.8, 0.97, vLow));
    float inMouth = gap * front * step(1.29, vRest.y) * step(vRest.y, 1.34) * smoothstep(0.02, 0.2, uFace.w * mx * mx);
    float teeth = (1.0 - smoothstep(0.2, 0.32, vLow)) * step(abs(vRest.x), 0.02) * smoothstep(0.3, 0.6, uFace.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.09, 0.015, 0.02), vec3(0.85, 0.82, 0.78), teeth), inMouth);
  }
  #endif
  `;
  function setupFace(mesh: THREE.SkinnedMesh) {
    const g = mesh.geometry, p = g.attributes.position, n = p.count;
    const smile = new Float32Array(n * 3), open = new Float32Array(n * 3), low = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z < 0.07 || y < 1.26 || y > 1.4 || Math.abs(x) > 0.08) continue; // bare forsiden av ansiktet
      const ax = Math.abs(x), sd = x < 0 ? -1 : 1;
      // smil: munnvikene opp, ut og litt bakover, og kinnene løfter seg
      const wc = Math.exp(-((Math.hypot(ax - 0.029, y - 1.3245) / 0.016) ** 2)), wk = Math.exp(-((Math.hypot(ax - 0.042, y - 1.347) / 0.022) ** 2));
      smile[i * 3] = sd * (0.0065 * wc + 0.001 * wk); smile[i * 3 + 1] = 0.0075 * wc + 0.003 * wk; smile[i * 3 + 2] = -0.004 * wc + 0.002 * wk;
      // åpen munn: alt under leppelinja (underleppe og hake) går ned, overleppa løfter seg så vidt
      const cut = 1.3228 + 0.004 * clamp((ax - 0.02) / 0.012, 0, 1) ** 2;
      const wx = clamp(1 - (ax / 0.031) ** 2, 0, 1) ** 2;
      if (y < cut) {
        low[i] = 1;
        const lip = ss(1.3, 1.318, y), w = ss(1.268, 1.298, y) * (lip * wx + (1 - lip) * 0.85 * clamp(1 - (ax / 0.06) ** 2, 0, 1));
        open[i * 3 + 1] = -0.022 * w; open[i * 3 + 2] = -0.005 * w;
      } else if (y < 1.336) open[i * 3 + 1] = 0.002 * wx * (1 - ss(1.326, 1.336, y));
    }
    g.morphAttributes.position = [new THREE.Float32BufferAttribute(smile, 3), new THREE.Float32BufferAttribute(open, 3)];
    g.morphTargetsRelative = true;
    g.setAttribute('aLow', new THREE.Float32BufferAttribute(low, 1));
    // hvor mye hvert punkt følger hodet (håret og hestehalen gjør det, klærne gjør det ikke)
    const hair = new Float32Array(n), si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const headB = new Set(mesh.skeleton.bones.map((b, i) => (/Head/.test(b.name) ? i : -1)).filter(i => i >= 0));
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if (headB.has(si.getComponent(i, j))) hair[i] += sw.getComponent(i, j);
    g.setAttribute('aHair', new THREE.Float32BufferAttribute(hair, 1));
    // hestehalen: jo lenger fra hodet, jo mer svinger den
    const tail = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (hair[i] < 0.03) continue;
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const out = Math.max(ss(-0.05, -0.09, z), ss(0.095, 0.115, Math.abs(x)));
      tail[i] = out * ss(0.125, 0.33, Math.hypot(x, y - 1.39, z - 0.03)) * ss(0.03, 0.3, hair[i]);
    }
    g.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 1));
    mesh.updateMorphTargets();
    const mm = mesh.material as THREE.MeshStandardMaterial;
    mm.onBeforeCompile = sh => {
      sh.uniforms.uFace = faceU; sh.uniforms.uLook = lookU; sh.uniforms.uGaze = gazeU; sh.uniforms.uLash = lashU; sh.uniforms.uSway = swayU; sh.uniforms.uRim = rimU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLow;\nattribute float aHair;\nattribute float aTail;\nuniform vec3 uSway;\nvarying float vLow;\nvarying float vHair;\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLow = aLow;\nvHair = aHair;\nvRest = position;\ntransformed += uSway * aTail;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec4 uFace;\nuniform vec4 uLook;\nuniform vec4 uLash;\nuniform vec2 uGaze;\nvarying float vLow;\nvarying float vHair;\nvarying vec3 vRest;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + FACE_GLSL)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6); totalEmissiveRadiance += uRim * rimF * mix(vec3(0.25, 0.55, 1.0), vec3(1.0, 0.3, 0.62), smoothstep(-0.25, 0.25, normal.x)) * smoothstep(-0.6, 0.1, normal.y); }');
    };
    mm.customProgramCacheKey = () => 'pim-ansikt';
    faceMesh = mesh;
  }
  // Det hun vil vise akkurat nå (settes hver ramme av det hun holder på med), og det ansiktet faktisk viser
  const want = { smile: 0, open: 0, happy: 0, close: 0, wink: 0 }, face = { smile: 0, open: 0, happy: 0, close: 0, wink: 0 };
  let faceForce: Partial<typeof want> | null = null;
  let blinkAt = 2, blinkT = -9, reactKind = '', reactAt = -1, reactSecs = 0;
  let talkAt = -1, talkSecs = 0; // hun snakker (munnen går) så lenge
  const gaze = { x: 0, y: 0 }, gazeW = { x: 0, y: 0 };
  const sway = V3(), swayV = V3(), headWas = V3(), headNow = V3();
  let headYawWas = 0, swayReady = false, swayGain = 1;
  function faceUpdate(t: number, dt: number) {
    if (!faceMesh) return;
    // korte reaksjoner: overrasket (munnen faller opp) eller lur (smil og et blunk med ett øye)
    if (reactAt >= 0) {
      const v = t - reactAt;
      if (v > reactSecs) reactAt = -1;
      else if (v >= 0 && want.close < 0.5) { // sover hun, reagerer hun ikke
        const k = ss(0, 0.12, v) * (1 - ss(reactSecs - 0.3, reactSecs, v));
        if (reactKind === 'surprise') { want.open = Math.max(want.open, 0.85 * k); want.smile *= 1 - k; want.happy *= 1 - k; }
        else { want.smile = Math.max(want.smile, k); want.wink = Math.max(want.wink, ss(0.2, 0.3, v) * (1 - ss(0.65, 0.8, v))); }
      }
    }
    // snakker: munnen åpner og lukker seg i ujevn takt (ikke så mye at tennene blinker)
    if (talkAt >= 0) {
      const v = t - talkAt;
      if (v > talkSecs) talkAt = -1;
      else if (v >= 0 && want.close < 0.5) {
        const syl = Math.max(0, Math.sin(v * 17) * 0.6 + Math.sin(v * 7.3 + 1) * 0.4);
        want.open = Math.max(want.open, (0.06 + 0.2 * syl) * ss(0, 0.1, v) * (1 - ss(talkSecs - 0.15, talkSecs, v)));
      }
    }
    if (faceForce) Object.assign(want, faceForce);
    // blunker av seg selv, men ikke mens øynene er lukket, smiler eller hun er overrasket
    let bl = 0;
    const gaping = reactAt >= 0 && reactKind === 'surprise'; // store øyne når hun er overrasket
    if (want.close < 0.5 && want.happy < 0.5 && !gaping) {
      if (t > blinkAt) { blinkT = t; blinkAt = t + (Math.random() < 0.2 ? 0.35 : 2.2 + Math.random() * 3.5); }
      const v = t - blinkT;
      if (v >= 0 && v < 0.24) bl = v < 0.08 ? v / 0.08 : 1 - (v - 0.08) / 0.16;
    } else blinkAt = t + 0.8;
    const k = 1 - Math.exp(-12 * dt), kf = 1 - Math.exp(-22 * dt);
    face.smile += (want.smile - face.smile) * k; face.open += (want.open - face.open) * kf;
    face.happy += (want.happy - face.happy) * k; face.close += (Math.max(want.close, want.happy) - face.close) * k; face.wink += (want.wink - face.wink) * kf;
    const inf = faceMesh.morphTargetInfluences!;
    inf[0] = face.smile; inf[1] = face.open;
    faceU.value.set(Math.max(face.close, bl), Math.max(face.close, bl, face.wink), face.happy, face.open);
    // øynene går først dit hun vil se, hodet kommer etter
    const kg = 1 - Math.exp(-18 * dt);
    gaze.x += (gazeW.x - gaze.x) * kg; gaze.y += (gazeW.y - gaze.y) * kg;
    gazeU.value.set(gaze.x, gaze.y);
    // hestehalen henger etter når hodet flytter og snur seg, og svinger ut igjen som en pendel
    if (rig) {
      figPos(rig.head, headNow);
      tA.set(0, 0, 1).applyQuaternion(figQuat(rig.head, tq));
      const yaw = Math.atan2(tA.x, tA.z);
      if (swayReady && dt > 0) {
        const dx = clamp(headNow.x - headWas.x, -0.05, 0.05), dy = clamp(headNow.y - headWas.y, -0.05, 0.05), dz = clamp(headNow.z - headWas.z, -0.05, 0.05), dyaw = clamp(yaw - headYawWas, -0.2, 0.2);
        swayV.x += -dx * 9 - dyaw * 1.1; swayV.y += -dy * 5; swayV.z += -dz * 9;
        const h = Math.min(dt, 0.033);
        swayV.addScaledVector(sway, -55 * h).multiplyScalar(Math.exp(-3.2 * h));
        sway.addScaledVector(swayV, h);
        sway.x = clamp(sway.x, -0.045, 0.045); sway.y = clamp(sway.y, -0.015, 0.025); sway.z = clamp(sway.z, -0.035, 0.035); // mer enn dette strekker håret der det ligger mot skulderen
      }
      headWas.copy(headNow); headYawWas = yaw; swayReady = true;
      swayU.value.copy(sway).multiplyScalar(swayGain / SCALE);
      swayU.value.x += Math.sin(t * 1.3) * 0.003; // litt liv også når hun står stille
    }
  }

  const onModel: Parameters<GLTFLoader['load']>[1] = gltf => {
    const model = gltf.scene;
    model.scale.setScalar(SCALE);
    fig.add(model);
    stage = model;
    const bones = new Map<string, THREE.Object3D>();
    model.traverse(o => {
      bones.set(o.name.replace(/^mixamorig:?/, ''), o);
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.frustumCulled = false;
        const mm = m.material as THREE.MeshStandardMaterial;
        mm.roughness = 0.75; mm.metalness = 0;
        if (m.isSkinnedMesh) setupFace(m);
      }
    });
    const B = (n: string) => { const b = bones.get(n); if (!b) throw new Error('Pim mangler leddet ' + n); return b; };

    // Klippene: bare utsnittene der hun står vendt mot deg. Fingrene styres herfra (ikke av klippene).
    const hips = B('Hips'), hipsQ0i = hips.quaternion.clone().invert();
    const act: Record<string, THREE.AnimationAction> = {}, dur: Record<string, number> = {};
    const mixer = new THREE.AnimationMixer(model);
    const FPS = 12, qk = new THREE.Quaternion(), qy = new THREE.Quaternion(), q1 = new THREE.Quaternion(), fw = V3();
    /**
     * win = utsnittet (sekunder i klippet), yaw = hvor mye av snuingen som beholdes, travel = hvor mye hun flytter seg,
     * off = liten ekstra dreining, seam = slutten jevnes mot starten så utsnittet kan gå i ring.
     */
    const CLIPS: Record<string, { win: [number, number]; yaw: number; travel: number; off?: number; seam?: number }> = {
      idle: { win: [4.08, 5.17], yaw: 1, travel: 1, off: 0.06 },  // den rolige delen av «står og prater»
      wave: { win: [1.58, 4.0], yaw: 1, travel: 1 },              // armen oppe, vinker, og ned igjen
      cheer: { win: [0, 2.75], yaw: 0.35, travel: 1 },            // hopper med armene i været (før hun vrir seg bort)
      dance: { win: [0, 6.83], yaw: 1, travel: 1, seam: 0.42 }, // før hun snurrer rundt
    };
    for (const src of gltf.animations) {
      const cf = CLIPS[src.name];
      if (!cf) continue;
      const clip = THREE.AnimationUtils.subclip(src, src.name, Math.round(cf.win[0] * FPS) - 0.5, Math.round(cf.win[1] * FPS) + 0.5, FPS);
      const part = (tr: THREE.KeyframeTrack) => { const dot = tr.name.lastIndexOf('.'); return [tr.name.slice(0, dot).replace(/^mixamorig:?/, ''), tr.name.slice(dot + 1)]; };
      clip.tracks = clip.tracks.filter(tr => {
        const [n, prop] = part(tr);
        return prop !== 'scale' && !/Hand(Thumb|Middle|Index|Ring|Pinky)/.test(n) && (prop !== 'position' || n === 'Hips');
      });
      // Hofta: snu utsnittet så hun i snitt står vendt rett fram, og demp snuingen underveis
      let turn = 0;
      for (const tr of clip.tracks) {
        const [n, prop] = part(tr), v = tr.values;
        if (n !== 'Hips' || prop !== 'quaternion') continue;
        const yaw: number[] = [];
        for (let i = 0; i < v.length; i += 4) {
          fw.set(0, 0, 1).applyQuaternion(qk.fromArray(v, i).multiply(hipsQ0i));
          let y = Math.atan2(fw.x, fw.z);
          if (yaw.length) y += Math.round((yaw[yaw.length - 1] - y) / (2 * Math.PI)) * 2 * Math.PI;
          yaw.push(y);
        }
        turn = -yaw.reduce((a, b) => a + b, 0) / yaw.length + (cf.off ?? 0);
        yaw.forEach((y, i) => qk.fromArray(v, i * 4).premultiply(qy.setFromAxisAngle(UP, (y + turn) * cf.yaw - y)).toArray(v, i * 4));
      }
      for (const tr of clip.tracks) {
        const [n, prop] = part(tr), v = tr.values;
        if (n !== 'Hips' || prop !== 'position') continue;
        // rundt midten av der hun står (da sklir ikke føttene når klippet blandes inn)
        const co = Math.cos(turn), si = Math.sin(turn);
        let mx = 0, mz = 0;
        for (let i = 0; i < v.length; i += 3) { mx += v[i]; mz += v[i + 2]; }
        mx /= v.length / 3; mz /= v.length / 3;
        for (let i = 0; i < v.length; i += 3) {
          const dx = (v[i] - mx) * cf.travel, dz = (v[i + 2] - mz) * cf.travel;
          v[i] = hips.position.x + dx * co + dz * si;
          v[i + 2] = hips.position.z - dx * si + dz * co;
        }
      }
      if (cf.seam) for (const tr of clip.tracks) {
        const v = tr.values, tm = tr.times, st = v.length / tm.length, end = tm[tm.length - 1];
        for (let j = 1; j < tm.length; j++) {
          const w = ss(end - cf.seam, end, tm[j]);
          if (w <= 0) continue;
          if (st === 4) qk.fromArray(v, j * 4).slerp(q1.fromArray(v, 0), w).toArray(v, j * 4);
          else for (let c = 0; c < st; c++) v[j * st + c] += (v[c] - v[j * st + c]) * w;
        }
      }
      const a = mixer.clipAction(clip);
      if (clip.name === 'idle') a.setLoop(THREE.LoopPingPong, Infinity);
      if (clip.name === 'wave' || clip.name === 'cheer') a.timeScale = 0; // tida settes herfra
      a.play();
      a.setEffectiveWeight(clip.name === 'idle' ? 1 : 0);
      act[clip.name] = a;
      dur[clip.name] = clip.duration;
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
        handOff, fingers, w: 0, gk: 0, gt: 0, gid: 0, curl: 0.3, W: pHa.clone(), V: V3(), Tp: pHa.clone(), Q: haQ0.clone(), ex: 0, gap: 0, E: V3(), hasE: false, gS: V3(), hasS: false,
      } as Arm;
    });
    const spine = [B('Spine'), B('Spine1'), B('Spine2')], neck = B('Neck'), head = B('Head');
    const legs: Leg[] = ['Left', 'Right'].map(sd => ({ up: B(sd + 'UpLeg'), lo: B(sd + 'Leg'), foot: B(sd + 'Foot'), toe: B(sd + 'ToeBase'), down: false, planted: false, anchor: V3(), rel: 0, step: -1, from: V3(), cur: V3(), yaw: 0, yawFrom: 0, len: 0 }));
    const touched = [...spine, neck, head, ...arms.flatMap(a => [a.up, a.fo, a.ha]), ...legs.flatMap(l => [l.up, l.lo, l.foot])];
    rig = { mixer, act, spine, neck, head, headQ0: figQuat(head, new THREE.Quaternion()).invert(), arms, touched, saved: touched.map(b => b.quaternion.clone()), dur, legs };
    // Smykker, som på bildene av henne: perlekjede og en perle i hvert øre. Litt større enn ekte, ellers synes de ikke.
    const pearl = new THREE.MeshStandardMaterial({ color: '#f7f0e8', roughness: 0.22, metalness: 0.05 });
    const wear = (o: THREE.Object3D, x: number, y: number, z: number, bone: THREE.Object3D) => {
      o.position.set(x, y, z).multiplyScalar(SCALE); o.scale.setScalar(SCALE);
      fig.add(o); fig.updateWorldMatrix(true, true); bone.attach(o); jewels.push(o);
    };
    const NB = 24, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0055, 10, 8), pearl, NB);
    for (let i = 0; i < NB; i++) {
      const a = (i / NB) * Math.PI * 2;
      beads.setMatrixAt(i, bm.makeTranslation(0.063 * Math.sin(a), 1.252 - 0.014 * Math.cos(a), 0.014 + 0.061 * Math.cos(a)));
    }
    beads.frustumCulled = false;
    wear(beads, 0, 0, 0, neck);
    for (const sx of [-1, 1]) wear(new THREE.Mesh(new THREE.SphereGeometry(0.0075, 12, 10), pearl), sx * 0.081, 1.338, 0.03, head);
  };
  // Modellen er stor (3,3 MB). På dårlig nett prøver vi igjen noen ganger, og én gang til når nettet kommer tilbake.
  // Går det likevel ikke, sier vi fra (main.ts viser en lenke til den vanlige siden).
  let tries = 0;
  const loadModel = () => new GLTFLoader().load(`${import.meta.env.BASE_URL}models/pim.glb`, g => { onModel(g); dispatchEvent(new Event('kira-pim-ok')); }, undefined, () => {
    if (++tries < 4) { setTimeout(loadModel, 1500 * tries); return; }
    dispatchEvent(new Event('kira-pim-feil'));
    addEventListener('online', () => { tries = 0; loadModel(); }, { once: true });
  });
  loadModel();

  // ---------- Det hun vil denne ramma (settes av stå/bartender, utføres av solve) ----------
  const spec: Spec[] = [0, 1].map(() => ({ ik: 0, free: V3(), palm: null, grip: null, lock: 0, curl: 0.25 }));
  /** Raske tillegg til ryggen (takten i shakingen), uten demping. */
  const fast = { lean: 0, twist: 0 };
  const body = { lean: 0, twist: 0, yaw: 0, pitch: 0, roll: 0 }, bodyW = { lean: 0, twist: 0, yaw: 0, pitch: 0, roll: 0 };
  const focus = V3(), headAt = V3();
  /** Hvor hun ser: 0 = som klippet, 1 = på punktet focus, 2 = i retningen aimYaw/aimPitch. */
  let aim = 0, aimYaw = 0, aimPitch = 0, aimW = 1;
  // Det som får henne til å se et annet sted enn på deg: kula som ruller, der du tar på skjermen, og små blikk rundt i rommet
  const watchP = V3(); let watchUntil = -1;
  let attX = 0, attY = 0, attUntil = -1;
  let glanceAt = 6, glanceEnd = -1, glanceYaw = 0, glancePitch = 0;
  // vekta flyttes fra den ene foten til den andre innimellom
  let shift = 0, shiftW = 0.03, shiftAt = 5; // aimW = hvor mye av hodet hun styrer selv (resten er klippet)

  /** Skulder, albue og håndledd så hånda havner der den skal, og fingrene rundt det hun holder. */
  function solveArm(i: number, dt: number) {
    const a = rig!.arms[i], sp = spec[i];
    const id = sp.grip ? sp.grip.id : sp.lock;
    if (id !== a.gid) { a.gid = id; a.gk = 0; a.gt = 0; a.hasS = false; }
    // fingrene styres alltid herfra: åpen hånd på vei mot tingen, lukket rundt den når hun har tak
    const curlWant = sp.grip ? (a.gk > 0 ? clamp(a.seg / (sp.grip.rad + 0.02), 0.2, 0.9) : 0.1) : sp.curl;
    a.curl += (curlWant - a.curl) * (1 - Math.exp(-14 * dt));
    for (const f of a.fingers) f.b.quaternion.copy(f.q0).multiply(tq.setFromAxisAngle(f.ax, a.curl * f.k));
    if (a.w < 0.002 && sp.ik <= 0) { a.w = 0; a.ex = 0; a.gk = 0; a.hasE = false; return; }
    if (a.w < 0.002) { figPos(a.ha, a.W); figQuat(a.ha, a.Q); a.V.set(0, 0, 0); a.Tp.copy(a.W); } // armen tas over fra klippet der den er
    a.w += (sp.ik - a.w) * (1 - Math.exp(-7 * dt));
    figPos(a.up, S);
    let hasQ = false;
    if (sp.grip) {
      const gr = sp.grip;
      K.copy(UP).applyQuaternion(gr.q);
      tB.copy(gr.side).applyQuaternion(gr.q);
      // tingen er rund: hånda tar tak på den sida som gir rett håndledd (fingrene i forlengelsen av underarmen), og blir der
      if (gr.free && a.gk <= 0 && a.hasE) {
        tA.copy(gr.p).sub(a.E); tA.addScaledVector(K, -tA.dot(K));
        if (tA.lengthSq() > 1e-4) {
          tC.crossVectors(K, tA).normalize();
          if (F.crossVectors(tC, K).dot(tA) * a.h < 0) tC.negate();
          a.gS.copy(tB).lerp(tC, gr.free).normalize().applyQuaternion(qS.copy(gr.q).invert()); a.hasS = true; // free: hvor fritt sida velges (flasker og kø har fast side)
        }
      }
      if (a.hasS) tB.copy(a.gS).applyQuaternion(gr.q);
      N.copy(tB).negate();
      F.crossVectors(K, N).multiplyScalar(a.h);
      Wt.copy(gr.p).addScaledVector(K, gr.along).addScaledVector(tB, gr.rad + PALM_T).addScaledVector(F, -a.palm);
      frame(F, K, N, a.h, qT).multiply(a.handOff);
      hasQ = true;
    } else if (sp.palm) {
      N.copy(sp.palm).normalize();
      F.copy(sp.free).sub(a.hasE ? a.E : S); // fingrene peker dit underarmen peker, så håndleddet ikke knekker
      F.addScaledVector(N, -F.dot(N)).normalize();
      K.crossVectors(N, F).multiplyScalar(a.h);
      Wt.copy(sp.free).addScaledVector(F, -a.palm);
      frame(F, K, N, a.h, qT).multiply(a.handOff);
      hasQ = true;
    } else Wt.copy(sp.free);
    // Hånda glir mot målet som en dempet fjær: den starter mykt, og bremser mykt
    const om = 10, e = Math.exp(-om * dt);
    tA.copy(a.W).sub(Wt);
    tB.copy(a.V).addScaledVector(tA, om).multiplyScalar(dt);
    a.V.addScaledVector(tB, -om).multiplyScalar(e);
    a.W.copy(Wt).add(tA.add(tB).multiplyScalar(e));
    // Når hånda er framme ved tingen, tar hun tak, og da følger hånda tingen helt nøyaktig
    if (id) { a.gt += dt; if (a.gk > 0 || a.W.distanceTo(Wt) < 0.04 || a.gt > 0.8) a.gk = Math.min(1, a.gk + dt / 0.15); } else a.gk = 0;
    const gs = a.gk * a.gk * (3 - 2 * a.gk);
    if (gs > 0) {
      a.W.lerp(Wt, gs);
      tC.copy(Wt).sub(a.Tp).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 3); // farten til tingen, så hånda slipper mykt
      a.V.lerp(tC, gs);
    }
    a.Tp.copy(Wt);
    const k = 1 - Math.exp(-(9 + 600 * gs * gs * gs) * dt);
    // to ledd: overarm og underarm
    nrm.copy(a.W).sub(S);
    const len = nrm.length(), max = a.L1 + a.L2;
    a.ex = len - max * 0.93;
    a.gap = sp.grip && a.gk >= 1 ? Math.max(0, len - max * 0.995) : 0;
    const L = clamp(len, Math.abs(a.L1 - a.L2) + 0.03, max * 0.995);
    nrm.divideScalar(len || 1);
    const ang = Math.acos(clamp((a.L1 * a.L1 + L * L - a.L2 * a.L2) / (2 * a.L1 * L), -1, 1));
    const hi = ss(0, 0.3, a.W.y - S.y);
    pole.set((i ? 1 : -1) * (0.3 + 0.6 * hi), -1 + 0.5 * hi, -0.25).normalize(); // albuen ned langs sida; ut først når hånda er over skulderen
    axis.crossVectors(nrm, pole).normalize();
    upDir.copy(nrm).applyAxisAngle(axis, ang);
    // albuen skal ligge utenfor ribbeina og ikke bak ryggen: er den på vei inn i kroppen, svinges den ut til sida
    const sx = i ? 1 : -1, pen = Math.max(0, 0.25 - sx * (S.x + upDir.x * a.L1)) * 5 + Math.max(0, -0.06 - (S.z + upDir.z * a.L1)) * 5;
    if (pen > 0) {
      pole.x += sx * pen; pole.z += pen * 0.4;
      axis.crossVectors(nrm, pole).normalize();
      upDir.copy(nrm).applyAxisAngle(axis, ang);
    }
    foDir.copy(nrm).multiplyScalar(L).addScaledVector(upDir, -a.L1).normalize();
    tC.copy(S).addScaledVector(upDir, a.L1);
    if (a.hasE) a.E.lerp(tC, 1 - Math.exp(-12 * dt)); else { a.E.copy(tC); a.hasE = true; }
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
    // håndleddet bøyer seg ikke lenger enn på et menneske
    // (vridningen om underarmen er fri; det er selve knekken som holdes under 75 grader)
    tq.copy(a.haL0).invert().premultiply(hl); // rotasjonen fra hvilestillingen, i underarmens rom
    const pb = tq.x * a.foAx.x + tq.y * a.foAx.y + tq.z * a.foAx.z;
    tw.set(a.foAx.x * pb, a.foAx.y * pb, a.foAx.z * pb, tq.w);
    if (tw.lengthSq() > 1e-6) {
      tw.normalize();
      tq.multiply(qS.copy(tw).invert()); // bare knekken står igjen
      const bend = 2 * Math.acos(Math.min(1, Math.abs(tq.w)));
      if (bend > 1.3) hl.copy(qS.copy(QI).slerp(tq, 1.3 / bend)).multiply(tw).multiply(a.haL0);
    }
    figQuat(a.sh, tq);
    a.up.quaternion.slerp(tq.invert().multiply(qUp), a.w);
    a.fo.quaternion.slerp(tq.copy(qUp).invert().multiply(qFo), a.w);
    a.ha.quaternion.slerp(hl, a.w);
  }

  /** Ryggen lener og vrir seg, hun puster, og hodet ser dit hun jobber. */
  // ---- Føttene. Når hun flytter seg i dansen skal en fot som står i gulvet bli stående der. Kroppen flytter seg
  // over den, og når foten blir hengende for langt etter tar hun et steg. Føtter som dansen selv løfter, er frie.
  const lH = V3(), lK = V3(), lA = V3(), lT = V3(), lAx = V3(), lV1 = V3(), lV2 = V3(), lQ = new THREE.Quaternion(), lFootQ = new THREE.Quaternion();
  let legsOn = false, velX = 0, velZ = 0, lastX = 0, lastZ = 0;
  const lead = V3();
  const STEP_SECS = 0.3, STEP_AT = 0.3, LEAD = 0.16, TOE_DOWN = 0.14, TOE_UP = 0.175; // tåa står i gulvet under dette (i figurens mål)
  const lQ2 = new THREE.Quaternion(), wrapPi = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  /** Flytter foten til T. turn = hvor mye av kroppens dreining foten ikke skal følge (en fot i gulvet vrir seg ikke). */
  function legTo(lg: Leg, T: THREE.Vector3, turn: number) {
    figPos(lg.up, lH); figPos(lg.lo, lK); figPos(lg.foot, lA);
    figQuat(lg.foot, lFootQ);
    const L1 = lK.distanceTo(lH), L2 = lA.distanceTo(lK);
    const d = clamp(lH.distanceTo(T), 0.1, (L1 + L2) * 0.995);
    // kneet: bøy eller strekk til foten når akkurat så langt
    lV1.copy(lA).sub(lK); lV2.copy(lH).sub(lK);
    const cur = lV1.angleTo(lV2), want = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    const yaw = stage ? stage.rotation.y : 0;
    lAx.crossVectors(lV1, lV2);
    if (lAx.lengthSq() < 1e-6 || cur > 3.0) lAx.set(Math.cos(yaw), 0, -Math.sin(yaw)); // rett bein: kneet bøyes framover
    rotFig(lg.lo, lQ.setFromAxisAngle(lAx.normalize(), cur - want));
    // låret: sving hele beinet så foten treffer
    figPos(lg.foot, lA);
    rotFig(lg.up, lQ.setFromUnitVectors(lV1.copy(lA).sub(lH).normalize(), lV2.copy(T).sub(lH).normalize()));
    // foten peker som før
    figQuat(lg.foot, lQ);
    lQ.invert().premultiply(lFootQ);
    if (turn) lQ.premultiply(lQ2.setFromAxisAngle(lV1.set(0, 1, 0), turn));
    rotFig(lg.foot, lQ);
  }
  function solveLegs(dt: number) {
    if (!rig) return;
    const moving = danceK > 0 || Math.hypot(danceOff.x, danceOff.z) > 0.004 || Math.abs(danceOff.y) > 0.01;
    if (!moving && !legsOn) return;
    legsOn = true;
    const yaw = stage ? stage.rotation.y : 0;
    // hvor hun er på vei: et steg settes ned litt foran kroppen, så hun slipper å trippe
    if (dt > 0) { const k = 1 - Math.exp(-8 * dt); velX += ((danceOff.x - lastX) / dt - velX) * k; velZ += ((danceOff.z - lastZ) / dt - velZ) * k; }
    lastX = danceOff.x; lastZ = danceOff.z;
    lead.set(velX, 0, velZ).multiplyScalar(moving ? 0.4 : 0);
    if (lead.length() > LEAD) lead.setLength(LEAD);
    let busy = false;
    rig.legs.forEach((lg, i) => {
      const A = figPos(lg.foot, lg.cur), other = rig!.legs[1 - i];
      if (!lg.len) lg.len = figPos(lg.up, lH).distanceTo(figPos(lg.lo, lK)) + lK.distanceTo(A);
      const drift = Math.hypot(A.x - lg.anchor.x, A.z - lg.anchor.z);
      // etter dansen blir føttene stående til de har tatt et siste steg tilbake på plass
      lg.down = moving ? figPos(lg.toe, lV1).y < (lg.down ? TOE_UP : TOE_DOWN)
        : lg.planted && (lg.step >= 0 || drift > 0.012 || Math.abs(wrapPi(lg.yaw - yaw)) > 0.04);
      if (lg.down && !lg.planted) { lg.planted = true; lg.anchor.copy(A); lg.step = -1; lg.yaw = yaw; }
      else if (!lg.down && lg.planted) { lg.planted = false; lg.rel = 1; }
      if (lg.planted) {
        busy = true;
        let turn = wrapPi(lg.yaw - yaw);
        lT.set(lg.anchor.x, A.y, lg.anchor.z);
        const far = figPos(lg.up, lH).distanceTo(lT) > lg.len * 0.985 && drift > 0.1; // beinet er nesten strakt
        if (lg.step < 0 && other.step < 0 && (far || drift > (moving ? STEP_AT : 0.012) || Math.abs(turn) > (moving ? 0.5 : 0.04))) { lg.step = 0; lg.from.copy(lg.anchor); lg.yawFrom = lg.yaw; }
        if (lg.step >= 0) {
          // et steg: foten løftes i en bue og settes ned der kroppen er nå
          lg.step += dt / STEP_SECS;
          const u = Math.min(1, lg.step), e = u * u * (3 - 2 * u);
          lV2.copy(A).add(lead);
          lT.lerpVectors(lg.from, lV2, e); lT.y = A.y + Math.sin(Math.PI * u) * 0.11;
          turn = wrapPi(lg.yawFrom - yaw) * (1 - e);
          if (u >= 1) { lg.step = -1; lg.anchor.copy(lV2); lg.yaw = yaw; }
        }
        legTo(lg, lT, turn);
      } else if (lg.rel > 0) {
        // foten slipper gulvet mykt
        busy = true;
        lg.rel = Math.max(0, lg.rel - dt / 0.12);
        const k = lg.rel * lg.rel;
        lT.set(lg.anchor.x, A.y, lg.anchor.z).lerp(A, 1 - k);
        legTo(lg, lT, wrapPi(lg.yaw - yaw) * k);
      }
    });
    if (!moving && !busy) legsOn = false;
  }
  function solveBody(t: number, dt: number) {
    const r = rig!;
    const k = 1 - Math.exp(-5 * dt);
    body.lean += (bodyW.lean - body.lean) * k; body.twist += (bodyW.twist - body.twist) * k; body.roll += (bodyW.roll - body.roll) * k;
    const lean = (body.lean + fast.lean) / 3, twist = (body.twist + fast.twist) / 3;
    shift += (shiftW - shift) * (1 - Math.exp(-1.6 * dt));
    const br = Math.sin(t * 1.7), sw = Math.sin(t * 0.53 + 1) * 0.008 + shift; // pust, en liten langsom gynging, og vekta på den ene foten
    rotFig(r.spine[0], tq.setFromEuler(eu.set(lean, twist, sw, 'YXZ')));
    rotFig(r.spine[1], tq.setFromEuler(eu.set(lean - br * 0.01, twist, sw, 'YXZ')));
    rotFig(r.spine[2], tq.setFromEuler(eu.set(lean - br * 0.012, twist, 0, 'YXZ')));
    if (aim) {
      // hvor ansiktet peker nå (etter klippet og ryggen), og hvor mye som mangler på dit hun vil se
      tA.set(0, 0, 1).applyQuaternion(figQuat(r.head, tq).multiply(r.headQ0));
      const fy = Math.atan2(tA.x, tA.z), fp = -Math.atan2(tA.y, Math.hypot(tA.x, tA.z));
      if (aim === 1) {
        figPos(r.head, headAt);
        tA.copy(focus).sub(headAt);
        aimYaw = Math.atan2(tA.x, tA.z); aimPitch = -Math.atan2(tA.y, Math.hypot(tA.x, tA.z)) * 0.55; // øynene tar resten
      }
      bodyW.yaw = clamp(aimYaw - fy, -0.9, 0.9) * aimW;
      bodyW.pitch = clamp(aimPitch - fp, -0.6, 0.7) * aimW;
    }
    body.yaw += (bodyW.yaw - body.yaw) * k; body.pitch += (bodyW.pitch - body.pitch) * k;
    // hodet holdes nokså rett selv om ryggen lener seg til sida
    rotFig(r.neck, tq.setFromEuler(eu.set(body.pitch * 0.35, body.yaw * 0.35, body.roll * 0.35 - shift * 0.6, 'YXZ')));
    rotFig(r.head, tq.setFromEuler(eu.set(body.pitch * 0.65, body.yaw * 0.65, body.roll * 0.65 - shift * 0.8, 'YXZ')));
    // øynene ser dit hodet er på vei
    gazeW.x = aim ? clamp((bodyW.yaw - body.yaw) * 2.2, -1, 1) : 0;
    gazeW.y = aim ? clamp((bodyW.pitch - body.pitch) * 2.2, -1, 1) : 0;
  }

  // ---------- Køen: står på gulvet, hun holder rundt den med hånda på +x. Når hun danser eller jubler,
  // lar hun den tippe fram mot kanten av biljardbordet, og tar den igjen etterpå. ----------
  const CUE_BASE = V3(0.5, 0, 0.45), CUE_HOLD = V3(0.43, 1.47, 0.27), SH1_REST = V3(0.19, SH_Y, 0.03);
  const cue = new THREE.Group();
  cue.position.copy(CUE_BASE);
  cue.visible = false; // vises når hun selv er lastet inn, så køen ikke står alene
  fig.add(cue);
  add(new THREE.CylinderGeometry(0.022, 0.042, 2.5, 10), mat('#e8c58a', { roughness: 0.4 }), 0, 1.25, 0, cue);
  add(new THREE.CylinderGeometry(0.024, 0.022, 0.06, 10), mat('#7fd4ff'), 0, 2.52, 0, cue);
  const SIDE = [V3(-0.92, 0, -0.38).normalize(), V3(0.92, 0, -0.38).normalize()];
  const cueGrip: Grip = { id: 1, p: cue.position, q: cue.quaternion, side: V3(0.55, 0, -0.83).normalize(), along: 1.47, rad: 0.034 };
  const holdDir = V3(), leanDir = V3();
  /** Kanten av biljardbordet i verden (z og høyde); settes av main når bordet er plassert. */
  let rail: { z: number; y: number } | null = null;
  let cueK = 1, reachT = 0;

  // ---------- Bartenderen: is, flasker, shaker, glass og stråle (bare synlig når hun står i baren) ----------
  // Alt står på diskplata, tett inntil henne, så hun jobber med albuene ned langs sida og hendene under skulderhøyde.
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
  // lokket er en egen ting: det ligger på disken til hun setter det på
  const lid = new THREE.Group();
  add(new THREE.CylinderGeometry(0.05, 0.086, 0.1, 16), steel, 0, 0.2, 0, lid);
  add(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 12), steel, 0, 0.28, 0, lid);
  const LID_TOP = 0.327;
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
  const GLASS = V3(0.04, COUNTER_Y, 0.56), GLASS_S = 0.72, RIM = 0.34 * GLASS_S;
  const glass = new THREE.Group();
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16), clear, 0, 0.006, 0, glass);
  add(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), clear, 0, 0.1, 0, glass);
  add(new THREE.ConeGeometry(0.15, 0.15, 24, 1, true).rotateX(Math.PI), clear, 0, 0.275, 0, glass).castShadow = false;
  const drink = add(new THREE.ConeGeometry(0.13, 0.13, 24).rotateX(Math.PI).translate(0, 0.065, 0), drinkM, 0, 0.205, 0, glass);
  const garnish = add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14), garnishM, 0.12, 0.34, 0, glass);
  garnish.rotation.z = Math.PI / 2;
  bar.add(tin, lid, spirit, mixer, glass);

  /** Fire drinker på rundgang: farge i glasset, farge på mikseren, pynt. */
  const ROUNDS = [
    { drink: '#ffb21f', mix: '#ff7a1f', garnish: '#b6e04a' },
    { drink: '#ff6fae', mix: '#e23b5a', garnish: '#ffe14a' },
    { drink: '#6fd0ff', mix: '#2a8cff', garnish: '#ff9a2e' },
    { drink: '#bfe69a', mix: '#4fbf5a', garnish: '#d8f26a' },
  ];
  const SPIRIT_COL = '#f0d9a0';

  const tinPos = V3(), tinWant = V3(), tinQ = new THREE.Quaternion(), tinQW = new THREE.Quaternion(), lidWant = V3();
  const tmp = V3(), tmp2 = V3(), tmp3 = V3(), palmL = V3(), palmR = V3(), cupR = V3(), q = new THREE.Quaternion();
  let cupOn = false;
  const SHAKE_AXIS = V3(-0.85, 0.38, 0.2).normalize(), POUR_TIN = V3(-0.86, -0.45, 0.25).normalize(), POUR_BOT = V3(-0.97, -0.24, 0).normalize();
  const SHAKE_Q = new THREE.Quaternion().setFromUnitVectors(UP, SHAKE_AXIS);
  const TIN_REST = V3(-0.22, COUNTER_Y + 0.15, 0.5), TIN_HOLD = V3(-0.08, COUNTER_Y + 0.17, 0.38), SHAKE_AT = V3(0.02, SH_Y - 0.13, 0.56);
  const TIN_OVER = V3(GLASS.x + 0.2, COUNTER_Y + 0.27, GLASS.z - 0.08); // løftet, ved siden av glasset
  const LID_REST = V3(-0.42, COUNTER_Y - 0.15, 0.48);
  const DOWN = V3(0, -1, 0), PALM_UP = V3(0, 1, 0.25).normalize(), GUEST = V3(0, SH_Y + 0.35, 3);
  const REST_L = V3(-0.06, COUNTER_Y + 0.035, 0.37), REST_R = V3(0.2, COUNTER_Y + 0.035, 0.38);
  // grepene: begge hender rundt shakeren, høyre rundt flaskene og stetten på glasset
  const tinL: Grip = { id: 2, p: tin.position, q: tin.quaternion, side: SIDE[0], along: -0.08, rad: 0.07, free: 1 };
  const tinR: Grip = { id: 3, p: tin.position, q: tin.quaternion, side: SIDE[1], along: 0.07, rad: 0.08, free: 0.5 };
  const botG: Grip[] = BOTTLES.map((b, i) => ({ id: 4 + i, p: b.g.position, q: b.g.quaternion, side: SIDE[1], along: 0, rad: b.rad }));
  const glassG: Grip = { id: 6, p: glass.position, q: glass.quaternion, side: SIDE[1], along: 0.11 * GLASS_S, rad: 0.014, free: 1 };
  const LID_LOCK = 7, CUP_LOCK = 8;
  /** Når hvert steg i runden starter (sekunder). Hvert grep får tid: strekke seg fram, ta tak, flytte, slippe. */
  const T = { ice: 1.0, spirit: 3.0, mix: 6.1, lid: 9.0, shake: 10.6, open: 13.8, serve: 17.1, end: 20.1 };
  const CYCLE = T.end;
  let custom: { drink: string; mix: string; garnish: string } | null = null, served: (() => void) | null = null, prevU = 0, asleep = false;
  let dancing = false, danceK = 0, waveK = 0, sleepK = 0, cheerK = 0;
  // Når hun danser flytter hun seg litt rundt bak bordet: sidesteg i takt, et lite steg bakover, og en snurr nå og da.
  // Bare selve figuren flyttes, så køen blir stående mot bordkanten.
  let stage: THREE.Object3D | null = null, danceT = 0;
  const danceOff = new THREE.Vector3(); // x, z og dreining (i y-feltet)
  let shaking = false, t0 = -1, round = -1, lastBeat = 0, lastDrip = 0, lastCube = -1;

  /**
   * Én runde: ta shakeren, is, sprit, mikser, lokk på, shake foran brystet, lokk av, skjenke i glasset,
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
    if (served && u > T.serve + 1.15) { const f = served; served = null; f(); }
    const [L, R] = spec; // L = hånda på -x, R = hånda på +x
    L.ik = R.ik = 1;
    L.grip = R.grip = null; L.palm = R.palm = null; L.lock = R.lock = 0; L.curl = R.curl = 0.25;
    let lidOn = false, lidHand = false, cup = -1, pour = -1, pourGlass = false, shakeK = 0, lean = 0, beat = 0, beatLate = 0, ta = 0, lidTilt = 1;
    tinQW.identity();
    tinWant.copy(TIN_HOLD);
    lidWant.copy(LID_REST);
    BOTTLES.forEach(b => { b.pos.copy(b.rest); b.q.identity(); });
    cubes.forEach(c => (c.visible = false));
    aim = 1; aimW = 1;
    focus.copy(TIN_HOLD).y += 0.1;
    L.grip = tinL;                          // venstre hånd holder shakeren mens hun fyller den
    R.free.copy(REST_R); R.palm = DOWN;     // høyre hviler på disken når den ikke har noe å gjøre
    /** Høyre hånd strekker seg til flaske b, løfter den bort til shakeren, heller, og setter den tilbake. */
    const bottlePour = (b: number, a: number, len: number) => {
      const Bt = BOTTLES[b], v = u - a;
      const move = ss(0.55, 1.05, v) * (1 - ss(len - 0.8, len - 0.3, v));
      const tilt = ss(0.95, 1.35, v) * (1 - ss(len - 1.15, len - 0.75, v));
      tmp2.copy(UP).lerp(POUR_BOT, tilt).normalize();
      Bt.q.setFromUnitVectors(UP, tmp2);
      // munningen går fra «løftet ved siden av shakeren» til rett over åpningen mens flaska vippes
      tmp.set(TIN_HOLD.x + 0.27, Bt.rest.y + 0.08 + Bt.top, TIN_HOLD.z + 0.03)
        .lerp(tmp3.set(TIN_HOLD.x + 0.02, TIN_HOLD.y + 0.2, TIN_HOLD.z), tilt).addScaledVector(tmp2, -Bt.top);
      Bt.pos.lerp(tmp, move);
      if (v < len - 0.28) R.grip = botG[b];
      else { R.free.copy(Bt.rest).add(tmp3.set(-0.04, 0.1, -0.1)); R.palm = null; }
      if (tilt > 0.97) pour = b;
      focus.copy(Bt.rest).lerp(TIN_HOLD, ss(0.5, 1.0, v)).y += 0.1;
    };
    if (u < T.ice) {
      // 0: venstre hånd strekker seg til shakeren, tar tak og drar den inntil seg
      tinWant.copy(TIN_REST).lerp(TIN_HOLD, ss(0.62, 1.0, u));
      focus.copy(GUEST).lerp(TIN_REST, ss(0.1, 0.45, u));
    } else if (u < T.spirit) {
      // 1: is – høyre hånd ned i isbøtta, en neve is, bort over shakeren, og slipp
      const v = u - T.ice, dip = ss(0.5, 0.72, v) * (1 - ss(0.85, 1.05, v)), k = ss(0.9, 1.42, v);
      R.free.copy(BUCKET).setY(BUCKET.y + 0.3 - dip * 0.14).lerp(tmp.set(TIN_HOLD.x + 0.03, TIN_HOLD.y + 0.3, TIN_HOLD.z + 0.02), k);
      R.free.y += Math.sin(k * Math.PI) * 0.05;
      R.palm = DOWN;
      R.curl = v > 0.68 && v < 1.48 ? 0.9 : 0.15;
      focus.copy(BUCKET).lerp(TIN_HOLD, k).y += 0.1;
      for (let c = 0; c < 3; c++) {
        const f = (v - 1.5 - c * 0.12) / 0.26;
        cubes[c].visible = f > 0 && f < 1;
        if (cubes[c].visible) { cubes[c].position.set(TIN_HOLD.x + (c - 1) * 0.02, TIN_HOLD.y + 0.29 - f * f * 0.22, TIN_HOLD.z); cubes[c].rotation.set(f * 4 + c, f * 3, c); }
        if (f >= 1 && lastCube < c) { lastCube = c; clink(); }
      }
    } else if (u < T.mix) bottlePour(0, T.spirit, T.mix - T.spirit);   // 2: sprit
    else if (u < T.lid) bottlePour(1, T.mix, T.lid - T.mix);           // 3: mikser
    else if (u < T.shake) {
      // 4: venstre hånd henter lokket, setter det på og blir liggende oppå; høyre legger seg inntil shakeren nederst
      const v = u - T.lid, k = ss(0.5, 1.0, v);
      lidWant.copy(LID_REST).lerp(TIN_HOLD, k).y += Math.sin(k * Math.PI) * 0.1;
      lidOn = v >= 1.02;
      L.grip = null; lidHand = true;
      if (v > 1.0) cup = 0;
      focus.copy(LID_REST).lerp(TIN_HOLD, k).y += 0.3;
    } else if (u < T.open) {
      // 5: shake slik en bartender gjør det – en hånd på lokket og en under bunnen, shakeren på tvers foran brystet,
      // og armene pumper langs den. Kroppen er med, og hun ser på gjesten
      const v = u - T.shake, lift = ss(0.25, 0.75, v) * (1 - ss(2.6, 3.1, v));
      shakeK = ss(0.7, 1.0, v) * (1 - ss(2.3, 2.6, v));
      tinWant.copy(TIN_HOLD).lerp(SHAKE_AT, lift);
      tinQW.slerp(SHAKE_Q, lift);
      lidOn = true;
      L.grip = null; lidHand = true;
      cup = lift; lidTilt = 1 - lift;
      const amp = 0.82 + 0.18 * Math.sin(v * 5.3); // litt ujevnt, så den ikke ser mekanisk ut
      beat = Math.sin((v - 0.7) * 19.5) * amp;
      beatLate = Math.sin((v - 0.7) * 19.5 - 0.7) * amp;
      focus.lerp(GUEST, ss(0.2, 0.6, v) * (1 - ss(2.8, 3.1, v)));
    } else if (u < T.serve) {
      // 6: shakeren ned; venstre hånd løfter av lokket og legger det fra seg; høyre tar tak og skjenker i glasset
      const v = u - T.open, k = ss(0.2, 0.7, v);
      R.grip = tinR;
      lidOn = v < 0.2;
      lidWant.copy(TIN_HOLD).lerp(LID_REST, k).y += Math.sin(k * Math.PI) * 0.1;
      L.grip = null;
      if (v < 0.85) lidHand = true; else { L.free.copy(REST_L); L.palm = DOWN; }
      const move = ss(0.8, 1.35, v), tilt = ss(1.25, 1.7, v) * (1 - ss(2.85, 3.25, v));
      tmp2.copy(UP).lerp(POUR_TIN, tilt).normalize();
      tinQW.setFromUnitVectors(UP, tmp2);
      tmp.copy(TIN_OVER).setY(TIN_OVER.y + 0.15).lerp(tmp3.set(GLASS.x + 0.01, COUNTER_Y + RIM + 0.06, GLASS.z), tilt).addScaledVector(tmp2, -0.15);
      tinWant.lerp(tmp, move);
      pourGlass = tilt > 0.97;
      lean = 0.06 * tilt;
      if (v < 0.9) focus.copy(TIN_HOLD).y += 0.3; else focus.copy(GLASS).y += RIM;
    } else {
      // 7: shakeren settes ned, lime på kanten, «ta-da», og glasset skyves fram til gjesten
      const v = u - T.serve;
      tinWant.copy(TIN_OVER).lerp(TIN_REST, ss(0, 0.55, v));
      ta = ss(1.15, 1.42, v) * (1 - ss(1.62, 1.9, v));
      L.grip = null;
      L.free.copy(REST_L).lerp(tmp.set(-0.4, COUNTER_Y + 0.46, 0.32), ta); L.palm = ta > 0.3 ? PALM_UP : DOWN;
      if (v < 0.68) R.grip = tinR;
      else if (v < 1.2) { R.free.set(GLASS.x + 0.12 * GLASS_S, COUNTER_Y + RIM + 0.09, GLASS.z); R.palm = DOWN; R.curl = 0.75; }
      else if (v < 1.72) { R.free.copy(REST_R).lerp(tmp.set(0.4, COUNTER_Y + 0.46, 0.32), ta); R.palm = ta > 0.3 ? PALM_UP : DOWN; }
      else if (v < 2.86) R.grip = glassG;
      focus.copy(GLASS).setY(COUNTER_Y + RIM).lerp(GUEST, ss(1.15, 1.45, v));
      lean = 0.16 * ss(2.2, 2.6, v) * (1 - ss(2.85, 3.0, v));
    }
    // små blikk opp på gjesten mellom stegene, som en bartender som prater med den hun lager til
    const glance = (a: number) => ss(a, a + 0.2, u) * (1 - ss(a + 0.75, a + 1.0, u));
    const gz = Math.max(glance(T.spirit - 0.15), glance(T.mix - 0.2), glance(T.lid + 1.15));
    focus.lerp(GUEST, gz);
    // smiler til gjesten når hun ser opp, mens hun shaker og når drinken er ferdig; et blunk med ett øye på «ta-da»
    want.smile = Math.max(0.15, 0.75 * gz, 0.8 * shakeK, ta, 0.7 * ss(T.serve + 1.1, T.serve + 1.4, u));
    want.wink = ss(0.6, 0.9, ta);
    want.open = 0.3 * ta;
    const k = 1 - Math.exp(-11 * dt);
    tinPos.lerp(tinWant, k); tinQ.slerp(tinQW, k);
    // selve shakingen: tre harde tak i sekundet langs shakeren
    const off = beat * 0.13 * shakeK;
    if (shakeK > 0.4 && beat * lastBeat < 0) rattle(shakeK);
    lastBeat = beat;
    tin.position.copy(tinPos).addScaledVector(SHAKE_AXIS, off);
    tin.quaternion.copy(tinQ);
    if (shakeK > 0) tin.quaternion.multiply(q.setFromAxisAngle(tmp2.set(0, 0, 1), beat * 0.08 * shakeK));
    // lokket sitter på shakeren, eller flyttes av hånda
    if (lidOn) { lid.position.copy(tin.position); lid.quaternion.copy(tin.quaternion); }
    else { lid.position.lerp(lidWant, 1 - Math.exp(-16 * dt)); lid.quaternion.slerp(QI, k); }
    tmp2.copy(UP).applyQuaternion(tin.quaternion); // retningen shakeren peker
    if (lidHand) {
      L.free.set(0, LID_TOP, 0).applyQuaternion(lid.quaternion).add(lid.position); L.palm = DOWN; L.lock = LID_LOCK; L.curl = 0.45;
      if (lidOn) {
        // mens shakeren står, ligger hånda på skrå over lokket fra hennes side (ikke flatt ovenfra med knekt håndledd)
        palmL.copy(tmp2).negate();
        const a0 = rig!.arms[0];
        if (a0.hasE && lidTilt > 0) {
          tmp3.copy(a0.E).sub(L.free); tmp3.addScaledVector(tmp2, -tmp3.dot(tmp2)).normalize(); // fra lokket ut mot albuen
          palmL.addScaledVector(tmp3, -0.65 * lidTilt).normalize();
          L.free.addScaledVector(tmp3, 0.04 * lidTilt).addScaledVector(tmp2, -0.02 * lidTilt);
        }
        L.palm = palmL;
      }
    }
    // høyre hånd: inntil shakeren nederst mens den står, og under bunnen når den løftes (cup 0 → 1)
    if (cup >= 0) {
      // hånda legger seg på den sida av shakeren som gir rett håndledd: på tvers av retningen fra albuen
      const a1 = rig!.arms[1];
      tmp3.copy(tin.position).sub(a1.hasE ? a1.E : tmp.set(0.45, COUNTER_Y, 0));
      tmp3.addScaledVector(tmp2, -tmp3.dot(tmp2)); tmp3.crossVectors(tmp2, tmp3).normalize();
      if (cupOn ? tmp3.dot(cupR) < 0 : tmp3.x < 0) tmp3.negate();
      cupR.copy(tmp3); cupOn = true;
      R.free.copy(tin.position).addScaledVector(tmp2, -0.06 * (1 - cup) - 0.155 * cup).addScaledVector(tmp3, 0.085 * (1 - cup));
      palmR.copy(tmp3).multiplyScalar(cup - 1).addScaledVector(tmp2, cup).normalize();
      R.palm = palmR; R.grip = null; R.lock = CUP_LOCK; R.curl = 0.45;
    } else cupOn = false;
    // flaskene følger hånda mens hun holder dem; ellers glir de rolig på plass (om runden blir avbrutt av en bestilling)
    BOTTLES.forEach((b, i) => {
      if (R.grip === botG[i]) { b.g.position.copy(b.pos); b.g.quaternion.copy(b.q); }
      else { b.g.position.lerp(b.pos, k); b.g.quaternion.slerp(b.q, k); }
    });
    // kroppen er med: vender seg dit hendene jobber, lener seg litt fram når de er langt ute, og gynger i takt med shakingen
    const A = rig!.arms, mx = (A[0].W.x + A[1].W.x) / 2, mz = Math.max(A[0].W.z, A[1].W.z);
    bodyW.twist = clamp(mx * 0.9, -0.28, 0.28);
    bodyW.lean = lean + clamp((mz - 0.32) * 0.45, 0, 0.14);
    bodyW.roll = 0.1 * ta + shakeK * 0.05;
    fast.twist = shakeK * beatLate * 0.07;
    fast.lean = shakeK * Math.abs(beatLate) * 0.025;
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
    drink.scale.setScalar(Math.max(0.001, ss(T.open + 1.72, T.open + 2.85, u)));
    garnish.visible = u > T.serve + 1.02;
    const swap = u > CYCLE - 0.1 ? 1 - (CYCLE - u) / 0.1 : u < 0.3 ? 1 - u / 0.3 : 0;
    glass.scale.setScalar(Math.max(0.001, 1 - swap) * GLASS_S);
    glass.position.copy(GLASS).setZ(GLASS.z + ss(T.serve + 2.42, T.serve + 2.8, u) * 0.11);
  }

  const WAVE_DOWN = 1.5; // der armen begynner å gå ned i vinkeutsnittet
  let haloOn = false, haloT = 0, lookA = 0, lastT = 0;
  let waveAt = -1, waveSecs = 2, waveT = -1, cheerAt = -1, cheerT = -1;

  /** Ved bordet: hun står med køen i hånda, vinker, danser, jubler eller sover. */
  function stand(t: number, dt: number) {
    const r = rig!, [A0, A1] = spec;
    fast.lean = fast.twist = 0;
    // vinke: armen opp, vink, og ned igjen (klippet selv tar armen ned, så den ikke blir hengende ut til sida)
    if (asleep) { waveT = cheerT = waveAt = cheerAt = -1; }
    if (waveAt >= 0 && t >= waveAt) { if (waveT < 0 || waveT > WAVE_DOWN) waveT = clamp(WAVE_DOWN - waveSecs, 0, 1.2); waveAt = -1; }
    if (waveT >= 0) {
      waveT += dt;
      r.act.wave.time = Math.min(waveT, r.dur.wave - 0.001);
      if (waveT > r.dur.wave + 0.5) waveT = -1;
    }
    waveK = clamp(waveK + (waveT >= 0 && waveT < r.dur.wave - 0.45 ? dt / 0.32 : -dt / 0.5), 0, 1);
    // juble: hopper med armene i været
    if (cheerAt >= 0 && t >= cheerAt) { cheerT = 0; cheerAt = -1; }
    if (cheerT >= 0) {
      cheerT += dt;
      r.act.cheer.time = Math.min(cheerT, r.dur.cheer - 0.001);
      if (cheerT > r.dur.cheer + 0.5) cheerT = -1;
    }
    const cheering = cheerT >= 0 && cheerT < r.dur.cheer - 0.5;
    cheerK = clamp(cheerK + (cheering ? dt / 0.25 : -dt / 0.5), 0, 1);
    const dance = dancing && !asleep;
    if (dance && danceK <= 0) r.act.dance.time = 4.0; // start der hun står midt på
    danceK = clamp(danceK + (dance ? dt / 0.5 : -dt / 0.5), 0, 1);
    {
      let tx = 0, tz = 0, ty = 0;
      if (dance) {
        if (danceK < 0.02) danceT = 0;
        danceT += dt;
        // stegene kommer i rykk: flytt, stå, flytt
        const u = danceT * 1.6, st = Math.floor(u) + ss(0, 0.5, u - Math.floor(u));
        const a = st * 0.26;
        tx = 0.95 * Math.sin(a) + 0.22 * Math.sin(a * 2.7);
        tz = -0.22 * (1 - Math.cos(a * 0.8));
        ty = 0.4 * Math.sin(a + 1.2) * ss(0, 2.5, danceT);
        // en hel snurr omtrent hvert tolvte sekund
      }
      const k = 1 - Math.exp(-(dance ? 5 : 2.2) * dt);
      danceOff.x += (tx - danceOff.x) * k; danceOff.z += (tz - danceOff.z) * k;
      if (dance) danceOff.y = ty;
      else { danceOff.y -= Math.round(danceOff.y / (Math.PI * 2)) * Math.PI * 2; danceOff.y -= danceOff.y * k; } // korteste vei tilbake
      if (stage) { stage.position.x = danceOff.x; stage.position.z = danceOff.z; stage.rotation.y = danceOff.y; }
    }
    sleepK = clamp(sleepK + (asleep ? dt : -dt) / 0.6, 0, 1);

    // køen: der hun holder den, følger hånda litt med når kroppen flytter seg
    figPos(r.arms[1].up, tmp).sub(SH1_REST).multiplyScalar(0.6).add(CUE_HOLD);
    holdDir.copy(tmp).sub(CUE_BASE);
    const holdLen = holdDir.length();
    holdDir.divideScalar(holdLen);
    // der den hviler mot kanten av bordet
    let canLean = false;
    if (rail) {
      const th = g.rotation.y, c = Math.cos(th), si = Math.sin(th);
      const bz = g.position.z - CUE_BASE.x * si + CUE_BASE.z * c;
      const dx = -0.04, dz = rail.z - 0.03 - bz;
      leanDir.set(dx * c - dz * si, rail.y - g.position.y, dx * si + dz * c);
      canLean = leanDir.z > 0.05 && leanDir.z < 0.7;
      leanDir.normalize();
    }
    const away = dance || cheering || danceK > 0 || cheerK > 0;
    if (away) {
      const was = cueK;
      cueK = Math.max(0, cueK - dt / 0.5);
      reachT = 0;
      if (canLean && was > 0 && cueK <= 0) clack(0.3); // køen lander mot bordkanten
    } else if (cueK < 1) {
      reachT += dt;
      if (reachT > 0.45) cueK = Math.min(1, cueK + dt / 0.55);
    }
    let holdOn = cueK >= 1;
    if (canLean) {
      // slipper: køen tipper fram av seg selv, først sakte og så fortere. Tar den igjen: hun strekker seg fram og drar den til seg.
      const e = away ? 1 - (1 - cueK) * (1 - cueK) : cueK * cueK * (3 - 2 * cueK);
      tmp2.copy(leanDir).lerp(holdDir, e).normalize();
      cue.quaternion.setFromUnitVectors(UP, tmp2);
      cue.scale.setScalar(1);
      cue.visible = true;
      cueGrip.along = 1.55 + (holdLen - 1.55) * e;
      holdOn = away ? cueK > 0.55 : true;
      bodyW.lean = !away && cueK < 1 ? 0.3 * (1 - e) * ss(0, 0.3, reachT) : 0;
    } else {
      // uten bord å lene den mot: køen blir borte mens hun danser
      cue.quaternion.setFromUnitVectors(UP, holdDir);
      cue.scale.setScalar(Math.max(0.001, easeOutBack(cueK)));
      cue.visible = cueK > 0.01;
      cueGrip.along = holdLen;
      bodyW.lean = 0;
    }
    A1.grip = holdOn ? cueGrip : null;
    A1.ik = holdOn ? 1 : 0;
    A1.palm = null; A1.lock = 0; A1.curl = 0.25;
    // den andre armen følger klippet. Etter et vink eller jubel tas den ned langs sida med albuen først
    // (ikke strak rett ut), og når hun sover henger den rett ned
    const lower = (waveT >= WAVE_DOWN && waveT < r.dur.wave + 0.2) || (cheerT >= r.dur.cheer - 0.5 && cheerT < r.dur.cheer + 0.3);
    A0.grip = null; A0.palm = null; A0.lock = 0; A0.curl = 0.25;
    want.smile = Math.max(want.smile, 0.9 * waveK, cheerK, 0.8 * danceK);
    want.happy = Math.max(cheerK > 0.5 ? 1 : 0, danceK > 0.5 && Math.sin(t * 0.7) > 0.5 ? 1 : 0);
    want.open = cheerK * (0.5 + 0.3 * Math.sin(t * 13)); // ler når hun jubler
    if (sleepK > 0) { want.close = sleepK; want.smile *= 1 - sleepK; want.happy = 0; want.open = 0; }
    A0.ik = Math.max(sleepK, lower ? 1 : 0);
    A0.free.set(-0.29, SH_Y - 0.6, 0.09);
    // hun ser på deg, med små bevegelser i hodet; når hun danser følger hodet dansen, og når hun sover henger det
    aim = asleep ? 0 : 2;
    aimW = 1 - Math.max(danceK, cheerK); // glir tilbake til å se på deg når dansen er over
    aimYaw = Math.sin(t * 0.41) * 0.09 + Math.sin(t * 0.17 + 2) * 0.06;
    aimPitch = -lookA + Math.sin(t * 0.31) * 0.03;
    if (!asleep) {
      if (t < watchUntil) { aim = 1; focus.copy(watchP); glanceAt = Math.max(glanceAt, t + 3); } // kula som ruller
      else if (t < attUntil) { // der du tar på skjermen
        const k = ss(attUntil, attUntil - 0.6, t);
        aimYaw += attX * 0.42 * k; aimPitch += attY * 0.16 * k;
        glanceAt = Math.max(glanceAt, t + 3);
      } else {
        // et kort blikk til sida innimellom, som folk gjør
        if (t > glanceAt) { glanceEnd = t + 0.9 + Math.random() * 0.9; glanceAt = glanceEnd + 5 + Math.random() * 7; glanceYaw = (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.3); glancePitch = (Math.random() - 0.4) * 0.12; }
        if (t < glanceEnd) { aimYaw += glanceYaw; aimPitch += glancePitch; }
      }
      if (t > shiftAt) { shiftW = -Math.sign(shiftW || 1) * (0.022 + Math.random() * 0.018); shiftAt = t + 6 + Math.random() * 7; }
    }
    if (asleep || danceK > 0 || cheerK > 0) shiftW = shiftW > 0 ? 0.001 : -0.001; // står rett når hun sover, danser eller jubler
    bodyW.twist = 0;
    bodyW.lean += sleepK * (0.1 + Math.sin(t * 0.9) * 0.015);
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
    get dbg() { return { rig, spec, body, fig, figPos, figQuat, tin, lid, glass, BOTTLES, cue, T, look: lookU.value, lash: lashU.value, jewels, gaze, sway, swayGain: (k: number) => { swayGain = k; }, u: () => (lastT - t0) % CYCLE, seek: (u: number) => { t0 = lastT - u; }, face, expr: (o: Partial<typeof want> | null) => { faceForce = o; } }; },
    setHalo(on: boolean) { haloOn = on; },
    /** Vipp hodet litt bakover når kameraet står høyere enn henne. */
    lookUp(a: number) { lookA = a; },
    /** Vinker fra tidspunktet t (kan ligge litt fram i tid), omtrent så lenge. */
    wave(t: number, seconds = 2.4) { waveAt = t; waveSecs = seconds; },
    /** Jubler med begge armene (når hun vinner). */
    cheer(t: number, _seconds = 4) { cheerAt = t; },
    /** Kanten av biljardbordet (z og høyde i verden), så hun kan lene køen mot den. */
    setRail(z: number, y: number) { rail = { z, y }; },
    /** Lag akkurat denne drinken nå; done kalles når den står ferdig pyntet. */
    order(look: { drink: string; mix: string; garnish: string }, done: () => void) { custom = look; served = done; t0 = -1; prevU = 0; lastCube = -1; cubes.forEach(c => (c.visible = false)); },
    /** Hun sier noe: munnen går så lenge. */
    talk(t: number, seconds: number) { talkAt = t; talkSecs = seconds; },
    /** Følg dette punktet i verden med blikket en liten stund (kula som ruller). */
    watch(p: THREE.Vector3, t: number, seconds = 0.4) { fig.worldToLocal(watchP.copy(p)); watchUntil = t + seconds; },
    /** Du tok på skjermen her (-1 til 1 bortover og nedover): hun ser dit en liten stund. */
    attend(x: number, y: number, t: number) { attX = x; attY = y; attUntil = t + 2.4; },
    /** En kort reaksjon i ansiktet: overrasket, eller lur med et blunk. */
    react(kind: 'surprise' | 'smug', t: number, seconds = 1.1) { reactKind = kind; reactAt = t; reactSecs = seconds; },
    /** Stengt: hun står og sover. */
    setSleep(on: boolean) { asleep = on; },
    /** Danser når musikken er på. */
    setDance(on: boolean, _beat: number) { dancing = on; },
    /** Kveld (1) eller dag (0): kantlyset fra neonet synes bare når det er mørkt. */
    setNight(n: number) { rimU.value = n * 1.5; },
    /** I baren: køen bort, bartenderutstyret fram. */
    setShaking(on: boolean) {
      shaking = on;
      bar.visible = on;
      cue.visible = !on && !!rig;
      t0 = -1; round = -1;
      waveK = danceK = cheerK = 0; waveT = cheerT = waveAt = cheerAt = -1;
      // bak baren står hun midt foran tingene: dansestegene hun var midt i, nulles (ellers strekker armene seg skrått bort til shakeren)
      dancing = false; danceT = 0; danceOff.set(0, 0, 0);
      if (stage) { stage.position.x = 0; stage.position.z = 0; stage.rotation.y = 0; }
      cueK = 1; reachT = 0;
      lid.position.copy(LID_REST); lid.quaternion.identity();
      tinPos.copy(TIN_REST); tinQ.identity();
      tin.position.copy(TIN_REST); tin.quaternion.identity();
      BOTTLES.forEach(b => { b.g.position.copy(b.rest); b.g.quaternion.identity(); });
      cubes.forEach(c => (c.visible = false));
      if (rig) for (const a of rig.arms) { a.gid = 0; a.gk = 0; a.gt = 0; }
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
      want.smile = 0.25; want.open = want.happy = want.close = want.wink = 0;
      if (shaking) { shiftW = shiftW > 0 ? 0.001 : -0.001; bartend(t, dt); } else stand(t, dt); // bak baren står hun rett
      const sm = (x: number) => x * x * (3 - 2 * x);
      const wCheer = shaking ? 0 : sm(cheerK), wWave = shaking ? 0 : sm(waveK) * (1 - wCheer), wDance = shaking ? 0 : sm(danceK) * (1 - wWave - wCheer);
      r.act.cheer.setEffectiveWeight(wCheer);
      r.act.wave.setEffectiveWeight(wWave);
      r.act.dance.setEffectiveWeight(wDance);
      // når hun sover står hun roligere (resten av vekta er den rette hvilestillingen)
      r.act.idle.setEffectiveWeight(Math.max(0, 1 - wCheer - wWave - wDance) * (shaking ? 1 : 1 - sleepK * 0.35));
      r.act.idle.timeScale = asleep ? 0.3 : 0.5;
      r.mixer.update(dt);
      r.touched.forEach((b, i) => r.saved[i].copy(b.quaternion));
      solveLegs(dt);
      solveBody(t, dt);
      solveArm(0, dt);
      solveArm(1, dt);
      faceUpdate(t, dt);
    },
  };
}
