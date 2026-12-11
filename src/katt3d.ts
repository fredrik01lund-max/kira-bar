import {
  BackSide, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, DirectionalLight,
  Float32BufferAttribute, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, OrthographicCamera, Plane, Quaternion, Scene, Shape, ShapeGeometry, SphereGeometry, TubeGeometry,
  Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';

/**
 * Den hvite katten på den vanlige nettsiden (PC). Bygges som egen liten fil (scripts/katt3d-bygg.mjs -> /katt3d.js)
 * og lastes av public/mus.js først når musa beveger seg, så mobil og 3D-utgaven aldri henter den.
 *
 * Katten står bak det man peker på og titter fram over kanten, med potene foran på kanten, som om den holder seg fast.
 * Det som ligger bak, gjemmes av en usynlig kopi av knappen eller kula (skriver bare dybde, ingen farge) i samme plan som siden.
 * Enheter: CSS-piksler. Kanten katten holder i ligger på y = 0; bak siden er z < 0, foran er z > 0.
 *
 * Pelsen er et mykt materiale med «sheen» (fløyelsglans) og et svakt bakgrunnslys rundt kanten, så den ser myk ut og ikke flat.
 */

const CW = 220, ABOVE = 120, CH = 200; // lerretet: 120 px over kanten, 80 px under
const LINE = 0xb3bdcb;

let renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, canvas: HTMLCanvasElement;
let cat: Group, head: Group, eyes: Group, ears: Group[], tail: Group;
let arms: { arm: Mesh; paw: Group; shadow: Mesh; side: number }[] = [];
let occluder: Mesh | null = null, occKey = '';
const back = new Plane(new Vector3(0, 1, 0), 0); // gjemmer det av katten som er under kanten bak siden
let target: Element | null = null, leaving = 0, shownAt = 0, catX = 0, anchorX = 0, mouseX = 0, mouseY = 0;
let down = false, round = false, ballR = 0, raf = 0, tapAt = -9, nextBlink = 0, nextTwitch = 0;
let lookX = 0, lookY = 0;

const planes = (clip: boolean) => (clip ? [back] : []);
/** Hvit pels: myk, matt, med fløyelsglans i kantene. */
function fur(clip: boolean, color = 0xfdfdff) {
  return new MeshPhysicalMaterial({ color, roughness: .92, metalness: 0, sheen: 1, sheenRoughness: .55, sheenColor: 0xffffff, clippingPlanes: planes(clip) });
}
function soft(color: number, clip: boolean, roughness = .7) { return new MeshStandardMaterial({ color, roughness, clippingPlanes: planes(clip) }); }
function outline(clip: boolean) { return new MeshBasicMaterial({ color: LINE, side: BackSide, clippingPlanes: planes(clip) }); }

/** En del med tynn grå kant rundt (en litt større kopi med baksida ut), så katten synes også mot lys bakgrunn. */
function part(geo: BufferGeometry, mat: Material, clip: boolean, line = 1.035) {
  const g = new Group();
  const m = new Mesh(geo, mat);
  if (line > 1) { const o = new Mesh(geo, outline(clip)); o.scale.setScalar(line); g.add(o); }
  g.add(m);
  return g;
}
const ball = (r: number, w = 40, h = 28) => new SphereGeometry(r, w, h);

function build() {
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${CW}px;height:${CH}px;pointer-events:none;z-index:2147483000;visibility:hidden`;
  document.body.appendChild(canvas);
  renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  // Tegnes i høyere oppløsning enn skjermen og skaleres ned: glattere kanter og skarpere øyne.
  renderer.setPixelRatio(Math.min((devicePixelRatio || 1) * 1.5, 3));
  renderer.setSize(CW, CH, false);
  renderer.localClippingEnabled = true;
  scene = new Scene();
  camera = new OrthographicCamera(-CW / 2, CW / 2, ABOVE, ABOVE - CH, -300, 300);
  camera.position.z = 100;
  scene.add(new HemisphereLight(0xffffff, 0xaebbd0, 1.55));
  const key = new DirectionalLight(0xfff4e6, 2.1); key.position.set(-60, 110, 150); scene.add(key);
  const rim = new DirectionalLight(0xd6e6ff, 1.7); rim.position.set(90, 70, -140); scene.add(rim);
  const fill = new DirectionalLight(0xffffff, .55); fill.position.set(80, -20, 120); scene.add(fill);

  cat = new Group(); scene.add(cat);

  // Kropp og svans står bak siden.
  const body = part(ball(21, 32, 24), fur(true), true);
  body.scale.set(1.25, 1, 1); body.position.set(0, -4, -40); cat.add(body);
  tail = new Group(); tail.position.set(16, -2, -46); cat.add(tail);
  const tailCurve = new CatmullRomCurve3([
    new Vector3(0, 0, 0), new Vector3(12, 8, -2), new Vector3(19, 22, -3), new Vector3(16, 34, -3), new Vector3(9, 39, -3),
  ]);
  tail.add(part(new TubeGeometry(tailCurve, 48, 3.6, 14), fur(true), true, 0));
  const tip = new Mesh(ball(3.6, 16, 12), fur(true)); tip.position.copy(tailCurve.getPoint(1)); tail.add(tip);

  head = new Group(); head.position.set(0, 22, -28); cat.add(head);
  const skull = part(ball(24, 56, 40), fur(true), true, 1.03);
  skull.scale.set(1.13, .95, .9); head.add(skull);
  // Lubne kinn og snute gir et rundere, søtere ansikt.
  for (const s of [-1, 1]) {
    const cheek = part(ball(11, 32, 24), fur(true), true, 0);
    cheek.scale.set(1.15, .8, .8); cheek.position.set(s * 15.5, -7.5, 7); head.add(cheek);
    const pad = part(ball(4.8, 24, 18), fur(true), true, 0);
    pad.scale.set(1, .8, .75); pad.position.set(s * 3.9, -6.4, 18.6); head.add(pad);
  }
  // Tre små dotter på hodet.
  for (const [x, r, h] of [[-3.5, .32, 4.5], [0, 0, 5.5], [3.5, -.32, 4.5]] as const) {
    const tuft = new Mesh(new ConeGeometry(2.2, h, 16), fur(true)); tuft.position.set(x, 23, 4); tuft.rotation.set(-.35, 0, r); head.add(tuft);
  }

  ears = [-1, 1].map(s => {
    const e = new Group(); e.position.set(s * 15.5, 17, -2); e.rotation.z = -s * .38;
    const outer = part(new ConeGeometry(9.5, 17, 40), fur(true), true, 1.06);
    const inner = new Mesh(new ConeGeometry(5.8, 11.5, 32), soft(0xffb3c7, true, .55)); inner.position.set(0, -1.4, 3.6); inner.scale.z = .45;
    const fluff = new Mesh(new ConeGeometry(2.2, 7, 12), fur(true)); fluff.position.set(-s * 1.2, -3.5, 5.6); fluff.rotation.z = s * .5;
    e.add(outer, inner, fluff); head.add(e);
    return e;
  });

  // Store blå øyne: blå iris, mørk pupill, to lysprikker. Blanke, så nøkkellyset gir en glans.
  eyes = new Group(); head.add(eyes);
  for (const s of [-1, 1]) {
    const eye = new Group(); eye.position.set(s * 9.8, 2.6, 18.6); eyes.add(eye);
    const iris = new Mesh(ball(4.7, 40, 30), new MeshPhysicalMaterial({ color: 0x4f8fd8, roughness: .25, clearcoat: 1, clearcoatRoughness: .08, clippingPlanes: [back] }));
    iris.scale.set(1, 1.2, .55);
    const pupil = new Mesh(ball(3.3, 32, 24), new MeshPhysicalMaterial({ color: 0x141824, roughness: .3, clearcoat: 1, clearcoatRoughness: .05, clippingPlanes: [back] }));
    pupil.scale.set(.95, 1.18, .55); pupil.position.set(0, -.2, .9);
    const big = new Mesh(ball(1.45, 16, 12), new MeshBasicMaterial({ color: 0xffffff, clippingPlanes: [back] })); big.position.set(1.5, 2, 3.1);
    const small = new Mesh(ball(.7, 12, 10), new MeshBasicMaterial({ color: 0xffffff, clippingPlanes: [back] })); small.position.set(-1.3, -1.8, 3);
    eye.add(iris, pupil, big, small);
  }
  const nose = new Mesh(ball(2.1, 24, 16), soft(0xff8fab, true, .35));
  nose.scale.set(1.4, .85, .75); nose.position.set(0, -3.2, 21.4); head.add(nose);
  const mouth = new Mesh(new TubeGeometry(new CatmullRomCurve3([
    new Vector3(-4, -7.2, 21.3), new Vector3(-2, -8.6, 21.9), new Vector3(0, -7.1, 22.2), new Vector3(2, -8.6, 21.9), new Vector3(4, -7.2, 21.3),
  ]), 32, .42, 8), new MeshBasicMaterial({ color: 0x8a6472, clippingPlanes: [back] }));
  head.add(mouth);
  for (const s of [-1, 1]) {
    const blush = new Mesh(new CircleGeometry(3.6, 32), new MeshBasicMaterial({ color: 0xff9fb8, transparent: true, opacity: .45, depthWrite: false, clippingPlanes: [back] }));
    blush.scale.set(1.25, .7, 1); blush.position.set(s * 16, -5, 15.6); blush.rotation.y = s * .55; head.add(blush);
  }
  const w = new BufferGeometry();
  w.setAttribute('position', new Float32BufferAttribute([
    -8, -6, 20, -30, -3, 15, -8, -7.5, 20, -30, -10, 15, 8, -6, 20, 30, -3, 15, 8, -7.5, 20, 30, -10, 15,
  ], 3));
  head.add(new LineSegments(w, new LineBasicMaterial({ color: 0xc3cbd6, transparent: true, opacity: .9, clippingPlanes: [back] })));

  // Armer og poter: armen går fra skuldra bak siden, over kanten, og poten ligger foran på kanten med tærne over.
  for (const s of [-1, 1]) {
    const arm = new Mesh(new CapsuleGeometry(5.4, 20, 12, 24), fur(false));
    const armLine = new Mesh(arm.geometry, outline(false)); armLine.scale.setScalar(1.06); arm.add(armLine);
    const paw = new Group();
    const pad = part(ball(7.2), fur(false), false, 1.05);
    pad.scale.set(1.12, .72, 1);
    paw.add(pad);
    for (const dx of [-3.7, 0, 3.7]) {
      const toe = part(ball(2.9, 24, 18), fur(false), false, 1.07);
      toe.position.set(dx, -1.6, 6.2); toe.scale.set(1, .9, .9); paw.add(toe);
      const bean = new Mesh(ball(1.05, 14, 10), soft(0xff9db5, false, .45)); bean.position.set(dx, -3.6, 8.2); paw.add(bean);
    }
    // Myk skygge på knappen rett under poten.
    const shadow = new Mesh(new CircleGeometry(8, 32), new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
    shadow.scale.set(1.25, .42, 1); shadow.renderOrder = 1;
    cat.add(arm, paw, shadow);
    arms.push({ arm, paw, shadow, side: s });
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
  for (const { arm, paw, shadow, side } of arms) {
    const px = side * 14.5;
    const ey = edgeY(px);
    const pawPos = new Vector3(px, ey + 3 + 16 * (1 - grab), 7 - 18 * (1 - grab));
    paw.position.copy(pawPos);
    paw.rotation.z = round ? Math.atan2(px - anchorBallX, ballR) * -.9 : 0;
    paw.visible = rise > .55;
    arm.visible = paw.visible;
    shadow.position.set(px, ey - 3.2, .8);
    (shadow.material as MeshBasicMaterial).opacity = .22 * Math.max(0, grab);
    shadow.visible = paw.visible;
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
  tail.rotation.z = Math.sin(now / 430) * .22 - .05;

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
