/**
 * Turneringslogikk uten Firebase: formater, kampoppsett, hvem som spiller nå, stilling og rangering (Elo).
 * Alt her er rene funksjoner, så det kan testes for seg.
 */
export type Format = 'knockout' | 'roundrobin' | 'king';
export type Entrant = { id: string; name: string; members: string[] };
/** En side i en kamp: enten en deltaker, eller vinneren av en tidligere kamp. */
export type Slot = { e?: string; from?: string; bye?: boolean };
export type Match = { id: string; round: number; a: Slot; b: Slot; winner?: string; at?: number };
export type Tournament = {
  name: string; format: Format; teams: boolean;
  status: 'signup' | 'live' | 'done';
  createdAt: number; entrants: Entrant[]; matches: Match[];
  queue?: string[]; champion?: string; applied?: string[];
};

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

/** Lag på to fra påmeldte spillere. Går det ikke opp, blir den siste et lag alene. */
export function makeTeams(players: Entrant[]): Entrant[] {
  const out: Entrant[] = [];
  for (let i = 0; i < players.length; i += 2) {
    const p = players.slice(i, i + 2);
    out.push({ id: p.map(x => x.id).join('+'), name: p.map(x => x.name).join(' & '), members: p.flatMap(x => x.members) });
  }
  return out;
}

/** Utslag: neste toerpotens, frirunder (bye) fordeles så ingen møter en bye to ganger. */
function knockout(ids: string[]): Match[] {
  let size = 2; while (size < ids.length) size *= 2;
  const rounds = Math.log2(size), matches: Match[] = [];
  // Standard seeding-rekkefølge så byene spres utover
  let order = [0, 1];
  while (order.length < size) order = order.flatMap(i => [i, order.length * 2 - 1 - i]);
  const slot = (i: number): Slot => (i < ids.length ? { e: ids[i] } : { bye: true });
  for (let m = 0; m < size / 2; m++) matches.push({ id: `r0m${m}`, round: 0, a: slot(order[m * 2]), b: slot(order[m * 2 + 1]) });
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

/** Elo: ny rangering for vinner og taper. Lag bruker snittet av medlemmene. */
export const START_RATING = 1200;
export function elo(winner: number, loser: number, k = 32): [number, number] {
  const exp = 1 / (1 + 10 ** ((loser - winner) / 400));
  const d = Math.round(k * (1 - exp));
  return [winner + d, loser - d];
}

export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
