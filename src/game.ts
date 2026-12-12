import type { Table } from './table';
import { GAME_LINES as T } from './content';
import { shotSpeed } from './physics';

export type Side = 'you' | 'pim';
export { shotSpeed };
let last = '';
const pick = (a: string | string[]): string => {
  if (typeof a === 'string') return a;
  let s = a[Math.floor(Math.random() * a.length)];
  if (s === last) s = a[(a.indexOf(s) + 1) % a.length];
  return (last = s);
};

/**
 * Pims nivåer, fra lett til slik hun spiller på Kira. Nivå 4 er Pim slik hun alltid har vært.
 * see: hvor mange støt hun vurderer (de retteste først). wobble: hvor mye hun sikter feil på hvert støt (radianer, standardavvik).
 * plan: regner hun på støtet først (prøver det på en kopi av bordet)? Uten det tar hun bare et av de retteste, slik en nybegynner gjør.
 * check: prøver hun støtet med ørlite feil sikte før hun velger det? miss: hvor ofte hun bommer på et sikkert støt.
 * run: hvor mange kuler hun høyst senker på én tur før hun «bommer» og slipper deg til igjen.
 * Tallene er målt med .tmp/pimtest (Pim mot regnede gjester): nivå 1 gir under en halv kule per tur, nivå 4 omtrent tre.
 */
export const LEVELS = [
  { see: 2, wobble: 0.05, plan: false, check: false, miss: 0, run: 1 },
  { see: 4, wobble: 0.028, plan: true, check: false, miss: 0, run: 2 },
  { see: 12, wobble: 0.014, plan: true, check: false, miss: 0, run: 3 },
  { see: 36, wobble: 0, plan: true, check: true, miss: 0.06, run: 99 },
];
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.732; // omtrent normalfordelt, standardavvik 1

/**
 * Et parti mot Pim. Regler: du støter først. Kule i hull = 1 poeng og nytt støt. Svart 8 skal sist og gir 2.
 * Hvit i hull, bom eller svart for tidlig = turen går over. Først til 5 poeng (av 9) vinner.
 */
export class Game {
  active = false;
  over = false;
  turn: Side = 'you';
  score = { you: 0, pim: 0 };
  /** Hvor god Pim er i dette partiet: 1 (lett) til 4 (som på Kira). */
  level = 4;
  onChange = () => {};
  say = (_s: string, _secs?: number) => {};
  onPimPot = () => {};
  /** Du senket en kule og får fortsette. */
  onYouPot = () => {};
  /** Partiet er slutt. */
  onEnd = (_youWon: boolean) => {};

  private pots: number[] = [];
  private live = false;
  private think = 0;
  /** Kuler Pim har senket på denne turen. */
  private run = 0;

  constructor(private table: Table) {}

  /** rack = false: kulene står allerede oppstilt (gjesten begynte å sikte, og partiet starter av seg selv). */
  start(rack = true) {
    const t = this.table;
    if (rack) t.rack();
    t.pool.pockets = true;
    t.locked = false;
    this.active = true; this.over = false; this.turn = 'you'; this.live = false;
    this.score = { you: 0, pim: 0 };
    this.say(T.start[this.level - 1], 4.5);
    this.onChange();
  }
  /** Avslutt partiet og legg kulene opp igjen med stengte hull. */
  stop() {
    const t = this.table;
    this.active = this.over = false;
    this.live = false;
    t.pool.pockets = false;
    t.locked = false;
    t.rack();
    this.onChange();
  }

  shot() { this.pots = []; this.live = true; }
  pot(i: number) { this.pots.push(i); }

  /** Kulene har stoppet: tell poeng og finn ut hvem sin tur det er. */
  rest() {
    if (!this.active || !this.live) return;
    this.live = false;
    const t = this.table, balls = t.pool.balls, me = this.turn, other: Side = me === 'you' ? 'pim' : 'you';
    const scratch = this.pots.includes(0);
    let gained = this.pots.filter(i => i >= 1 && i <= 7).length;
    let early8 = false;
    if (this.pots.includes(8)) {
      if ([1, 2, 3, 4, 5, 6, 7].some(i => !balls[i].out)) { early8 = true; t.respot(8, 1.25, 0); }
      else gained += 2;
    }
    this.score[me] += gained;
    if (scratch) t.respot(0, -1.45, 0);

    if (this.score.you >= 5 || this.score.pim >= 5) {
      this.active = false; this.over = true;
      t.locked = true;
      this.say(this.score.pim >= 5 ? T.pimWins : T.youWin, 9);
      if (this.score.pim >= 5) this.onPimPot();
      this.onEnd(this.score.you >= 5);
      this.onChange();
      return;
    }
    const keep = gained > 0 && !scratch && !early8;
    if (!keep) this.turn = other;
    this.run = me === 'pim' && keep ? this.run + gained : 0;
    t.locked = this.turn === 'pim';
    if (this.turn === 'pim') this.think = 1.5;
    if (me === 'you') { this.say(scratch ? pick(T.youScratch) : early8 ? T.early8 : keep ? pick(T.youPot) : pick(T.youMiss), 4); if (keep) this.onYouPot(); }
    else {
      this.say(scratch ? T.pimScratch : early8 ? T.pimEarly8 : keep ? pick(T.pimPot) : pick(T.pimMiss), 3);
      if (keep) this.onPimPot();
    }
    this.onChange();
  }

  update(dt: number) {
    if (!this.active || this.turn !== 'pim' || this.live || !this.table.atRest) return;
    this.think -= dt;
    if (this.think > 0) return;
    const s = this.pickShot();
    let a = s.a, p = s.p;
    const lv = LEVELS[this.level - 1];
    a += gauss() * lv.wobble;
    if (this.run >= lv.run) { a += (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.07); p = 0.14; } // hun har senket nok på denne turen: et rolig støt som bommer
    if (s.sure && Math.random() < lv.miss) a += (Math.random() < 0.5 ? -1 : 1) * (0.025 + Math.random() * 0.03);
    this.table.aimShot(a, p, 0.55);
  }

  /** Kulene som er lov å senke nå: fargene først, svart til slutt. */
  private legal() {
    const b = this.table.pool.balls;
    const c = [1, 2, 3, 4, 5, 6, 7].filter(i => !b[i].out);
    return c.length ? c : [8];
  }

  /** Rette støt mot hull, lettest vinkel først. */
  private candidates() {
    const pool = this.table.pool, cue = pool.balls[0], out: { a: number; cut: number }[] = [];
    for (const i of this.legal()) {
      const b = pool.balls[i];
      for (const h of pool.holes) {
        let ux = h.x - b.x, uz = h.z - b.z;
        const ul = Math.hypot(ux, uz); ux /= ul; uz /= ul;
        const gx = b.x - ux * 2 * pool.r, gz = b.z - uz * 2 * pool.r; // der hvit må treffe
        const vx = gx - cue.x, vz = gz - cue.z, vl = Math.hypot(vx, vz);
        const cut = (vx * ux + vz * uz) / vl;
        if (cut > 0.2) out.push({ a: Math.atan2(vz, vx), cut });
      }
    }
    return out.sort((p, q) => q.cut - p.cut);
  }

  /** Prøv støtet på en kopi av bordet. */
  private sim(a: number, p: number) {
    const s = this.table.pool.clone(), v = shotSpeed(p);
    s.strike(0, Math.cos(a), Math.sin(a), v);
    for (let i = 0; i < 900 && (i < 2 || s.moving); i++) s.step(1 / 60);
    const scratch = s.potted.includes(0);
    const colours = s.potted.filter(i => i >= 1 && i <= 7).length;
    const left = [1, 2, 3, 4, 5, 6, 7].some(i => !s.balls[i].out);
    const eight = s.potted.includes(8);
    const bad = scratch || (eight && left);
    return { good: !bad && (colours > 0 || eight), bad };
  }

  /** Pim velger støt: det første som går i hull også når hun sikter ørlite feil. Ellers et trygt støt. */
  pickShot(): { a: number; p: number; sure: boolean } {
    const lv = LEVELS[this.level - 1];
    const cands = this.candidates().slice(0, lv.see);
    if (!lv.plan && cands.length) return { a: cands[Math.floor(Math.random() * cands.length)].a, p: 0.45, sure: false };
    let half: { a: number; p: number } | null = null, safe: { a: number; p: number } | null = null;
    for (const c of cands) {
      for (const p of [0.3, 0.5, 0.75]) {
        const mid = this.sim(c.a, p);
        if (!mid.bad && !safe && p === 0.3) safe = { a: c.a, p };
        if (!mid.good) continue;
        if (!lv.check || (this.sim(c.a - 0.006, p).good && this.sim(c.a + 0.006, p).good)) return { a: c.a, p, sure: true };
        half ??= { a: c.a, p };
      }
    }
    if (half) return { ...half, sure: true };
    if (safe) return { ...safe, sure: false };
    const cue = this.table.pool.balls[0], b = this.table.pool.balls[this.legal()[0]];
    return { a: Math.atan2(b.z - cue.z, b.x - cue.x), p: 0.35, sure: false };
  }
}
