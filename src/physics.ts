export interface Ball { x: number; z: number; vx: number; vz: number; out?: boolean }

/** Hullene fanger en kule når midten kommer nærmere enn dette. */
const PR_CORNER = 0.33, PR_SIDE = 0.3;

/** Enkel 2D-fysikk for poolkuler: like tunge kuler, vant rundt hele bordet. Hullene er åpne bare når `pockets` er på. */
export class Pool {
  balls: Ball[] = [];
  /** Åpne hull (i spill mot Pim). Ellers er de stengt, fordi kulene også er menyen. */
  pockets = false;
  /** Kuler som har gått i hull siden sist lista ble tømt (indekser). */
  potted: number[] = [];
  /** Lyd: kule mot kule ('ball') eller vant ('rail'), med farten i treffet. Ikke satt på kopier. */
  onHit?: (kind: 'ball' | 'rail', speed: number) => void;
  readonly holes: { x: number; z: number; r: number }[];
  constructor(public halfL: number, public halfW: number, public r: number) {
    this.holes = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.holes.push({ x: sx * halfL, z: sz * halfW, r: PR_CORNER });
    for (const sz of [-1, 1]) this.holes.push({ x: 0, z: sz * (halfW + 0.05), r: PR_SIDE });
  }

  /** Kopi til å regne på (Pim prøver støtet i hodet før hun skyter). */
  clone() {
    const p = new Pool(this.halfL, this.halfW, this.r);
    p.pockets = this.pockets;
    p.balls = this.balls.map(b => ({ ...b }));
    return p;
  }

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
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.out) continue;
      b.x += b.vx * h;
      b.z += b.vz * h;
      const s = Math.hypot(b.vx, b.vz);
      if (s > 0) {
        let ns = s - (0.85 + 0.28 * s) * h;
        if (ns < 0.03) ns = 0;
        b.vx *= ns / s;
        b.vz *= ns / s;
      }
      if (this.pockets && this.holes.some(p => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < p.r * p.r)) {
        b.out = true; b.vx = b.vz = 0;
        this.potted.push(i);
        continue;
      }
      if (b.x > halfL - r) { this.onHit?.('rail', b.vx); b.x = halfL - r; b.vx = -Math.abs(b.vx) * 0.8; }
      if (b.x < -halfL + r) { this.onHit?.('rail', -b.vx); b.x = -halfL + r; b.vx = Math.abs(b.vx) * 0.8; }
      if (b.z > halfW - r) { this.onHit?.('rail', b.vz); b.z = halfW - r; b.vz = -Math.abs(b.vz) * 0.8; }
      if (b.z < -halfW + r) { this.onHit?.('rail', -b.vz); b.z = -halfW + r; b.vz = Math.abs(b.vz) * 0.8; }
    }
    for (let i = 0; i < balls.length; i++) {
      if (balls[i].out) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        if (b.out) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 4 * r * r || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, push = (2 * r - d) / 2;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          this.onHit?.('ball', -vn);
          const j2 = -(1 + 0.94) * vn / 2;
          a.vx -= j2 * nx; a.vz -= j2 * nz;
          b.vx += j2 * nx; b.vz += j2 * nz;
        }
      }
    }
  }

  get moving() {
    return this.balls.some(b => !b.out && b.vx * b.vx + b.vz * b.vz > 1e-4);
  }
}
