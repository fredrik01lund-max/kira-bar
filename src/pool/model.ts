/**
 * Turneringslogikk uten Firebase: formater, kampoppsett, hvem som spiller nå, stilling og rangering (Elo).
 * Alt her er rene funksjoner, så det kan testes for seg.
 */
export type Format = 'knockout' | 'roundrobin' | 'king';
/** r = rangeringen laget (eller spilleren) gikk inn i trekningen med. */
export type Entrant = { id: string; name: string; members: string[]; r?: number };
/** En side i en kamp: enten en deltaker, eller vinneren av en tidligere kamp. */
export type Slot = { e?: string; from?: string; bye?: boolean };
/** table = bordet kampen spilles på (1 eller 2). Settes når kampen blir kalt opp, og står til den er avgjort. */
export type Match = { id: string; round: number; a: Slot; b: Slot; winner?: string; at?: number; table?: number };
export type Tournament = {
  name: string; format: Format; teams: boolean;
  /** off = avlyst av verten, eller en dag som gikk uten at den ble spilt. */
  status: 'signup' | 'live' | 'done' | 'off';
  createdAt: number; entrants: Entrant[]; matches: Match[];
  queue?: string[]; champion?: string; applied?: string[];
  /** Daglig turnering: dagen (ÅÅÅÅ-MM-DD, klokka på Samui) og starttid. Når den trekkes, åpnes påmeldingen til neste dag. */
  daily?: boolean; day?: string; time?: string;
  /** Høyeste antall lag (eller spillere når det ikke er lag). */
  max?: number;
  /** Så mange spillere må være påmeldt før kvelden blir noe av. */
  min?: number;
  /** Antall bord i bruk (Kira har to). */
  tables?: number;
  /** Pris for å spille uten å kjøpe mat eller drikke (baht). 0 = gratis. */
  fee?: number;
  /** Rangeringen hver spiller gikk inn med (fra nivået de oppga, eller fra tidligere kamper). */
  seeds?: Record<string, number>;
};

/** Nivået spilleren oppgir selv ved påmelding. Starttallene ligger tett, så tavla ikke styres av hva folk sier om seg selv. */
export const LEVELS: { n: number; name: string; note: string; seed: number }[] = [
  { n: 1, name: 'New to pool', note: 'I have barely played', seed: 1100 },
  { n: 2, name: 'Now and then', note: 'A few times a year', seed: 1175 },
  { n: 3, name: 'Good', note: 'I usually win in a bar', seed: 1250 },
  { n: 4, name: 'Very good', note: 'League or club player', seed: 1325 },
];
export const seedOf = (level?: number) => LEVELS.find(l => l.n === level)?.seed ?? LEVELS[1].seed;
/** Hvor mange kamper som må til før en spiller vises på Kira Ladder. */
export const LADDER_MIN = 3;
export const DEFAULT_MAX = 8;
export const DEFAULT_MIN = 4;
export const DEFAULT_TABLES = 2;
/** Så mange dager fram i tid gjestene kan melde seg på. */
export const AHEAD = 14;
export const DEFAULT_FEE = 100;
/** Hvor lenge én resultatmelding står alene før den godtas (den andre siden har ikke sagt imot). */
export const SOLO_MS = 3 * 60e3;

/** Starttiden som tidspunkt (dag og klokkeslett er Samui-tid, UTC+7). */
export function startMs(t: Pick<Tournament, 'day' | 'time'>): number {
  const [h, m] = (t.time ?? '20:00').split(':').map(Number);
  return Date.parse((t.day ?? '1970-01-01') + 'T00:00:00Z') + ((h || 0) * 60 + (m || 0)) * 60e3 - 7 * 3600e3;
}

/** En resultatmelding fra en spiller. */
export type Claim = { match: string; winner: string; by: string; at?: number };
/**
 * Hva meldingene for en kamp sier:
 *  agree   begge sider sier samme vinner
 *  solo    bare én side har meldt, og det er lenge nok siden til at den godtas
 *  dispute begge sider sier at de vant (eller tapte) – Pim avgjør
 *  wait    ingenting å gjøre ennå
 */
export function verdict(t: Pick<Tournament, 'matches' | 'entrants'>, m: Match, claims: Claim[], now = Date.now(), soloMs = SOLO_MS):
  { kind: 'agree' | 'solo'; winner: string } | { kind: 'dispute' | 'wait' } {
  const [a, b] = sides(t, m);
  const memA = t.entrants.find(e => e.id === a)?.members ?? [], memB = t.entrants.find(e => e.id === b)?.members ?? [];
  const rs = claims.filter(r => r.match === m.id && (r.winner === a || r.winner === b));
  const fromA = rs.filter(r => memA.includes(r.by)), fromB = rs.filter(r => memB.includes(r.by));
  const pick = (xs: Claim[]) => xs.sort((x, y) => (y.at ?? 0) - (x.at ?? 0))[0];
  const ra = pick(fromA), rb = pick(fromB);
  if (ra && rb) return ra.winner === rb.winner ? { kind: 'agree', winner: ra.winner } : { kind: 'dispute' };
  const one = ra ?? rb;
  if (one && now - (one.at ?? now) >= soloMs) return { kind: 'solo', winner: one.winner };
  return { kind: 'wait' };
}

/** Dagen på Samui (UTC+7) som ÅÅÅÅ-MM-DD, med et antall dager lagt til. */
export function samuiDay(now = Date.now(), add = 0): string { return new Date(now + 7 * 3600e3 + add * 864e5).toISOString().slice(0, 10); }
/** «Today 20:00», «Tomorrow 20:00» eller datoen. En dag som er passert, vises som i dag (kvelden ble ikke spilt). */
export function whenText(t: Pick<Tournament, 'day' | 'time'>, now = Date.now()): string {
  if (!t.day) return '';
  const time = t.time ? ' ' + t.time : '';
  if (t.day === samuiDay(now)) return 'Today' + time;
  if (t.day === samuiDay(now, 1)) return 'Tomorrow' + time;
  return new Date(t.day + 'T00:00:00Z').toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }) + time;
}

/** Er dagen passert? En påmelding fra i går skal aldri telle i kveld. */
export const isPast = (t: Pick<Tournament, 'day'>, now = Date.now()) => !!t.day && t.day < samuiDay(now);

/** Ukeplanen Pim setter: hvilke ukedager (0 = søndag) og hvordan kveldene skal være. */
export type Schedule = { on: boolean; days: number[]; time: string; name: string; format: Format; teams: boolean; max: number; min: number; tables: number; fee: number };
export const DEFAULT_SCHEDULE: Schedule = { on: true, days: [0, 1, 2, 3, 4, 5, 6], time: '20:00', name: 'Kira daily pool', format: 'knockout', teams: true, max: DEFAULT_MAX, min: DEFAULT_MIN, tables: DEFAULT_TABLES, fee: DEFAULT_FEE };
/** Ukedagen til en dato (ÅÅÅÅ-MM-DD). */
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();
/** Datoene ukeplanen gir de neste dagene, fra i dag. */
export function planDays(sc: Pick<Schedule, 'on' | 'days'>, now = Date.now(), ahead = AHEAD): string[] {
  if (!sc.on) return [];
  return Array.from({ length: ahead }, (_, i) => samuiDay(now, i)).filter(d => sc.days.includes(weekday(d)));
}
/** Blir det noe av? Teller alle som er påmeldt (ikke bare de som har sjekket inn). */
export function needMore(t: Pick<Tournament, 'min'>, signedUp: number): number { return Math.max(0, (t.min ?? DEFAULT_MIN) - signedUp); }

/** En påmeldt spiller slik trekningen ser den. mate = spilleren de vil på lag med. */
export type Signup = { id: string; name: string; r: number; mate?: string };

/** mate = '!' + id betyr «ikke med denne»: sagt nei takk, eller gått ut av laget. */
export const NOT = '!';

/** Hvem som er på lag fordi de har bedt om det: B har valgt A, og A har ikke valgt noen annen. Første som valgte, får plassen. */
export function friendPairs(ps: { id: string; mate?: string }[]): [string, string][] {
  const byId = new Map(ps.map(p => [p.id, p])), used = new Set<string>(), out: [string, string][] = [];
  for (const b of ps) {
    const a = b.mate ? byId.get(b.mate) : undefined;
    if (!a || a.id === b.id || used.has(a.id) || used.has(b.id)) continue;
    if (a.mate === NOT + b.id) continue; // sa nei til b
    if (a.mate && !a.mate.startsWith(NOT) && a.mate !== b.id) continue; // har valgt en annen
    used.add(a.id); used.add(b.id); out.push([a.id, b.id]);
  }
  return out;
}

/**
 * Lagstatus for én spiller, slik siden viser den.
 * mate: hvem du spiller med nå (også en forespørsel som ikke er besvart: den gjelder til den andre sier nei).
 * sure: begge har sagt ja. mine: det var du som spurte. askedBy: andre som har spurt deg.
 * lost: den du spurte, er ikke med deg likevel ('no' = sa nei, 'other' = valgte en annen, 'gone' = har meldt seg av).
 */
export type TeamState = { mate: string; sure: boolean; mine: boolean; askedBy: string[]; lost: '' | 'no' | 'other' | 'gone'; lostId: string };
export function teamState(ps: { id: string; mate?: string }[], id: string, pairs = friendPairs(ps)): TeamState {
  const byId = new Map(ps.map(p => [p.id, p])), me = byId.get(id);
  const pair = pairs.find(p => p.includes(id)), mate = pair ? (pair[0] === id ? pair[1] : pair[0]) : '';
  const my = me?.mate ?? '', other = mate ? byId.get(mate)?.mate ?? '' : '';
  const askedBy = ps.filter(p => p.id !== id && p.id !== mate && p.mate === id && my !== NOT + p.id).map(p => p.id);
  let lost: TeamState['lost'] = '', lostId = '';
  if (!mate && my && !my.startsWith(NOT)) {
    lostId = my; const t = byId.get(my);
    lost = !t ? 'gone' : t.mate === NOT + id ? 'no' : 'other';
  }
  return { mate, sure: !!mate && my === mate && other === id, mine: !!mate && my === mate && other !== id, askedBy, lost, lostId };
}

/** Hvor lenge TV-en venter etter starttid på dem som er påmeldt men ikke har koden ennå. */
export const GRACE_MS = 10 * 60e3;
/** «Siste sjanse» vises så lenge før start. Feltet for spillerkoden åpner seg selv så lenge før. */
export const LAST_CALL_MS = 15 * 60e3, CODE_OPEN_MS = 90 * 60e3;
/** Færrest som kan spille: to alene, eller tre på lag (to mot én). */
export const hardMin = (t: { teams: boolean }) => (t.teams ? 3 : 2);
/**
 * Skal TV-en trekke nå?
 * Før starttid: nei. Har alle påmeldte koden (eller plassene er fulle) og det er nok: start med en gang.
 * Ellers ventes det i GRACE_MS på dem som er på vei. Etterpå startes det med dem som har koden, om de er nok til å spille.
 * 'short': ventetiden er ute og for få har koden. Pim kan fortsatt starte selv når flere kommer.
 */
export function startPlan(now: number, at: number, o: { signed: number; here: number; need: number; min: number; cap: number }, grace = GRACE_MS): 'early' | 'wait' | 'start' | 'short' {
  if (now < at) return 'early';
  if (o.here >= o.need && (o.here >= o.signed || o.here >= o.cap)) return 'start';
  if (now < at + grace) return 'wait';
  return o.here >= o.min ? 'start' : 'short';
}

/**
 * Lag på to. Venner som har valgt hverandre, holdes sammen. Resten settes sammen sterk med svak, så lagene blir jevne.
 * Går det ikke opp, spiller den sterkeste av dem som er alene, uten makker.
 */
export function balancedTeams(ps: Signup[]): Entrant[] {
  const byId = new Map(ps.map(p => [p.id, p]));
  const team = (m: Signup[]): Entrant => ({ id: m.map(x => x.id).join('+'), name: m.map(x => x.name).join(' & '), members: m.map(x => x.id), r: Math.round(m.reduce((s, x) => s + x.r, 0) / m.length) });
  const pairs = friendPairs(ps), taken = new Set(pairs.flat());
  const out = pairs.map(([a, b]) => team([byId.get(a)!, byId.get(b)!]));
  const solo = ps.filter(p => !taken.has(p.id)).sort((x, y) => y.r - x.r);
  if (solo.length % 2) out.push(team([solo.shift()!]));
  for (let i = 0, j = solo.length - 1; i < j; i++, j--) out.push(team([solo[i], solo[j]]));
  return out;
}

/** Rekkefølge for trekningen: sterkest først. Like sterke står i tilfeldig rekkefølge. */
export function byStrength(es: Entrant[], rnd = Math.random): Entrant[] {
  return shuffle(es, rnd).sort((a, b) => (b.r ?? 0) - (a.r ?? 0));
}

export const FORMATS: { id: Format; name: string; note: string }[] = [
  { id: 'knockout', name: 'Knockout', note: 'Lose once and you are out' },
  { id: 'roundrobin', name: 'Round robin', note: 'Everyone plays everyone' },
  { id: 'king', name: 'King of the table', note: 'Winner stays on' },
];

export function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/**
 * Utslag. ids står sterkest først. Første runde settes opp så de som møtes er så jevne som mulig (nabo mot nabo),
 * ikke best mot dårligst. Går det ikke opp i 2, 4, 8 eller 16, får de sterkeste frirunde, og hver frirunde møter vinneren av en kamp.
 */
function knockout(ids: string[]): Match[] {
  let size = 2; while (size < ids.length) size *= 2;
  const rounds = Math.log2(size), matches: Match[] = [];
  const byes = size - ids.length;
  const free: [Slot, Slot][] = ids.slice(0, byes).map(e => [{ e }, { bye: true }]);
  const real: [Slot, Slot][] = [];
  for (let i = byes; i < ids.length; i += 2) real.push([{ e: ids[i] }, { e: ids[i + 1] }]);
  const first: [Slot, Slot][] = [];
  while (real.length || free.length) { if (real.length) first.push(real.shift()!); if (free.length) first.push(free.shift()!); }
  first.forEach(([a, b], m) => matches.push({ id: `r0m${m}`, round: 0, a, b }));
  for (let r = 1; r < rounds; r++) {
    const n = size / 2 ** (r + 1);
    for (let m = 0; m < n; m++) matches.push({ id: `r${r}m${m}`, round: r, a: { from: `r${r - 1}m${m * 2}` }, b: { from: `r${r - 1}m${m * 2 + 1}` } });
  }
  return matches;
}

/** Alle mot alle (sirkelmetoden), runde for runde. */
function roundRobin(ids: string[]): Match[] {
  const p = ids.slice(); if (p.length % 2) p.push('');
  const n = p.length, matches: Match[] = [];
  for (let r = 0; r < n - 1; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = p[i], b = p[n - 1 - i];
      if (a && b) matches.push({ id: `r${r}m${i}`, round: r, a: { e: a }, b: { e: b } });
    }
    p.splice(1, 0, p.pop()!);
  }
  return matches;
}

export function draw(format: Format, entrants: Entrant[]): Pick<Tournament, 'matches' | 'queue'> {
  const ids = entrants.map(e => e.id);
  if (format === 'knockout') return { matches: knockout(ids) };
  if (format === 'roundrobin') return { matches: roundRobin(ids) };
  // King of the table: de to første spiller, resten står i kø
  return { matches: ids.length >= 2 ? [{ id: 'k0', round: 0, a: { e: ids[0] }, b: { e: ids[1] } }] : [], queue: ids.slice(2) };
}

/** Hvem står på hver side akkurat nå (tom streng = venter på en tidligere kamp). */
export function sides(t: Pick<Tournament, 'matches'>, m: Match): [string, string] {
  const byId = new Map(t.matches.map(x => [x.id, x]));
  const res = (s: Slot): string => {
    if (s.e) return s.e;
    if (s.bye) return 'bye';
    const prev = s.from ? byId.get(s.from) : undefined;
    return prev ? winnerOf(t, prev) : '';
  };
  return [res(m.a), res(m.b)];
}

/** Vinneren av en kamp, også når den ene siden er en frirunde. */
export function winnerOf(t: Pick<Tournament, 'matches'>, m: Match): string {
  if (m.winner) return m.winner;
  const [a, b] = sides(t, m);
  if (a === 'bye' && b && b !== 'bye') return b;
  if (b === 'bye' && a && a !== 'bye') return a;
  if (a === 'bye' && b === 'bye') return 'bye';
  return '';
}

/** Kamper som kan spilles (begge sider kjent, ingen frirunde, ikke avgjort), i spillerekkefølge. */
export function playable(t: Pick<Tournament, 'matches'>): Match[] {
  return t.matches.filter(m => {
    if (m.winner) return false;
    const [a, b] = sides(t, m);
    return !!a && !!b && a !== 'bye' && b !== 'bye';
  });
}

/** Kampene som spilles ved bordene nå, sortert på bordnummer. */
export function atTables(t: Pick<Tournament, 'matches'>): Match[] {
  return playable(t).filter(m => m.table).sort((a, b) => a.table! - b.table!);
}
/** Kampene som venter på et ledig bord, i rekkefølge. */
export function waiting(t: Pick<Tournament, 'matches'>): Match[] { return playable(t).filter(m => !m.table); }

/**
 * Setter kamper på ledige bord. Et lag kan bare stå ved ett bord om gangen (viktig i alle mot alle).
 * En kamp som er i gang, beholder bordet sitt til den er avgjort.
 */
export function assignTables(t: Pick<Tournament, 'matches' | 'tables'>): Match[] {
  const n = Math.max(1, t.tables ?? 1);
  const matches = t.matches.map(m => ({ ...m }));
  const byId = new Map(matches.map(m => [m.id, m]));
  const q = playable({ matches });
  const used = new Set<number>(), busy = new Set<string>();
  for (const m of q) if (m.table) { used.add(m.table); sides({ matches }, m).forEach(x => busy.add(x)); }
  for (const m of q) {
    if (m.table) continue;
    const [a, b] = sides({ matches }, m);
    if (busy.has(a) || busy.has(b)) continue;
    let k = 1; while (used.has(k)) k++;
    if (k > n) break;
    byId.get(m.id)!.table = k; used.add(k); busy.add(a); busy.add(b);
  }
  return matches;
}

/** Registrerer en vinner og gir tilbake ny tilstand (King of the table legger til neste kamp). */
export function setWinner(t: Tournament, matchId: string, winner: string, now = Date.now()): Tournament {
  const matches = t.matches.map(m => (m.id === matchId ? { ...m, winner, at: now } : m));
  let queue = t.queue;
  if (t.format === 'king') {
    const m = matches.find(x => x.id === matchId)!;
    const [a, b] = sides({ matches }, m);
    const loser = winner === a ? b : a;
    const q = (t.queue ?? []).slice();
    if (q.length) {
      const next = q.shift()!;
      q.push(loser);
      matches.push({ id: `k${matches.length}`, round: matches.length, a: { e: winner }, b: { e: next } });
    }
    queue = q;
  }
  return { ...t, matches, queue };
}

export type Standing = { id: string; name: string; w: number; l: number };
export function standings(t: Tournament): Standing[] {
  const s = new Map<string, Standing>(t.entrants.map(e => [e.id, { id: e.id, name: e.name, w: 0, l: 0 }]));
  for (const m of t.matches) {
    if (!m.winner) continue;
    const [a, b] = sides(t, m);
    const loser = m.winner === a ? b : a;
    const W = s.get(m.winner), L = s.get(loser);
    if (W) W.w++; if (L) L.l++;
  }
  return [...s.values()].sort((x, y) => y.w - x.w || x.l - y.l || x.name.localeCompare(y.name));
}

/** De som deler førsteplassen (like mange seire og tap). Tom hvis ingen har vunnet noe ennå. */
export function leaders(t: Tournament): Standing[] {
  const st = standings(t), top = st[0];
  if (!top || top.w === 0) return [];
  return st.filter(s => s.w === top.w && s.l === top.l);
}

/** Er turneringen ferdig spilt, og hvem vant? Ved delt førsteplass avgjør verten (tom streng). King of the table avsluttes av verten. */
export function finished(t: Tournament): string {
  if (t.format === 'knockout') {
    const last = t.matches[t.matches.length - 1];
    return last ? winnerOf(t, last) : '';
  }
  if (t.format === 'roundrobin') {
    if (!t.matches.length || !t.matches.every(m => m.winner)) return '';
    const top = leaders(t);
    return top.length === 1 ? top[0].id : '';
  }
  return '';
}

export const roundName = (t: Tournament, r: number): string => {
  if (t.format === 'roundrobin') return `Round ${r + 1}`;
  const total = Math.max(...t.matches.map(m => m.round)) + 1, left = total - r;
  return left === 1 ? 'Final' : left === 2 ? 'Semi-finals' : left === 3 ? 'Quarter-finals' : `Round ${r + 1}`;
};

/** Elo. Lag bruker snittet av medlemmene. */
export const START_RATING = 1175;
/** Hvor mye én kamp flytter rangeringen. De fem første kampene teller dobbelt, så feil selvvurdering rettes fort. */
export const kFor = (played = 0) => (played < 5 ? 48 : 24);
/** Sjansen for at den første siden vinner, ut fra rangeringene. */
export const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));
/** Endringen for én spiller etter en kamp mellom to sider (snittet av hver side). */
export function eloDelta(mine: number, theirs: number, won: boolean, played = 0): number {
  return Math.round(kFor(played) * ((won ? 1 : 0) - expected(mine, theirs)));
}

export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
