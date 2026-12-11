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
 * Katten kommer fram på en av fem måter (titter, spretter, potene først, sniker seg inn fra siden, våkner), aldri samme to
 * ganger på rad. Øynene følger pekeren; hodet snur seg bare litt, så den aldri ser nedover og sur ut.
 */

const CW = 220, ABOVE = 120, CH = 200; // lerretet: 120 px over kanten, 80 px under
const LINE = 0xb3bdcb, HEAD_Y = 27;

type Style = 'peek' | 'pop' | 'paws' | 'slide' | 'sleepy';
const STYLES: Style[] = ['peek', 'pop', 'paws', 'slide', 'sleepy'];

let renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera, canvas: HTMLCanvasElement;
let cat: Group, head: Group, eyes: Group, happyEyes: Group, pupils: Group[] = [], ears: Group[], tail: Group;
let arms: { arm: Mesh; paw: Group; shadow: Mesh; side: number }[] = [];
let occluder: Mesh | null = null, occKey = '';
const back = new Plane(new Vector3(0, 1, 0), 0); // gjemmer det av katten som er under kanten bak siden
let target: Element | null = null, leaving = 0, shownAt = 0, catX = 0, anchorX = 0, mouseX = 0, mouseY = 0;
let down = false, round = false, ballR = 0, anchorBallX = 0, raf = 0, tapAt = -9;
let style: Style = 'peek', lastStyle: Style | '' = '', side = 1, slideW = 85;
let nextBlink = 0, nextTwitch = 0, nextTilt = 0, tiltDir = 1, slowBlinkAt = -9;
let lookX = 0, lookY = 0;

const planes = (clip: boolean) => (clip ? [back] : []);
/** Hvit pels: myk, matt, med fløyelsglans i kantene. */
function fur(clip: boolean, color = 0xfdfdff) {
  return new MeshPhysicalMaterial({ color, roughness: .92, metalness: 0, sheen: 1, sheenRoughness: .55, sheenColor: 0xffffff, clippingPlanes: planes(clip) });
}
function soft(color: number, clip: boolean, roughness = .7) { return new MeshStandardMaterial({ color, roughness, clippingPlanes: planes(clip) }); }
function flat(color: number, clip = true) { return new MeshBasicMaterial({ color, clippingPlanes: planes(clip) }); }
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
const tube = (pts: number[][], r: number, mat: Material) =>
  new Mesh(new TubeGeometry(new CatmullRomCurve3(pts.map(p => new Vector3(p[0], p[1], p[2]))), 32, r, 8), mat);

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
  body.scale.set(1.2, 1.05, 1); body.position.set(0, 0, -40); cat.add(body);
  tail = new Group(); tail.position.set(15, 2, -46); cat.add(tail);
  const tailCurve = new CatmullRomCurve3([
    new Vector3(0, 0, 0), new Vector3(12, 8, -2), new Vector3(19, 22, -3), new Vector3(16, 34, -3), new Vector3(9, 39, -3),
  ]);
  tail.add(new Mesh(new TubeGeometry(tailCurve, 48, 3.6, 14), fur(true)));
  const tip = new Mesh(ball(3.6, 16, 12), fur(true)); tip.position.copy(tailCurve.getPoint(1)); tail.add(tip);

  // Hodet: rundt og litt bredere enn høyt. Øyne store og lavt i ansiktet, liten nese og liten munn rett under.
  head = new Group(); head.position.set(0, HEAD_Y, -28); cat.add(head);
  const skull = part(ball(24, 56, 40), fur(true), true, 1.03);
  skull.scale.set(1.12, .96, .9); head.add(skull);
  const muzzle = part(ball(6.2, 32, 24), fur(true), true, 0);
  muzzle.scale.set(1.35, .78, .62); muzzle.position.set(0, -7.4, 18.2); head.add(muzzle);

  ears = [-1, 1].map(s => {
    const e = new Group(); e.position.set(s * 15, 17.5, -2); e.rotation.z = -s * .36;
    const outer = part(new ConeGeometry(9.5, 17, 40), fur(true), true, 1.06);
    const inner = new Mesh(new ConeGeometry(5.8, 11.5, 32), soft(0xffb3c7, true, .55)); inner.position.set(0, -1.4, 3.6); inner.scale.z = .45;
    e.add(outer, inner); head.add(e);
    return e;
  });

  // Øyne: stor mørk pupill med smal blå ring og to lysprikker. Pupillen flytter seg mot pekeren, lysprikkene står stille.
  eyes = new Group(); head.add(eyes);
  for (const s of [-1, 1]) {
    const eye = new Group(); eye.position.set(s * 8.4, .6, 19.2); eyes.add(eye);
    const iris = new Mesh(ball(5.3, 40, 30), new MeshPhysicalMaterial({ color: 0x5c9fe6, roughness: .3, clearcoat: 1, clearcoatRoughness: .06, clippingPlanes: [back] }));
    iris.scale.set(1, 1.12, .5);
    const pupil = new Group();
    const dark = new Mesh(ball(4.2, 32, 24), new MeshPhysicalMaterial({ color: 0x131722, roughness: .3, clearcoat: 1, clearcoatRoughness: .05, clippingPlanes: [back] }));
    dark.scale.set(.95, 1.08, .5); dark.position.z = .9; pupil.add(dark);
    pupils.push(pupil);
    const big = new Mesh(ball(1.75, 16, 12), flat(0xffffff)); big.position.set(1.7, 2.2, 3.2);
    const small = new Mesh(ball(.8, 12, 10), flat(0xffffff)); small.position.set(-1.6, -2.1, 3.1);
    eye.add(iris, pupil, big, small);
  }
  // Fornøyde øyne (^ ^) når man klikker.
  happyEyes = new Group(); happyEyes.visible = false; head.add(happyEyes);
  for (const s of [-1, 1]) happyEyes.add(tube([[s * 8.4 - 4.2, -.4, 21], [s * 8.4, 3.4, 21.8], [s * 8.4 + 4.2, -.4, 21]], .9, flat(0x2a2f3c)));

  const nose = new Mesh(ball(1.8, 24, 16), soft(0xff8fab, true, .35));
  nose.scale.set(1.35, .85, .75); nose.position.set(0, -4.6, 22); head.add(nose);
  head.add(tube([[-3.3, -6.9, 21.7], [-1.6, -8.1, 22.1], [0, -6.8, 22.3], [1.6, -8.1, 22.1], [3.3, -6.9, 21.7]], .4, flat(0x8a6472)));
  for (const s of [-1, 1]) {
    const blush = new Mesh(new CircleGeometry(3.4, 32), new MeshBasicMaterial({ color: 0xff9fb8, transparent: true, opacity: .42, depthWrite: false, clippingPlanes: [back] }));
    blush.scale.set(1.3, .7, 1); blush.position.set(s * 14.6, -4.2, 16.8); blush.rotation.y = s * .5; head.add(blush);
  }
  const w = new BufferGeometry();
  w.setAttribute('position', new Float32BufferAttribute([
    -9, -6, 19.5, -29, -3.5, 15, -9, -7.6, 19.5, -28, -10, 15, 9, -6, 19.5, 29, -3.5, 15, 9, -7.6, 19.5, 28, -10, 15,
  ], 3));
  head.add(new LineSegments(w, new LineBasicMaterial({ color: 0xc3cbd6, transparent: true, opacity: .85, clippingPlanes: [back] })));

  // Armer og poter ligger rett i scenen (ikke i katten), så potene kan holde i kanten mens kroppen beveger seg.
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
    scene.add(arm, paw, shadow);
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

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
const easeBack = (t: number, c = 1.9) => { t = clamp01(t) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const ease = (t: number) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const bump = (t: number, at: number, w: number) => Math.max(0, 1 - Math.abs(t - at) / w);
const up = new Vector3(0, 1, 0), q = new Quaternion(), a = new Vector3(), b = new Vector3(), d = new Vector3();

/** Høyden på kanten rett under x: flat på knapper, buet på kuler. */
function edgeY(x: number) {
  if (!round) return 0;
  const dx = x - anchorBallX;
  return dx * dx >= ballR * ballR ? -ballR : -(ballR - Math.sqrt(ballR * ballR - dx * dx));
}

/**
 * Hvor langt katten har kommet i inngangen, for hver av de fem måtene.
 * rise: 0 = gjemt bak kanten, 1 = framme. grab: potene på kanten. slide: forskyvning sidelengs. open: hvor åpne øynene er.
 * tilt: hodet på skrå. squash: litt sammentrykt/strukket i hoppet.
 */
function entrance(t: number) {
  switch (style) {
    case 'peek': // Ørene og øynene først, en liten pause med hodet på skrå, så helt opp og tak med potene.
      return {
        rise: t < .45 ? easeOut(t / .45) * .52 : .52 + .48 * easeBack((t - .8) / .32),
        grab: easeBack((t - .98) / .28), slide: 0, open: 1, tilt: .22 * ease(t / .4) * (1 - ease((t - .85) / .3)), squash: 0,
      };
    case 'pop': // Spretter opp med fart, strekker seg og lander.
      return {
        rise: easeBack(t / .28, 2.4), grab: easeBack((t - .14) / .22), slide: 0, open: 1, tilt: 0,
        squash: .16 * bump(t, .14, .12) - .1 * bump(t, .32, .12),
      };
    case 'paws': // Potene kommer over kanten først, så titter hodet opp mellom dem.
      return { rise: easeBack((t - .42) / .34), grab: easeBack(t / .32), slide: 0, open: 1, tilt: -.16 * bump(t, .85, .35), squash: 0 };
    case 'slide': // Sniker seg inn bak fra siden, stopper og ser på deg, så tak med potene.
      return { rise: ease(t / .12), grab: easeBack((t - .6) / .28), slide: side * slideW * (1 - easeOut(t / .55)), open: 1, tilt: side * .12 * (1 - ease(t / .7)), squash: 0 };
    case 'sleepy': // Kommer sakte opp med halvlukkede øyne, gjesper litt, og våkner med store øyne.
      return {
        rise: easeOut(t / .9), grab: easeBack((t - .55) / .35), slide: 0, open: t < 1.05 ? .3 : .3 + .7 * easeBack((t - 1.05) / .2),
        tilt: .1 * Math.sin(Math.min(t, 1) * 3), squash: 0,
      };
  }
}

function frame(now: number) {
  raf = 0;
  const t = (now - shownAt) / 1000;
  if (target && !target.isConnected) target = null;
  if (target) {
    const r = target.getBoundingClientRect();
    const br = getComputedStyle(target).borderTopLeftRadius, rad = /%$/.test(br) ? parseFloat(br) / 100 * r.width : parseFloat(br) || 0;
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

  // Inngang, eller utgang: potene slipper, og katten synker ned (eller sniker seg ut samme vei som den kom).
  const gone = leaving ? (now - leaving) / 1000 : 0;
  const e = entrance(t);
  let rise = e.rise, grab = e.grab, slide = e.slide;
  if (leaving) {
    grab = Math.min(grab, 1 - ease(gone / .1));
    if (style === 'slide') slide = side * slideW * ease((gone - .05) / .25);
    else rise = Math.min(rise, 1 - ease((gone - .04) / .2));
  }
  const breathe = Math.sin(now / 650) * .5;
  cat.position.set(slide, -64 * (1 - rise) + breathe, 0);
  cat.scale.set(1 - e.squash * .5, 1 + e.squash, 1);

  for (const { arm, paw, shadow, side: s } of arms) {
    const px = s * 14.5 + slide;
    const ey = edgeY(px);
    paw.position.set(px, ey + 3 + 16 * (1 - grab), 7 - 18 * (1 - grab));
    paw.rotation.z = round ? Math.atan2(px - anchorBallX, ballR) * -.9 : 0;
    paw.visible = grab > .02;
    arm.visible = paw.visible;
    shadow.position.set(px, ey - 3.2, .8);
    (shadow.material as MeshBasicMaterial).opacity = .22 * clamp01(grab);
    shadow.visible = paw.visible;
    a.set(s * 13 + slide, cat.position.y + 8, -26); b.copy(paw.position).add(d.set(0, 2, -4));
    const dir = b.sub(a);
    arm.position.copy(a).addScaledVector(dir, .5);
    arm.quaternion.copy(q.setFromUnitVectors(up, dir.normalize()));
  }

  // Øynene følger pekeren. Hodet snur seg bare litt til siden og løfter haka en anelse, så ansiktet alltid ses forfra.
  const dx = Math.max(-1, Math.min(1, (mouseX - catX - slide) / 160));
  const r0 = target ? target.getBoundingClientRect() : null;
  const headPageY = r0 ? (down ? r0.bottom + HEAD_Y : r0.top - HEAD_Y) : 0;
  const dy = Math.max(-1, Math.min(1, (down ? -1 : 1) * (mouseY - headPageY) / 160));
  lookX += (dx - lookX) * .14; lookY += (dy - lookY) * .14;
  for (const p of pupils) p.position.set(lookX * 1.3, -lookY * 1.1, 0);
  if (now > nextTilt) { nextTilt = now + 3500 + Math.random() * 4000; tiltDir = Math.random() < .5 ? -1 : 1; }
  const idleTilt = tiltDir * .16 * bump(now, nextTilt - 3500 + 900, 900);
  head.rotation.set(-.06 - lookY * .05, lookX * .22, e.tilt + idleTilt - lookX * .05);

  // Blunk (av og til et langsomt «katteblunk»), ørene som rister, svansen som vifter, fornøyd ved klikk.
  if (now > nextBlink) { nextBlink = now + 2200 + Math.random() * 2800; if (Math.random() < .25) slowBlinkAt = now; }
  const blink = Math.max(bump(now, nextBlink - 2200, 70), .85 * bump(now, slowBlinkAt + 400, 380));
  const happy = bump((now - tapAt) / 1000, .3, .3);
  happyEyes.visible = happy > .35;
  eyes.visible = !happyEyes.visible;
  eyes.scale.y = Math.max(.1, Math.min(e.open, 1 - blink * .9));
  head.position.y = HEAD_Y + happy * 3;
  if (now > nextTwitch) nextTwitch = now + 1800 + Math.random() * 3000;
  const tw = bump(now, nextTwitch - 1800, 120);
  ears[0].rotation.z = .36 + tw * .28 + happy * .15; ears[1].rotation.z = -.36 - happy * .15;
  tail.rotation.z = Math.sin(now / 430) * (.18 + happy * .2) - .05;

  renderer.render(scene, camera);
  if (leaving && gone > .34) { canvas.style.visibility = 'hidden'; leaving = 0; target = null; return; }
  raf = requestAnimationFrame(frame);
}

function kick() { if (!raf) raf = requestAnimationFrame(frame); }

export function show(el: Element, x: number, y: number) {
  if (!renderer) build();
  mouseX = x; mouseY = y;
  if (el === target && !leaving) return;
  target = el; leaving = 0;
  // Ny inngang hver gang, aldri den samme som sist.
  // Inn fra siden bare bak brede knapper: bak en rund kule eller en smal knapp ville den sveve i lufta ved siden av.
  const r = el.getBoundingClientRect();
  const br = getComputedStyle(el).borderTopLeftRadius, rad = /%$/.test(br) ? parseFloat(br) / 100 * r.width : parseFloat(br) || 0;
  const wide = r.width >= 140 && rad < r.width * .45;
  slideW = Math.min(85, r.width / 2 - 12);
  const pick = STYLES.filter(s => s !== lastStyle && (s !== 'slide' || wide || STYLES.length === 1));
  style = (pick.length ? pick : STYLES)[Math.floor(Math.random() * (pick.length || STYLES.length))];
  lastStyle = style;
  side = x < innerWidth / 2 ? -1 : 1;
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

/** Bare til testene: velger inngang. */
export function _style(s: Style) { lastStyle = ''; STYLES.splice(0, STYLES.length, s); }
export function _debug(): Object3D { return cat; }
