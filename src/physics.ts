export interface Ball { x: number; z: number; vx: number; vz: number }

/** Enkel 2D-fysikk for poolkuler: like tunge kuler, vant rundt hele bordet (hullene er stengt). */
export class Pool {
  balls: Ball[] = [];
  constructor(public halfL: number, public halfW: number, public r: number) {}

  step(dt: number) {
    let t = Math.min(dt, 0.05);
    const h = 1 / 240;
    while (t > 1e-6) {
      const s = Math.min(h, t);
      this.sub(s);
      t -= s;
    }
  }

  private sub(h: number) {
    const { balls, r, halfL, halfW } = this;
    for (const b of balls) {
      b.x += b.vx * h;
      b.z += b.vz * h;
      const s = Math.hypot(b.vx, b.vz);
      if (s > 0) {
        let ns = s - (0.85 + 0.28 * s) * h;
        if (ns < 0.03) ns = 0;
        b.vx *= ns / s;
        b.vz *= ns / s;
      }
      if (b.x > halfL - r) { b.x = halfL - r; b.vx = -Math.abs(b.vx) * 0.8; }
      if (b.x < -halfL + r) { b.x = -halfL + r; b.vx = Math.abs(b.vx) * 0.8; }
      if (b.z > halfW - r) { b.z = halfW - r; b.vz = -Math.abs(b.vz) * 0.8; }
      if (b.z < -halfW + r) { b.z = -halfW + r; b.vz = Math.abs(b.vz) * 0.8; }
    }
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 4 * r * r || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, push = (2 * r - d) / 2;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          const j2 = -(1 + 0.94) * vn / 2;
          a.vx -= j2 * nx; a.vz -= j2 * nz;
          b.vx += j2 * nx; b.vz += j2 * nz;
        }
      }
    }
  }

  get moving() {
    return this.balls.some(b => b.vx * b.vx + b.vz * b.vz > 1e-4);
  }
}
