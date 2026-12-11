import {
  AmbientLight, BackSide, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, DataTexture,
  DirectionalLight, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshToonMaterial,
  NearestFilter, OrthographicCamera, Plane, Quaternion, RedFormat, Scene, Shape, ShapeGeometry, SphereGeometry, TubeGeometry,
  Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';

/**
 * Den hvite katten på den vanlige nettsiden (PC). Bygges som egen liten fil (scripts/katt3d-bygg.mjs -> /katt3d.js)
 * og lastes av public/mus.js først når musa beveger seg, så mobil og 3D-utgaven aldri henter den.
 *
 * Katten står bak det man peker på og titter fram over kanten, med potene foran på kanten, som om den holder seg fast.
 * Det som ligger bak, gjemmes av en usynlig kopi av knappen eller kula (skriver bare dybde, ingen farge) i samme plan som siden.
 * Enheter: CSS-piksler. Kanten katten holder i ligger på y = 0; bak siden er z < 0, foran er z > 0.
 */

const CW = 220, ABOVE = 120, CH = 200; // lerretet: 120 px over kanten, 80 px under
const WHITE = 0xffffff, PINK = 0xffb7c9, LINE = 0x9aa5b4;

let renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, canvas: HTMLCanvasElement;
let cat: Group, head: Group, eyes: Group, ears: Group[], arms: { arm: Mesh; paw: Group; side: number }[] = [];
let occluder: Mesh | null = null, occKey = '';
const back = new Plane(new Vector3(0, 1, 0), 0); // gjemmer det av katten som er under kanten bak siden
let target: Element | null = null, leaving = 0, shownAt = 0, catX = 0, anchorX = 0, mouseX = 0, mouseY = 0;
let down = false, round = false, ballR = 0, raf = 0, tapAt = -9, nextBlink = 0, nextTwitch = 0;
let lookX = 0, lookY = 0;

function toon(color: number, clip: boolean, extra: Partial<MeshToonMaterial> = {}) {
  const g = new DataTexture(new Uint8Array([165, 220, 255]), 3, 1, RedFormat);
  g.minFilter = g.magFilter = NearestFilter; g.needsUpdate = true;
  return Object.assign(new MeshToonMaterial({ color, gradientMap: g, clippingPlanes: clip ? [back] : [] }), extra);
}
function outline(clip: boolean) { return new MeshBasicMaterial({ color: LINE, side: BackSide, clippingPlanes: clip ? [back] : [] }); }

/** En del med tynn grå kant rundt (en litt større kopi med baksida ut), så katten synes også mot lys bakgrunn. */
function part(geo: BufferGeometry, mat: Material, clip: boolean, line = 1.07) {
  const g = new Group();
  const m = new Mesh(geo, mat);
  const o = new Mesh(geo, outline(clip)); o.scale.setScalar(line);
  g.add(o, m);
  return g;
}

function build() {
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${CW}px;height:${CH}px;pointer-events:none;z-index:2147483000;visibility:hidden`;
  document.body.appendChild(canvas);
  renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(CW, CH, false);
  renderer.localClippingEnabled = true;
  scene = new Scene();
  camera = new OrthographicCamera(-CW / 2, CW / 2, ABOVE, ABOVE - CH, -300, 300);
  camera.position.z = 100;
  scene.add(new AmbientLight(0xfffaf2, 1.45));
  const sun = new DirectionalLight(0xffffff, 1.7); sun.position.set(-40, 90, 120); scene.add(sun);

  cat = new Group(); scene.add(cat);

  // Kropp og hode står bak siden.
  const body = part(new SphereGeometry(21, 28, 20), toon(WHITE, true), true);
  body.scale.set(1.25, 1, 1); body.position.set(0, -4, -40); cat.add(body);

  head = new Group(); head.position.set(0, 22, -28); cat.add(head);
  const skull = part(new SphereGeometry(24, 40, 28), toon(WHITE, true), true, 1.05);
  skull.scale.set(1.13, .95, .9); head.add(skull);

  ears = [-1, 1].map(s => {
    const e = new Group(); e.position.set(s * 15.5, 17, -2); e.rotation.z = -s * .38;
    const outer = part(new ConeGeometry(9.5, 17, 24), toon(WHITE, true), true, 1.08);
    const inner = new Mesh(new ConeGeometry(5.6, 11, 20), toon(PINK, true)); inner.position.set(0, -1.6, 3.4); inner.scale.z = .5;
    e.add(outer, inner); head.add(e);
    return e;
  });

  eyes = new Group(); head.add(eyes);
  for (const s of [-1, 1]) {
    const eye = new Mesh(new SphereGeometry(4.2, 24, 18), new MeshBasicMaterial({ color: 0x23262e, clippingPlanes: [back] }));
    eye.scale.set(1, 1.22, .55); eye.position.set(s * 9.6, 2.5, 19.4); eyes.add(eye);
    const shine = new Mesh(new SphereGeometry(1.35, 12, 10), new MeshBasicMaterial({ color: 0xffffff, clippingPlanes: [back] }));
    shine.position.set(s * 9.6 + 1.3, 4.3, 21.6); eyes.add(shine);
  }
  const nose = new Mesh(new SphereGeometry(2.1, 14, 10), toon(0xff8fab, true));
  nose.scale.set(1.35, .8, .7); nose.position.set(0, -3.4, 21.4); head.add(nose);
  const mouth = new Mesh(new TubeGeometry(new CatmullRomCurve3([
    new Vector3(-4.2, -6, 20.6), new Vector3(-2.1, -7.6, 21.2), new Vector3(0, -5.9, 21.5), new Vector3(2.1, -7.6, 21.2), new Vector3(4.2, -6, 20.6),
  ]), 24, .55, 6), new MeshBasicMaterial({ color: 0x7d5c69, clippingPlanes: [back] }));
  head.add(mouth);
  for (const s of [-1, 1]) {
    const cheek = new Mesh(new SphereGeometry(3.6, 16, 12), new MeshBasicMaterial({ color: 0xffa3bb, transparent: true, opacity: .5, clippingPlanes: [back] }));
    cheek.scale.set(1.1, .6, .3); cheek.position.set(s * 15, -4, 17.8); head.add(cheek);
  }
  const w = new BufferGeometry();
  w.setAttribute('position', new Float32BufferAttribute([
    -17, -3, 18, -33, -1, 16, -17, -5.5, 18, -32, -8, 16, 17, -3, 18, 33, -1, 16, 17, -5.5, 18, 32, -8, 16,
  ], 3));
  head.add(new LineSegments(w, new LineBasicMaterial({ color: 0xb8c1cc, clippingPlanes: [back] })));

  // Armer og poter: armen går fra skuldra bak siden, over kanten, og poten ligger foran på kanten.
  for (const s of [-1, 1]) {
    const arm = new Mesh(new CapsuleGeometry(5.4, 20, 8, 16), toon(WHITE, false));
    const armLine = new Mesh(arm.geometry, outline(false)); armLine.scale.setScalar(1.08); arm.add(armLine);
    const paw = new Group();
    const pad = part(new SphereGeometry(7, 24, 16), toon(WHITE, false), false, 1.08);
    pad.scale.set(1.12, .72, 1);
    const toes = part(new SphereGeometry(4.6, 18, 12), toon(WHITE, false), false, 1.1);
    toes.scale.set(1.35, .75, .8); toes.position.set(0, -3, 4.2);
    paw.add(pad, toes);
    for (const dx of [-3.4, 0, 3.4]) {
      const bean = new Mesh(new SphereGeometry(1.25, 10, 8), new MeshBasicMaterial({ color: 0xff9db5 }));
      bean.position.set(dx, -4.4, 7.6); paw.add(bean);
    }
    cat.add(arm, paw);
    arms.push({ arm, paw, side: s });
  }
}

/** Usynlig kopi av knappen eller kula i sidens plan. Den skjuler det av katten som står bak. */
function shapeOccluder(r: DOMRect, rad: number) {
  const key = `${round}|${Math.round(r.width)}|${Math.round(r.height)}|${Math.round(r.left - catX)}|${rad}`;
  if (key === occKey && occluder) return;
  occKey = key;
  if (occluder) { scene.remove(occluder); occluder.geometry.dispose(); }
  let geo: BufferGeometry;
  if (round) {
    geo = new CircleGeometry(ballR, 64); geo.translate(r.left + ballR - catX, -ballR, 0);
  } else {
    const x0 = r.left - catX, x1 = r.right - catX, y0 = -r.height, y1 = 0, k = Math.min(rad, r.width / 2, r.height / 2);
    const s = new Shape();
    s.moveTo(x0 + k, y0); s.lineTo(x1 - k, y0); s.quadraticCurveTo(x1, y0, x1, y0 + k); s.lineTo(x1, y1 - k);
    s.quadraticCurveTo(x1, y1, x1 - k, y1); s.lineTo(x0 + k, y1); s.quadraticCurveTo(x0, y1, x0, y1 - k); s.lineTo(x0, y0 + k);
    s.quadraticCurveTo(x0, y0, x0 + k, y0);
    geo = new ShapeGeometry(s, 12);
  }
  occluder = new Mesh(geo, new MeshBasicMaterial({ colorWrite: false }));
  occluder.renderOrder = -1;
  scene.add(occluder);
}

const easeBack = (t: number) => { const c = 1.9; t = Math.min(Math.max(t, 0), 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const ease = (t: number) => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
const up = new Vector3(0, 1, 0), q = new Quaternion(), a = new Vector3(), b = new Vector3();

/** Høyden på kanten rett under x: flat på knapper, buet på kuler. */
function edgeY(x: number) {
  if (!round) return 0;
  const dx = x - (anchorBallX);
  return dx * dx >= ballR * ballR ? -ballR : -(ballR - Math.sqrt(ballR * ballR - dx * dx));
}
let anchorBallX = 0;

function frame(now: number) {
  raf = 0;
  const t = (now - shownAt) / 1000;
  if (target && !target.isConnected) target = null;
  if (target) {
    const r = target.getBoundingClientRect();
    const cs = getComputedStyle(target);
    const br = cs.borderTopLeftRadius, rad = /%$/.test(br) ? parseFloat(br) / 100 * r.width : parseFloat(br) || 0;
    round = rad >= r.width * .45 && Math.abs(r.width - r.height) < 4;
    ballR = r.width / 2;
    catX = r.width < 240 ? r.left + r.width / 2 : Math.min(Math.max(anchorX, r.left + 40), r.right - 40);
    anchorBallX = r.left + ballR - catX;
    down = !round && r.top < 70;
    const edge = down ? r.bottom : r.top;
    canvas.style.translate = `${Math.round(catX - CW / 2)}px ${Math.round(down ? edge - (CH - ABOVE) : edge - ABOVE)}px`;
    canvas.style.scale = down ? '1 -1' : '';
    back.constant = round ? 9 : 0;
    shapeOccluder(r, rad);
  }

  // Opp bak kanten, så griper potene tak. Når den går: potene slipper, og katten synker ned igjen.
  const gone = leaving ? (now - leaving) / 1000 : 0;
  const rise = leaving ? 1 - ease(gone / .22) : easeBack(t / .38);
  cat.position.y = -62 * (1 - rise) + Math.sin(now / 600) * .5;
  const grab = leaving ? 1 - ease(gone / .1) : easeBack((t - .16) / .3);
  for (const { arm, paw, side } of arms) {
    const px = side * 14.5;
    const ey = edgeY(px);
    const pawPos = new Vector3(px, ey + 3 + 16 * (1 - grab), 7 - 18 * (1 - grab));
    paw.position.copy(pawPos);
    paw.rotation.z = round ? Math.atan2(px - anchorBallX, ballR) * -.9 : 0;
    paw.visible = rise > .55;
    arm.visible = paw.visible;
    a.set(side * 13, 6, -26); b.copy(pawPos).add(new Vector3(0, 2, -4));
    const dir = b.clone().sub(a);
    arm.position.copy(a).addScaledVector(dir, .5);
    arm.quaternion.copy(q.setFromUnitVectors(up, dir.normalize()));
  }

  // Hodet ser mot pekeren; blunker, rister på ørene, og myser fornøyd når man klikker.
  const wantX = Math.max(-.4, Math.min(.4, (mouseX - catX) / 220));
  const rel = down ? -1 : 1;
  const r0 = target ? target.getBoundingClientRect() : null;
  const headPageY = r0 ? (down ? r0.bottom + 22 : r0.top - 22) : 0;
  const wantY = Math.max(-.35, Math.min(.3, rel * (mouseY - headPageY) / 260));
  lookX += (wantX - lookX) * .12; lookY += (wantY - lookY) * .12;
  head.rotation.y = lookX; head.rotation.x = lookY; head.rotation.z = -lookX * .25;
  if (now > nextBlink) nextBlink = now + 2400 + Math.random() * 2600;
  const blink = Math.max(0, 1 - Math.abs(now - (nextBlink - 2400)) / 70);
  const happy = Math.max(0, 1 - Math.abs((now - tapAt) / 1000 - .18) / .18);
  eyes.scale.y = Math.max(.12, 1 - blink * .9 - happy * .75);
  head.position.y = 22 + happy * 3;
  if (now > nextTwitch) nextTwitch = now + 1800 + Math.random() * 3000;
  const tw = Math.max(0, 1 - Math.abs(now - (nextTwitch - 1800)) / 120);
  ears[0].rotation.z = .38 + tw * .25; ears[1].rotation.z = -.38;

  renderer.render(scene, camera);
  if (leaving && gone > .26) { canvas.style.visibility = 'hidden'; leaving = 0; return; }
  raf = requestAnimationFrame(frame);
}

function kick() { if (!raf) raf = requestAnimationFrame(frame); }

export function show(el: Element, x: number, y: number) {
  if (!renderer) build();
  mouseX = x; mouseY = y;
  if (el === target && !leaving) return;
  target = el; leaving = 0;
  shownAt = performance.now(); anchorX = x; occKey = ''; lookX = 0; lookY = 0;
  canvas.style.visibility = 'visible';
  kick();
}

export function hide() {
  if (!target || leaving) return;
  leaving = performance.now();
  kick();
}

export function look(x: number, y: number) { mouseX = x; mouseY = y; }
export function tap() { tapAt = performance.now(); }

/** Til skjermbilder i testene: settes ikke ellers. */
export function _debug(): Object3D { return cat; }
