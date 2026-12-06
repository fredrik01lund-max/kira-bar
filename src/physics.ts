/**
 * Kule på bordet. (vx, vz) er farten. (rx, rz) er rullingen: farten kula ville hatt om den rullet uten å gli,
 * regnet ut fra hvordan den snurrer rundt de liggende aksene. Er de like, ruller kula; er de ulike, glir den mot filten.
 * side er snurr rundt den stående aksen (skru), målt som fart på kuleoverflaten; positiv = mot klokka sett ovenfra (høyreskru).
 */
export interface Ball { x: number; z: number; vx: number; vz: number; rx?: number; rz?: number; side?: number; out?: boolean }

/* Mål: bordet er 5 enheter langt, så 1 enhet er omtrent en halv meter på et ekte bord. */
const G = 19.3;          // tyngdekraft i bordets enheter per sekund²
const MU_SLIDE = 0.2;    // friksjon når kula glir mot filten
const ROLL_A = 0.55, ROLL_B = 0.13; // bremsing når kula ruller (litt mer enn på et ekte bord, så støtene ikke varer evig)
const SIDE_DECAY = 2.2;  // skru dør ut
const E_BALL = 0.95;     // kule mot kule
const MU_CUSH = 0.18;    // friksjon mot vanten (gir skru virkning)
/** Hvor langt fra hjørnet / midten åpningen i vanten begynner. */
const MOUTH_CORNER = 0.5, MOUTH_SIDE = 0.33;

/** Farten kula får av et støt med styrke 0–1. Litt krum, så de rolige støtene blir lettere å treffe. */
export const shotSpeed = (power: number) => 2.5 + 15 * Math.pow(Math.max(0, power), 1.3);

interface Seg { ax: number; az: number; bx: number; bz: number }
interface Hole { x: number; z: number; r: number }

/**
 * 2D-fysikk for poolkuler med glidning, rulling og skru. Vantene er streker med runde ender, så kula kan slå i hjørnet
 * på en hullåpning og sprette ut igjen. Hullene er åpne bare når `pockets` er på; ellers er vantene hele, fordi kulene også er menyen.
 */
export class Pool {
  balls: Ball[] = [];
  pockets = false;
  /** Kuler som har gått i hull siden sist lista ble tømt (indekser). */
  potted: number[] = [];
  /** Lyd: kule mot kule ('ball') eller vant ('rail'), med farten i treffet. Ikke satt på kopier. */
  onHit?: (kind: 'ball' | 'rail', speed: number) => void;
  readonly holes: Hole[] = [];
  private open: Seg[] = [];
  private closed: Seg[] = [];

  constructor(public halfL: number, public halfW: number, public r: number) {
    const L = halfL, W = halfW, mc = MOUTH_CORNER, ms = MOUTH_SIDE;
    const s = (ax: number, az: number, bx: number, bz: number) => ({ ax, az, bx, bz });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.holes.push({ x: sx * (L + 0.05), z: sz * (W + 0.05), r: 0.26 });
    for (const sz of [-1, 1]) this.holes.push({ x: 0, z: sz * (W + 0.17), r: 0.24 });
    for (const sz of [-1, 1]) {
      // langsidene, delt av midthullet
      this.open.push(s(-L + mc, sz * W, -ms, sz * W), s(ms, sz * W, L - mc, sz * W));
      // kantene inn mot hjørnehullene (45°) og midthullet (nesten rett ut)
      for (const sx of [-1, 1]) {
        this.open.push(s(sx * (L - mc), sz * W, sx * (L - mc + 0.32), sz * (W + 0.32)));
        this.open.push(s(sx * L, sz * (W - mc), sx * (L + 0.32), sz * (W - mc + 0.32)));
        this.open.push(s(sx * ms, sz * W, sx * (ms - 0.05), sz * (W + 0.34)));
      }
      this.closed.push(s(-L, sz * W, L, sz * W));
    }
    for (const sx of [-1, 1]) {
      this.open.push(s(sx * L, -W + mc, sx * L, W - mc));
      this.closed.push(s(sx * L, -W, sx * L, W));
    }
  }

  /** Kopi til å regne på (Pim prøver støtet i hodet før hun skyter). */
  clone() {
    const p = new Pool(this.halfL, this.halfW, this.r);
    p.pockets = this.pockets;
    p.balls = this.balls.map(b => ({ ...b }));
    return p;
  }

  /**
   * Køen treffer kula med farten v i retning (dx, dz). spinX: sideskru (−1 venstre … 1 høyre), spinY: høyt/lavt treff
   * (1 = høyt, følger etter; −1 = lavt, trekker tilbake). Midt på = kula glir først, så ruller den.
   */
  strike(i: number, dx: number, dz: number, v: number, spinX = 0, spinY = 0) {
    const b = this.balls[i], off = 0.5; // køen treffer høyst en halv radius fra midten
    b.vx = dx * v; b.vz = dz * v;
    const roll = 2.5 * spinY * off * v;
    b.rx = dx * roll; b.rz = dz * roll;
    b.side = 2.5 * spinX * off * v;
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
    const { balls, r } = this;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.out) continue;
      this.cloth(b, h);
      b.x += b.vx * h;
      b.z += b.vz * h;
      if (this.pockets && this.holes.some(p => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < p.r * p.r)) {
        b.out = true; b.vx = b.vz = 0; b.rx = b.rz = b.side = 0;
        this.potted.push(i);
        continue;
      }
      for (const sg of this.pockets ? this.open : this.closed) this.cushion(b, sg);
      // sikkerhetsnett: ingen kule utenfor bordet
      const lim = this.pockets ? 0.45 : 0;
      b.x = Math.max(-this.halfL - lim, Math.min(this.halfL + lim, b.x));
      b.z = Math.max(-this.halfW - lim, Math.min(this.halfW + lim, b.z));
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
          // Kulene bytter fart langs linja mellom dem. Snurren blir igjen i hver kule (det er den som gir følge- og trekkstøt).
          const j2 = -(1 + E_BALL) * vn / 2;
          a.vx -= j2 * nx; a.vz -= j2 * nz;
          b.vx += j2 * nx; b.vz += j2 * nz;
          // litt friksjon mellom kulene: skru og glidning drar den andre kula ørlite til siden («kast»)
          const tx = -nz, tz = nx;
          const slip = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz + (a.side ?? 0) + (b.side ?? 0);
          const k = Math.min(0.06 * j2, Math.abs(slip) / 7) * Math.sign(slip);
          a.vx += k * tx; a.vz += k * tz;
          b.vx -= k * tx; b.vz -= k * tz;
        }
      }
    }
  }

  /** Filten: glir kula, tar friksjonen den mot rulling; ruller den, bremser den sakte. */
  private cloth(b: Ball, h: number) {
    let rx = b.rx ?? b.vx, rz = b.rz ?? b.vz;
    const sx = b.vx - rx, sz = b.vz - rz, slip = Math.hypot(sx, sz);
    const f = MU_SLIDE * G * h;
    if (slip > 3.5 * f) {
      // glir: farten mister f, rullingen får 2,5 f (massiv kule), forskjellen krymper med 3,5 f
      const ux = sx / slip, uz = sz / slip;
      b.vx -= ux * f; b.vz -= uz * f;
      rx += ux * 2.5 * f; rz += uz * 2.5 * f;
    } else {
      // ruller: farten og snurren følger hverandre
      const nvx = (5 * b.vx + 2 * rx) / 7, nvz = (5 * b.vz + 2 * rz) / 7;
      const s = Math.hypot(nvx, nvz);
      let ns = s - (ROLL_A + ROLL_B * s) * h;
      if (ns < 0.02) ns = 0;
      const k = s > 0 ? ns / s : 0;
      b.vx = rx = nvx * k; b.vz = rz = nvz * k;
    }
    b.rx = rx; b.rz = rz;
    const sd = b.side ?? 0;
    if (sd) { const ns = Math.abs(sd) - SIDE_DECAY * h; b.side = ns > 0 ? Math.sign(sd) * ns : 0; }
  }

  /** Kula mot en vantstrek (eller den runde enden av den). */
  private cushion(b: Ball, s: Seg) {
    const r = this.r, ex = s.bx - s.ax, ez = s.bz - s.az, l2 = ex * ex + ez * ez;
    const t = Math.max(0, Math.min(1, ((b.x - s.ax) * ex + (b.z - s.az) * ez) / l2));
    const px = s.ax + ex * t, pz = s.az + ez * t;
    let nx = b.x - px, nz = b.z - pz;
    const d = Math.hypot(nx, nz);
    if (d >= r || d === 0) return;
    nx /= d; nz /= d;
    b.x = px + nx * r; b.z = pz + nz * r;
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) return;
    this.onHit?.('rail', -vn);
    // gummien spretter mindre jo hardere kula kommer
    const e = Math.max(0.6, 0.84 - 0.012 * -vn);
    b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz;
    // skru: kula griper i vanten og endrer vinkel; skruen brukes litt opp
    const tx = -nz, tz = nx, side = b.side ?? 0;
    const slip = b.vx * tx + b.vz * tz + side;
    const dv = Math.min(MU_CUSH * (1 + e) * -vn, Math.abs(slip) * 2 / 7) * Math.sign(slip);
    b.vx -= dv * tx; b.vz -= dv * tz;
    b.side = side - 2.5 * dv;
    // rulling inn mot vanten tas mest opp av gummien
    const rx = b.rx ?? b.vx, rz = b.rz ?? b.vz, rn = rx * nx + rz * nz;
    if (rn < 0) { b.rx = rx - rn * nx * 0.8; b.rz = rz - rn * nz * 0.8; }
  }

  get moving() {
    return this.balls.some(b => !b.out && (b.vx * b.vx + b.vz * b.vz > 1e-4 || (b.rx ?? 0) ** 2 + (b.rz ?? 0) ** 2 > 1e-3));
  }
}
