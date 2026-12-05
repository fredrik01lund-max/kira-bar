import * as THREE from 'three';
import { makeCanvas, tex, mat } from './util';
import { glows } from './glow';

const SERIF = 'Georgia, "Times New Roman", serif';
const WORD1 = 'Kira Bar';
const WORD2 = '& Restaurant';
export const SIGN_STEPS = WORD1.replace(/ /g, '').length + WORD2.replace(/ /g, '').length + 1;

function neonText(g: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, lit: number, startIdx: number, glow: string, dim: number) {
  g.font = font;
  g.textBaseline = 'alphabetic';
  let idx = startIdx;
  for (const ch of text) {
    const w = g.measureText(ch).width;
    if (ch !== ' ') {
      const on = idx < lit && idx !== dim;
      if (on) {
        g.shadowColor = glow; g.shadowBlur = 34; g.fillStyle = glow;
        g.fillText(ch, x, y);
        g.shadowBlur = 14; g.fillStyle = '#f4fbff';
        g.fillText(ch, x, y);
      } else {
        g.shadowBlur = 0; g.fillStyle = 'rgba(140,175,215,.16)';
        g.fillText(ch, x, y);
      }
      idx++;
    }
    x += w;
  }
  g.shadowBlur = 0;
  return idx;
}

function banner(text: string, w: number, h: number, colors: string[], bg: string) {
  const [c, g] = makeCanvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.font = `bold ${h * 0.72}px Arial, sans-serif`;
  g.textBaseline = 'middle';
  const total = g.measureText(text).width + (text.length - 1) * 6;
  let x = (w - total) / 2;
  [...text].forEach((ch, i) => {
    g.fillStyle = colors[i % colors.length];
    g.fillText(ch, x, h / 2 + 2);
    x += g.measureText(ch).width + 6;
  });
  return tex(c);
}

/** Thailands flagg: rød, hvit, blå, hvit, rød (1:1:2:1:1). */
function thaiFlag() {
  const [c, g] = makeCanvas(360, 240);
  ['#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'].forEach((col, i) => { g.fillStyle = col; g.fillRect(0, i * 40, 360, 41); });
  return tex(c);
}

export function buildStreet() {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const glowMats: THREE.Material[] = [];
  const glow = (color: string) => { const m = new THREE.MeshBasicMaterial({ color, toneMapped: false }); glowMats.push(m); return m; };

  // --- Bakke ---
  box(90, 0.2, 30, mat('#15172a', { roughness: 0.95 }), 0, -0.28, 18.4);
  box(90, 0.36, 3.5, mat('#3b3e58', { roughness: 0.9 }), 0, -0.18, 1.75);
  const curb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.2, 0.22), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 70);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 70; i++) {
    m4.setPosition(-34.5 + i, -0.09, 3.55);
    curb.setMatrixAt(i, m4);
    curb.setColorAt(i, col.set(i % 2 ? '#e9e9ee' : '#14141c'));
  }
  g.add(curb);
  for (let i = -12; i <= 12; i++) box(1.7, 0.02, 0.16, mat('#8f7a2a', { roughness: 0.9 }), i * 3.2, -0.17, 8.2);

  // --- Fasade ---
  const glass = new THREE.MeshStandardMaterial({ color: '#16224f', transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2 });
  const frame = mat('#0c1030', { roughness: 0.5 });
  const lime = mat('#8fdc2f', { roughness: 0.5, emissive: '#3a6a00', emissiveIntensity: 0.5 });
  box(8.5, 1.3, 0.3, mat('#ff6a2b', { roughness: 0.8, emissive: '#5a1a00', emissiveIntensity: 0.35 }), -5.85, 0.65, 0);
  box(8.5, 2.5, 0.06, glass, -5.85, 2.55, 0);
  box(8.5, 3.8, 0.06, glass, 5.85, 1.9, 0);
  for (const x of [-10.1, -5.85, 5.85, 10.1]) box(0.14, 3.8, 0.2, frame, x, 1.9, 0);
  for (const s of [-1, 1]) box(0.3, 3.9, 0.45, lime, s * 1.52, 1.95, 0.05);
  box(3.34, 0.6, 0.45, lime, 0, 3.6, 0.05);
  const welcome = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.46), new THREE.MeshBasicMaterial({
    map: banner('WELCOME', 540, 92, ['#ff4d6d', '#ffd23f', '#3bceac', '#7fd4ff', '#ff9a3c', '#c86bff', '#8fdc2f'], '#161a3a'), toneMapped: false,
  }));
  welcome.position.set(0, 3.6, 0.285);
  g.add(welcome);
  box(20.6, 0.5, 0.5, mat('#1b2150'), 0, 4.1, 0.1);
  const awning = box(21, 0.08, 2.3, mat('#5d6178', { metalness: 0.5, roughness: 0.45 }), 0, 4.34, 0.95);
  awning.rotation.x = 0.06;
  box(20.6, 3.4, 0.3, mat('#121742', { roughness: 0.9 }), 0, 6.0, -0.7);

  // Plantekasser av paller, med blomster
  const slat = mat('#d2542c', { roughness: 0.75 });
  for (let k = 0; k < 4; k++) {
    const cx = 2.95 + k * 1.98;
    for (let i = 0; i < 5; i++) box(1.9, 0.15, 0.08, slat, cx, 0.12 + i * 0.23, 1.0);
    box(1.9, 1.1, 0.7, mat('#2a1a12'), cx, 0.55, 0.6);
  }
  const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 90);
  const fc = ['#ff7ab8', '#c86bff', '#ffffff', '#ffd23f', '#3a9d4a', '#3a9d4a'];
  for (let i = 0; i < 90; i++) {
    m4.setPosition(2.05 + Math.random() * 7.8, 1.14 + Math.random() * 0.16, 0.35 + Math.random() * 0.6);
    flowers.setMatrixAt(i, m4);
    flowers.setColorAt(i, col.set(fc[i % fc.length]));
  }
  g.add(flowers);
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), mat('#2f8f4a', { roughness: 0.6 }));
    leaf.scale.set(0.34, 1, 0.08);
    leaf.position.set(2.5 + Math.sin(i * 2) * 0.25, 1.55, 0.6);
    leaf.rotation.set(0.2, i * 1.2, (i - 2) * 0.32);
    g.add(leaf);
  }

  // --- Lyslenker ---
  const palette = ['#ff4d6d', '#ffd23f', '#3bceac', '#7fd4ff', '#c86bff', '#ff9a3c'];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), 240);
  let bi = 0;
  const bulbCols: number[] = [];
  for (let x = -9.8; x <= -2.0; x += 0.52) {
    const n = 3 + Math.floor(Math.random() * 3);
    for (let j = 0; j < n; j++) {
      m4.setPosition(x, 1.22 - j * 0.2, 0.19);
      bulbs.setMatrixAt(bi, m4);
      bulbCols.push((bi * 7 + j) % palette.length);
      bi++;
    }
  }
  for (let x = -10.2; x <= 10.2; x += 0.36) {
    m4.setPosition(x, 4.2, 2.08);
    bulbs.setMatrixAt(bi, m4);
    bulbCols.push(-1);
    bi++;
  }
  bulbs.count = bi;
  g.add(bulbs);
  // blå «istapper» til høyre
  for (let x = 2.2; x <= 10; x += 1.15) {
    const len = 0.9 + Math.random() * 0.8;
    box(0.035, len, 0.035, glow('#3f7bff'), x, 4.2 - len / 2, 2.0);
  }

  // Oransje kule-lamper bak vinduet
  const lamps: THREE.Group[] = [];
  for (const x of [-8.6, -6.6, -4.6]) {
    const l = new THREE.Group();
    l.position.set(x, 4.1, -0.8);
    box(0.02, 1.0, 0.02, mat('#ddd'), 0, -0.5, 0, l);
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshStandardMaterial({ color: '#ff6a2b', emissive: '#ff4a12', emissiveIntensity: 1.4, roughness: 0.4 }));
    s.position.y = -1.2;
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), glow('#fff3e0'));
    d.position.set(0, -1.2, 0.3);
    l.add(s, d);
    g.add(l);
    lamps.push(l);
  }

  // Thailands flagg på skrå stenger på hver side av inngangen – vaier i vinden
  const thaiTex = thaiFlag();
  const FW = 1.75, FH = 1.17, POLE = 2.5;
  const thaiFlags = [-1, 1].map(s => {
    const pole = new THREE.Group();
    pole.position.set(s * 1.95, 2.2, 0.3);
    pole.rotation.set(0.5, 0, -s * 0.16);
    box(0.05, POLE, 0.05, mat('#efe9d8'), 0, POLE / 2, 0, pole);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), mat('#f6c81a', { metalness: 0.6, roughness: 0.3 }));
    knob.position.y = POLE + 0.05;
    const geo = new THREE.PlaneGeometry(FW, FH, 14, 6);
    geo.translate(FW / 2, 0, 0);
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: thaiTex, emissiveMap: thaiTex, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.85, side: THREE.DoubleSide }));
    f.position.y = POLE - FH / 2 - 0.04;
    f.scale.x = s;
    f.userData.base = Float32Array.from(geo.attributes.position.array);
    pole.add(knob, f);
    g.add(pole);
    return f;
  });

  // --- Neonskiltet ---
  const [sc, sg] = makeCanvas(1600, 560);
  const signTex = tex(sc);
  let lastKey = '';
  const drawSign = (lit: number, dim: number) => {
    const key = lit + ':' + dim;
    if (key === lastKey) return;
    lastKey = key;
    sg.clearRect(0, 0, 1600, 560);
    let idx = neonText(sg, WORD1, 60, 300, `bold 250px ${SERIF}`, lit, 0, '#58b8ff', dim);
    idx = neonText(sg, WORD2, 470, 450, `italic bold 118px ${SERIF}`, lit, idx, '#58b8ff', dim);
    // cocktailglass
    const on = idx < lit && idx !== dim;
    sg.lineWidth = 16; sg.lineCap = 'round'; sg.lineJoin = 'round';
    const stroke = (c: string, path: () => void) => {
      sg.strokeStyle = on ? c : 'rgba(140,175,215,.16)';
      sg.shadowColor = c; sg.shadowBlur = on ? 30 : 0;
      sg.beginPath(); path(); sg.stroke();
      if (on) { sg.shadowBlur = 8; sg.strokeStyle = '#fff'; sg.lineWidth = 6; sg.beginPath(); path(); sg.stroke(); sg.lineWidth = 16; }
    };
    stroke('#ffe55c', () => { sg.moveTo(1290, 110); sg.lineTo(1540, 110); sg.lineTo(1415, 290); sg.closePath(); });
    stroke('#58b8ff', () => { sg.moveTo(1415, 290); sg.lineTo(1415, 470); sg.moveTo(1345, 480); sg.lineTo(1485, 480); });
    stroke('#ff5fd2', () => { sg.arc(1525, 90, 44, Math.PI * 0.9, Math.PI * 1.9); sg.moveTo(1400, 160); sg.lineTo(1320, 40); });
    sg.shadowBlur = 0;
    signTex.needsUpdate = true;
  };
  drawSign(0, -1);
  const sign = new THREE.Group();
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.8), new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false, depthWrite: false }));
  sign.add(signMesh);
  g.add(sign);
  const signLight = new THREE.PointLight('#58b8ff', 0, 26, 1.7);
  sign.add(signLight);
  signLight.position.set(0, -0.6, 3.2);

  // OPEN-skilt
  const [oc, og] = makeCanvas(256, 128);
  const openTex = tex(oc);
  const openMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.48), new THREE.MeshBasicMaterial({ map: openTex, transparent: true, toneMapped: false }));
  openMesh.position.set(-2.35, 2.5, 0.12);
  g.add(openMesh);
  const setOpen = (open: boolean) => {
    og.clearRect(0, 0, 256, 128);
    og.lineWidth = 8;
    og.strokeStyle = open ? '#ff4d6d' : 'rgba(255,77,109,.18)';
    og.shadowColor = '#ff4d6d'; og.shadowBlur = open ? 18 : 0;
    og.beginPath(); og.roundRect(14, 14, 228, 100, 26); og.stroke();
    og.fillStyle = open ? '#9fe0ff' : 'rgba(127,212,255,.18)';
    og.shadowColor = '#58b8ff';
    og.font = 'bold 60px Arial, sans-serif'; og.textAlign = 'center'; og.textBaseline = 'middle';
    og.fillText('OPEN', 128, 68);
    og.shadowBlur = 0;
    openTex.needsUpdate = true;
  };

  // --- Strømstolpe med paller, og ledninger ---
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 11, 10), mat('#6b5a4a', { roughness: 0.9 }));
  pole.position.set(-2.9, 5.5, 2.7);
  g.add(pole);
  for (let i = 0; i < 12; i++) box(0.95, 0.15, 0.95, mat(i % 3 === 2 ? '#3f9d55' : '#e8e4da', { roughness: 0.8 }), -2.9, 0.12 + i * 0.21, 2.7);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20), mat('#0a0a12'));
  coil.position.set(-2.9, 8.2, 2.9);
  g.add(coil);
  const wireMat = new THREE.LineBasicMaterial({ color: '#03040c' });
  for (let k = 0; k < 6; k++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, x = -40 + u * 80;
      const sag = (0.9 + k * 0.2) * Math.sin(Math.min(1, Math.abs(x + 2.9) / 37) * Math.PI);
      pts.push(new THREE.Vector3(x, 10.4 - k * 0.42 - sag, 2.7 + k * 0.05));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }

  // --- Scooter ---
  const scooter = new THREE.Group();
  const red = mat('#e23b2e', { roughness: 0.35 });
  const tyre = mat('#0c0c10', { roughness: 0.9 });
  for (const x of [-0.75, 0.75]) {
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.11, 8, 18), tyre);
    w.position.set(x, 0.38, 0);
    scooter.add(w);
  }
  box(1.25, 0.28, 0.42, red, -0.05, 0.62, 0, scooter);
  box(0.75, 0.16, 0.4, mat('#17171d'), -0.3, 0.86, 0, scooter);
  const fr = box(0.16, 0.95, 0.4, red, 0.68, 0.95, 0, scooter); fr.rotation.z = 0.28;
  box(0.08, 0.08, 0.7, mat('#222'), 0.56, 1.42, 0, scooter);
  box(0.42, 0.62, 0.36, mat('#f6c81a', { roughness: 0.6 }), -0.2, 1.28, 0, scooter);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat('#7fd4ff', { roughness: 0.25 }));
  helmet.position.set(-0.13, 1.82, 0);
  scooter.add(helmet);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), glow('#fff6c8'));
  head.position.set(0.84, 1.08, 0);
  scooter.add(head);
  const headLight = new THREE.PointLight('#fff0b0', 14, 9, 1.6);
  headLight.position.set(1.6, 0.9, 0);
  scooter.add(headLight);
  scooter.position.set(-40, -0.18, 6.6);
  g.add(scooter);

  // --- Palmer, stjerner, måne ---
  for (const [x, z, s] of [[-13.5, -3, 1.15], [13, -4, 1.0], [-17, 1, 0.8]] as const) {
    const p = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 8, 8), mat('#3a2c22', { roughness: 1 }));
    trunk.position.y = 4;
    p.add(trunk);
    for (let i = 0; i < 8; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat('#14402c', { roughness: 0.9 }));
      leaf.scale.set(2.3, 0.07, 0.42);
      const a = (i / 8) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 1.8, 7.9, Math.sin(a) * 1.8);
      leaf.rotation.set(0, -a, -0.38);
      p.add(leaf);
    }
    p.position.set(x, 0, z);
    p.scale.setScalar(s);
    p.rotation.z = (x > 0 ? -1 : 1) * 0.05;
    g.add(p);
  }
  const sp: number[] = [];
  for (let i = 0; i < 320; i++) sp.push((Math.random() - 0.5) * 220, 9 + Math.random() * 70, -60 - Math.random() * 30);
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: '#dfe8ff', size: 0.45, fog: false, transparent: true, opacity: 0.9 });
  g.add(new THREE.Points(starGeo, starMat));
  const moon = new THREE.Mesh(new THREE.CircleGeometry(3, 32), new THREE.MeshBasicMaterial({ color: '#fff1c2', fog: false, toneMapped: false }));
  moon.position.set(-26, 34, -80);
  g.add(moon);

  // --- Lys ---
  const door = new THREE.PointLight('#ffb070', 40, 12, 1.7);
  door.position.set(0, 2.4, 1.6);
  g.add(door);
  const green = new THREE.PointLight('#8fdc2f', 10, 7, 1.8);
  green.position.set(0, 3.2, 1.4);
  g.add(green);

  let flick = -1, flickUntil = 0, lit = 0;
  // alt som lyser av seg selv får glød rundt seg
  const litMats = new Set<THREE.Material>([welcome.material, bulbs.material, signMesh.material, openMesh.material, moon.material, ...glowMats]);
  g.traverse(o => { const m = (o as THREE.Mesh).material; if (m && !Array.isArray(m) && litMats.has(m)) glows(o); });

  return {
    group: g,
    sign,
    setSign(n: number) { lit = n; drawSign(lit, flick); signLight.intensity = 130 * (n / SIGN_STEPS); },
    setOpen,
    /** n = 1 om natta, 0 om dagen. */
    setNight(n: number) { starMat.opacity = 0.9 * n; moon.visible = n > 0.5; door.intensity = 12 + 28 * n; headLight.intensity = 14 * n; },
    update(t: number, calm: boolean) {
      // lyslenker blinker
      for (let i = 0; i < bulbs.count; i++) {
        const c = bulbCols[i];
        if (c < 0) col.set('#fff6dc').multiplyScalar(0.75 + 0.25 * Math.sin(t * 2 + i * 0.7));
        else col.set(palette[(c + (calm ? 0 : Math.floor(t * 1.5 + i * 0.37))) % palette.length]);
        bulbs.setColorAt(i, col);
      }
      bulbs.instanceColor!.needsUpdate = true;
      if (calm) return;
      lamps.forEach((l, i) => (l.rotation.z = Math.sin(t * 1.4 + i * 1.7) * 0.06));
      thaiFlags.forEach((f, n) => {
        const p = f.geometry.attributes.position, b = f.userData.base as Float32Array;
        for (let i = 0; i < p.count; i++) {
          const x = b[i * 3], y = b[i * 3 + 1], k = x / FW;
          p.setZ(i, k * (0.17 * Math.sin(x * 3.4 - t * 5.2 + n * 2) + 0.07 * Math.sin(x * 6.1 + y * 2 - t * 7.3)));
          p.setY(i, y - k * k * 0.2 + k * 0.05 * Math.sin(x * 2.2 - t * 3.1 + n));
        }
        p.needsUpdate = true;
        f.geometry.computeVertexNormals();
      });
      // scooter kjører forbi
      const cyc = (t + 5) % 12;
      scooter.position.x = -34 + cyc * 14;
      scooter.position.y = -0.18 + Math.abs(Math.sin(t * 16)) * 0.012;
      // et neonbokstav som flimrer av og til
      if (lit >= SIGN_STEPS) {
        if (t > flickUntil && flick >= 0) { flick = -1; drawSign(lit, -1); }
        if (flick < 0 && Math.random() < 0.004) { flick = Math.floor(Math.random() * SIGN_STEPS); flickUntil = t + 0.09; drawSign(lit, flick); }
      }
    },
  };
}
