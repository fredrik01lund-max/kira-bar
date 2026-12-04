import { makeCanvas } from './util';

/**
 * Dragemaleriet, tegnet på nytt i kode i en vennlig tegneseriestil.
 * Inspirert av veggen på Kira (gyllen drage, poolkuler, solnedgang) – ikke en kopi av det ekte maleriet.
 */
export function drawMural() {
  const Wd = 1400, Hd = 560;
  const [c, g] = makeCanvas(Wd, Hd);

  // Himmel
  const sky = g.createLinearGradient(0, 0, Wd, Hd);
  sky.addColorStop(0, '#ffcf8f'); sky.addColorStop(0.45, '#ffb0a8'); sky.addColorStop(1, '#a58fe0');
  g.fillStyle = sky; g.fillRect(0, 0, Wd, Hd);
  // skyer
  const cloud = (x: number, y: number, s: number, col: string) => {
    g.fillStyle = col;
    for (const [dx, dy, r] of [[0, 0, 60], [70, 14, 46], [-66, 16, 42], [28, -30, 44], [-30, -22, 38]]) {
      g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); g.fill();
    }
  };
  cloud(1180, 110, 1.2, 'rgba(255,255,255,.28)');
  cloud(760, 470, 1.4, 'rgba(255,240,220,.25)');
  cloud(420, 70, 0.9, 'rgba(255,255,255,.22)');
  cloud(1290, 430, 1.0, 'rgba(140,110,210,.3)');

  // --- Kropp: avsmalnende slange langs en kurve ---
  const N = 150;
  const P = (t: number) => {
    const x = 360 + t * 960;
    const y = 280 + Math.sin(t * Math.PI * 2.35 + 0.5) * (105 - t * 35) - t * 20;
    return [x, y] as const;
  };
  const rad = (t: number) => 82 * Math.pow(1 - t, 0.8) + 10;
  const pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return { t, p: P(t), r: rad(t) }; });
  const normal = (i: number) => {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(N, i + 1)].p;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l] as const; // peker «opp» fra ryggen
  };

  // ryggfinner (bak kroppen)
  for (let i = 6; i < N - 6; i += 7) {
    const { p, r } = pts[i], n = normal(i), nx = pts[i + 3].p;
    g.fillStyle = '#ff7a2f';
    g.beginPath();
    g.moveTo(p[0] + n[0] * r * 0.7, p[1] + n[1] * r * 0.7);
    g.lineTo(p[0] + n[0] * (r + 34 * (r / 70) + 10) - 8, p[1] + n[1] * (r + 34 * (r / 70) + 10));
    g.lineTo(nx[0] + n[0] * r * 0.7, nx[1] + n[1] * r * 0.7);
    g.closePath(); g.fill();
  }
  // halespiss (flamme)
  const tail = pts[N].p;
  const flame = (x: number, y: number, len: number, ang: number, c1: string, c2: string) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -len * 0.2);
    g.quadraticCurveTo(len * 0.55, -len * 0.34, len, 0);
    g.quadraticCurveTo(len * 0.55, len * 0.1, 0, len * 0.2);
    g.closePath(); g.fill(); g.restore();
  };
  flame(tail[0], tail[1], 80, -0.5, '#ff7a2f', '#ffe36b');
  flame(tail[0], tail[1], 62, 0.15, '#ff9a3c', '#fff0a0');
  flame(tail[0], tail[1], 54, -1.15, '#ff9a3c', '#fff0a0');

  // omriss, gullkropp, lys buk
  g.fillStyle = '#8a4b0a';
  for (const { p, r } of pts) { g.beginPath(); g.arc(p[0], p[1], r + 6, 0, 7); g.fill(); }
  for (let i = N; i >= 0; i--) {
    const { p, r } = pts[i];
    const gr = g.createRadialGradient(p[0] - r * 0.3, p[1] - r * 0.4, r * 0.1, p[0], p[1], r);
    gr.addColorStop(0, '#ffe680'); gr.addColorStop(0.7, '#f6b92e'); gr.addColorStop(1, '#e09a17');
    g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
  }
  for (let i = 0; i <= N; i++) {
    const { p, r } = pts[i], n = normal(i);
    g.fillStyle = '#fff3c0';
    g.beginPath(); g.arc(p[0] - n[0] * r * 0.52, p[1] - n[1] * r * 0.52, r * 0.44, 0, 7); g.fill();
  }
  // skjell
  g.strokeStyle = 'rgba(160,90,10,.45)'; g.lineWidth = 3;
  for (let i = 5; i < N - 4; i += 5) {
    const { p, r } = pts[i], n = normal(i);
    const ang = Math.atan2(n[1], n[0]);
    for (const k of [0.15, 0.6]) {
      g.beginPath(); g.arc(p[0] + n[0] * r * k, p[1] + n[1] * r * k, r * 0.3, ang - 1.9, ang - 0.2); g.stroke();
    }
  }

  // bein med klør
  const leg = (i: number, dir: number) => {
    const { p, r } = pts[i], n = normal(i);
    const bx = p[0] - n[0] * r * 0.8, by = p[1] - n[1] * r * 0.8;
    const fx = bx + dir * 46, fy = by + 46;
    g.strokeStyle = '#8a4b0a'; g.lineWidth = 34; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx, by); g.lineTo(fx, fy); g.stroke();
    g.strokeStyle = '#f6b92e'; g.lineWidth = 24;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(fx, fy); g.stroke();
    g.fillStyle = '#fff8e0';
    for (const k of [-1, 0, 1]) { g.beginPath(); g.ellipse(fx + k * 13, fy + 14, 6, 12, k * 0.3, 0, 7); g.fill(); }
    return [fx, fy] as const;
  };
  leg(52, 1);
  const claw = leg(20, -1);

  // poolkuler
  const ball = (x: number, y: number, r: number, col: string, n: string) => {
    g.fillStyle = 'rgba(60,20,60,.22)'; g.beginPath(); g.ellipse(x + r * 0.2, y + r * 1.05, r * 0.9, r * 0.22, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, col); gr.addColorStop(1, col);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(x, y, r, 0.3, 2.6); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r * 0.46, 0, 7); g.fill();
    g.fillStyle = '#111'; g.font = `bold ${r * 0.68}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, x, y + 2);
  };
  ball(claw[0] - 30, claw[1] + 34, 36, '#f08a2c', '5');
  ball(915, 445, 50, '#17171d', '8');
  ball(1120, 150, 58, '#b3262b', '3');
  ball(700, 95, 42, '#2f86e0', '2');

  // --- Hode (forfra, vennlig) ---
  const hx = 250, hy = 250, hr = 150;
  // manke
  for (let i = 0; i < 13; i++) {
    const a = -Math.PI * 1.08 + (i / 12) * Math.PI * 1.16;
    flame(hx + Math.cos(a) * hr * 0.7, hy + Math.sin(a) * hr * 0.7, 120 + (i % 2) * 36, a, '#ff8a2f', '#ffe36b');
  }
  // horn
  const horn = (s: number) => {
    g.strokeStyle = '#8a4b0a'; g.lineWidth = 30; g.lineCap = 'round';
    const path = () => {
      g.beginPath(); g.moveTo(hx + s * 62, hy - 110); g.quadraticCurveTo(hx + s * 96, hy - 200, hx + s * 150, hy - 226);
      g.moveTo(hx + s * 92, hy - 176); g.quadraticCurveTo(hx + s * 70, hy - 214, hx + s * 78, hy - 240);
    };
    path(); g.stroke();
    g.strokeStyle = '#fff1c9'; g.lineWidth = 18; path(); g.stroke();
  };
  horn(-1); horn(1);
  // ører
  for (const s of [-1, 1]) {
    g.fillStyle = '#8a4b0a'; g.beginPath(); g.ellipse(hx + s * 150, hy - 40, 44, 26, s * 0.5, 0, 7); g.fill();
    g.fillStyle = '#ffb07a'; g.beginPath(); g.ellipse(hx + s * 150, hy - 40, 30, 15, s * 0.5, 0, 7); g.fill();
  }
  // ansikt
  g.fillStyle = '#8a4b0a'; g.beginPath(); g.ellipse(hx, hy, hr + 8, hr * 0.9 + 8, 0, 0, 7); g.fill();
  const fg = g.createRadialGradient(hx - 40, hy - 60, 20, hx, hy, hr);
  fg.addColorStop(0, '#ffe98a'); fg.addColorStop(0.75, '#f6b92e'); fg.addColorStop(1, '#e09a17');
  g.fillStyle = fg; g.beginPath(); g.ellipse(hx, hy, hr, hr * 0.9, 0, 0, 7); g.fill();
  // snute
  g.fillStyle = '#fff3c0'; g.beginPath(); g.ellipse(hx, hy + 62, 86, 56, 0, 0, 7); g.fill();
  g.fillStyle = '#8a4b0a';
  g.beginPath(); g.ellipse(hx - 26, hy + 40, 8, 5, 0.4, 0, 7); g.fill();
  g.beginPath(); g.ellipse(hx + 26, hy + 40, 8, 5, -0.4, 0, 7); g.fill();
  // smil med liten hoggtann
  g.strokeStyle = '#8a4b0a'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(hx - 52, hy + 68); g.quadraticCurveTo(hx, hy + 112, hx + 52, hy + 68); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(hx + 26, hy + 84); g.lineTo(hx + 36, hy + 102); g.lineTo(hx + 42, hy + 78); g.closePath(); g.fill();
  // kinn
  g.fillStyle = 'rgba(255,120,120,.5)';
  g.beginPath(); g.ellipse(hx - 100, hy + 34, 26, 16, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(hx + 100, hy + 34, 26, 16, 0, 0, 7); g.fill();
  // øyne (store og blide, blå som på ekte)
  for (const s of [-1, 1]) {
    const ex = hx + s * 58, ey = hy - 34;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, 38, 44, 0, 0, 7); g.fill();
    g.fillStyle = '#2b7fd6'; g.beginPath(); g.arc(ex + s * -6, ey + 6, 26, 0, 7); g.fill();
    g.fillStyle = '#0d1b33'; g.beginPath(); g.arc(ex + s * -6, ey + 6, 15, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + s * -6 - 9, ey - 5, 8, 0, 7); g.fill();
    g.beginPath(); g.arc(ex + s * -6 + 8, ey + 14, 4, 0, 7); g.fill();
    g.strokeStyle = '#8a4b0a'; g.lineWidth = 7;
    g.beginPath(); g.ellipse(ex, ey, 38, 44, 0, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    // bryn
    g.strokeStyle = '#ff8a2f'; g.lineWidth = 14;
    g.beginPath(); g.moveTo(ex - 34, ey - 62 + s * 4); g.quadraticCurveTo(ex, ey - 82, ex + 34, ey - 62 - s * 4); g.stroke();
  }
  // værhår
  g.strokeStyle = '#ff7a2f'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(hx - 80, hy + 56); g.bezierCurveTo(hx - 190, hy + 40, hx - 230, hy + 130, hx - 190, hy + 190); g.stroke();
  g.beginPath(); g.moveTo(hx + 80, hy + 56); g.bezierCurveTo(hx + 200, hy + 60, hx + 190, hy + 170, hx + 250, hy + 200); g.stroke();

  // gnister
  g.fillStyle = 'rgba(255,255,255,.8)';
  for (const [x, y, r] of [[560, 60, 5], [980, 300, 4], [1300, 250, 5], [620, 500, 4], [1210, 500, 6], [470, 470, 3]]) {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return c;
}
