/**
 * Kira Pool Nights mot Firebase-prosjektet kira-pool-samui.
 * Spillere logges inn anonymt (telefonen husker dem). Verten (Pim) logger inn med en lenke på e-post
 * og står i /admins/{uid}. Rangering og statistikk skrives bare fra vertens telefon (reglene krever det).
 */
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInAnonymously, sendSignInLinkToEmail, isSignInWithEmailLink,
  signInWithEmailLink, signOut, type User,
} from 'firebase/auth';
import {
  getFirestore, doc, collection, getDoc, getDocs, setDoc, addDoc, deleteDoc, updateDoc, onSnapshot,
  query, orderBy, limit, runTransaction, increment, serverTimestamp, writeBatch,
} from 'firebase/firestore';
import {
  type Entrant, type Format, type Tournament, type Signup, draw, balancedTeams, byStrength, shuffle, setWinner, sides, finished,
  eloDelta, seedOf, samuiDay, START_RATING, DEFAULT_MAX, monthKey,
} from './model';

const app = initializeApp({
  apiKey: 'AIzaSyByhQyJSfAZFJks4YSe48qtkdDKwkb43cA',
  authDomain: 'kira-pool-samui.firebaseapp.com',
  projectId: 'kira-pool-samui',
  storageBucket: 'kira-pool-samui.firebasestorage.app',
  messagingSenderId: '59032352694',
  appId: '1:59032352694:web:4d634ab1eae56a5626f317',
});
const auth = getAuth(app);
const db = getFirestore(app);

export type T = Tournament & { id: string };
/** En påmelding. in = sjekket inn i baren (plassen er sikret), inAt = når. mate = spilleren de vil på lag med. */
export type Entry = { id: string; name: string; at: number; level?: number; mate?: string; in?: boolean; inAt?: number };
export type NightOptions = { daily?: boolean; day?: string; time?: string; max?: number };
export type Report = { id: string; match: string; winner: string; by: string };
export type Player = { id: string; name: string; rating?: number; wins?: number; losses?: number; titles?: number; played?: number };
export type MonthRow = { id: string; name: string; wins: number; losses: number };

let user: User | null = null;
let ready: Promise<User>;
/** Gir en innlogget bruker; lager en anonym første gang. */
export function me(): Promise<User> {
  ready ??= new Promise(res => {
    const off = onAuthStateChanged(auth, async u => {
      if (u) { user = u; off(); res(u); return; }
      await signInAnonymously(auth);
    });
  });
  return ready;
}
export const uid = () => user?.uid ?? '';
export const hostEmail = () => (user && !user.isAnonymous ? user.email ?? '' : '');

const hostCache = new Map<string, Promise<boolean>>();
export async function isHost(): Promise<boolean> {
  const u = await me();
  if (u.isAnonymous) return false;
  if (!hostCache.has(u.uid)) hostCache.set(u.uid, getDoc(doc(db, 'admins', u.uid)).then(s => s.exists(), () => false));
  return hostCache.get(u.uid)!;
}

const EMAIL_KEY = 'kira-pool-host-email';
export async function sendHostLink(email: string) {
  await sendSignInLinkToEmail(auth, email, { url: location.origin + '/pool/', handleCodeInApp: true });
  try { localStorage.setItem(EMAIL_KEY, email); } catch { /* ok */ }
}
/** Fullfører innlogging når verten åpner lenken fra e-posten. Gir tilbake true hvis lenken ble brukt. */
export const isHostLink = () => isSignInWithEmailLink(auth, location.href);
export async function finishHostLink(askEmail: () => string | null): Promise<boolean> {
  if (!isSignInWithEmailLink(auth, location.href)) return false;
  let email = ''; try { email = localStorage.getItem(EMAIL_KEY) ?? ''; } catch { /* ok */ }
  if (!email) email = askEmail() ?? '';
  if (!email) return false;
  const cred = await signInWithEmailLink(auth, email, location.href);
  user = cred.user; ready = Promise.resolve(cred.user);
  history.replaceState(null, '', location.pathname + '#/host');
  ready = Promise.resolve(cred.user);
  return true;
}
export async function hostSignOut() { await signOut(auth); ready = undefined as any; user = null; await me(); }

const toEntry = (d: { id: string; data: (o?: any) => any }): Entry => {
  const x = d.data({ serverTimestamps: 'estimate' });
  return { id: d.id, name: x.name, at: x.at ?? 0, level: x.level, mate: x.mate || undefined, in: !!x.in, inAt: x.inAt?.toMillis?.() ?? (x.in ? Date.now() : undefined) };
};

// ---------- lesing (live) ----------
const tRef = (id: string) => doc(db, 'tournaments', id);
export const watchTournament = (id: string, cb: (t: T | null) => void) =>
  onSnapshot(tRef(id), s => cb(s.exists() ? ({ id: s.id, ...(s.data() as Tournament) }) : null));
export const watchEntries = (id: string, cb: (e: Entry[]) => void) =>
  onSnapshot(query(collection(db, 'tournaments', id, 'entries'), orderBy('at')), s => cb(s.docs.map(toEntry)));
export const watchReports = (id: string, cb: (r: Report[]) => void) =>
  onSnapshot(collection(db, 'tournaments', id, 'reports'), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Report, 'id'>) }))));
export const watchRecent = (cb: (t: T[]) => void) =>
  onSnapshot(query(collection(db, 'tournaments'), orderBy('createdAt', 'desc'), limit(30)), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Tournament) }))));
/** De siste turneringene, hentet én gang (skiltet på gata bruker den til å finne påmeldingen som er åpen). */
export const recent = async (): Promise<T[]> =>
  (await getDocs(query(collection(db, 'tournaments'), orderBy('createdAt', 'desc'), limit(30)))).docs.map(d => ({ id: d.id, ...(d.data() as Tournament) }));
export const watchLadder = (cb: (p: Player[]) => void) =>
  onSnapshot(query(collection(db, 'players'), orderBy('rating', 'desc'), limit(50)), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Player, 'id'>) }))));
export const watchMonth = (cb: (p: MonthRow[]) => void) =>
  onSnapshot(query(collection(db, 'months', monthKey(), 'players'), orderBy('wins', 'desc'), limit(50)), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<MonthRow, 'id'>) }))));
export async function myPlayer(): Promise<Player | null> {
  const u = await me();
  const s = await getDoc(doc(db, 'players', u.uid));
  return s.exists() ? { id: s.id, ...(s.data() as Omit<Player, 'id'>) } : null;
}

// ---------- spiller ----------
export async function join(tid: string, name: string, level: number, mate = '') {
  const u = await me(); name = name.trim().slice(0, 20);
  const p = doc(db, 'players', u.uid);
  const has = (await getDoc(p)).exists();
  if (has) await updateDoc(p, { name }); else await setDoc(p, { name, createdAt: Date.now() });
  await setDoc(doc(db, 'tournaments', tid, 'entries', u.uid), { name, at: Date.now(), level, mate: mate === u.uid ? '' : mate });
}
/** Velg (eller slipp) makker. Tom streng = sett meg sammen med noen. */
export async function setMate(tid: string, mate: string) { const u = await me(); await updateDoc(doc(db, 'tournaments', tid, 'entries', u.uid), { mate }); }
/**
 * Sjekk inn i baren med dagens kode fra Pim. Koden ligger et sted gjestene ikke kan lese;
 * reglene sammenligner, og først når den stemmer, får spilleren merke påmeldingen sin som møtt opp.
 */
export async function checkIn(tid: string, code: string) {
  const u = await me();
  try { await setDoc(doc(db, 'tournaments', tid, 'checkins', u.uid), { code: code.trim(), at: Date.now() }); }
  catch { throw new Error('That code is not right. Ask Pim for tonight\'s code.'); }
  await updateDoc(doc(db, 'tournaments', tid, 'entries', u.uid), { in: true, inAt: serverTimestamp() });
}
export async function leave(tid: string) { const u = await me(); await deleteDoc(doc(db, 'tournaments', tid, 'entries', u.uid)); }
export async function report(tid: string, match: string, winner: string) {
  const u = await me();
  await setDoc(doc(db, 'tournaments', tid, 'reports', `${match}_${u.uid}`), { match, winner, by: u.uid, at: Date.now() });
}
/** Sletter profilen min: navnet forsvinner fra tavla og denne måneden. */
export async function deleteMe() {
  const u = await me();
  await deleteDoc(doc(db, 'months', monthKey(), 'players', u.uid)).catch(() => null);
  await deleteDoc(doc(db, 'players', u.uid));
}

// ---------- vert ----------
const newCode = () => String(Math.floor(1000 + Math.random() * 9000));
/** Lager en turnering med åpen påmelding og en innsjekkingskode. En daglig turnering får fast adresse per dag, så det aldri blir to for samme kveld. */
export async function createTournament(name: string, format: Format, teams: boolean, o: NightOptions = {}): Promise<string> {
  const t: Tournament = {
    name: name.trim().slice(0, 40) || 'Pool night', format, teams, status: 'signup', createdAt: Date.now(), entrants: [], matches: [],
    max: o.max ?? DEFAULT_MAX, ...(o.daily ? { daily: true, day: o.day ?? samuiDay(), time: o.time ?? '20:00' } : {}),
  };
  let ref = doc(collection(db, 'tournaments'));
  if (t.daily) { const fixed = doc(db, 'tournaments', 'd' + t.day!.replace(/-/g, '')); if (!(await getDoc(fixed)).exists()) ref = fixed; }
  const b = writeBatch(db);
  b.set(ref, t); b.set(doc(db, 'tournaments', ref.id, 'secret', 'code'), { code: newCode() });
  await b.commit();
  return ref.id;
}
/** Dagens innsjekkingskode. Bare verten får lese den. */
export const watchCode = (tid: string, cb: (code: string) => void) =>
  onSnapshot(doc(db, 'tournaments', tid, 'secret', 'code'), s => cb((s.data()?.code as string) ?? ''), () => cb(''));
export const newCheckInCode = (tid: string) => setDoc(doc(db, 'tournaments', tid, 'secret', 'code'), { code: newCode() });
/** Verten merker en spiller som møtt opp (eller angrer). */
export async function setArrived(tid: string, id: string, on: boolean) {
  if (!on) await deleteDoc(doc(db, 'tournaments', tid, 'checkins', id)).catch(() => null); // ellers kunne spilleren sjekke seg inn igjen uten kode
  await updateDoc(doc(db, 'tournaments', tid, 'entries', id), on ? { in: true, inAt: serverTimestamp() } : { in: false, inAt: null });
}
export async function arriveAll(tid: string, ids: string[]) {
  const b = writeBatch(db);
  ids.forEach(id => b.update(doc(db, 'tournaments', tid, 'entries', id), { in: true, inAt: serverTimestamp() }));
  await b.commit();
}
export const setLevel = (tid: string, id: string, level: number) => updateDoc(doc(db, 'tournaments', tid, 'entries', id), { level });
/** Noen uten telefon: Pim skriver dem inn, og de regnes som møtt opp. */
export async function addGuest(tid: string, name: string, level = 2) {
  name = name.trim().slice(0, 20); if (!name) return;
  const id = 'g_' + Math.random().toString(36).slice(2, 10);
  await setDoc(doc(db, 'players', id), { name, createdAt: Date.now() });
  await setDoc(doc(db, 'tournaments', tid, 'entries', id), { name, at: Date.now(), level, in: true, inAt: serverTimestamp() });
}
export const removeEntry = (tid: string, id: string) => deleteDoc(doc(db, 'tournaments', tid, 'entries', id));
export const deleteTournament = (tid: string) => deleteDoc(tRef(tid));

/** Hvem som får spille: de som har sjekket inn, i den rekkefølgen de sjekket inn, opp til taket. */
export function seated(t: Pick<Tournament, 'max' | 'teams'>, entries: Entry[]): Entry[] {
  const cap = (t.max ?? DEFAULT_MAX) * (t.teams ? 2 : 1);
  return entries.filter(e => e.in).sort((a, b) => (a.inAt ?? 0) - (b.inAt ?? 0) || a.at - b.at).slice(0, cap);
}

/**
 * Trekk og start. Bare de som har sjekket inn, er med. Rangeringen hentes fra tidligere kamper, ellers fra nivået de oppga.
 * Lag settes sammen jevnt (venner holdes sammen), og første runde i utslag går mellom dem som er nærmest hverandre.
 * En daglig turnering åpner påmeldingen til neste dag i samme operasjon.
 */
export async function start(tid: string) {
  const snap = await getDoc(tRef(tid)); const t = snap.data() as Tournament;
  if (!t || t.status !== 'signup') return;
  const all = (await getDocs(collection(db, 'tournaments', tid, 'entries'))).docs.map(toEntry);
  const chosen = seated(t, all);
  const docs = await Promise.all(chosen.map(e => getDoc(doc(db, 'players', e.id))));
  const seeds: Record<string, number> = {};
  chosen.forEach((e, i) => { const r = docs[i].data()?.rating; seeds[e.id] = typeof r === 'number' ? r : seedOf(e.level); });
  const su: Signup[] = chosen.map(e => ({ id: e.id, name: e.name, r: seeds[e.id], mate: e.mate }));
  let entrants: Entrant[] = t.teams ? balancedTeams(su) : su.map(s => ({ id: s.id, name: s.name, members: [s.id], r: s.r }));
  entrants = t.format === 'knockout' ? byStrength(entrants) : shuffle(entrants);
  if (entrants.length < 2) throw new Error(t.teams ? 'Need at least three checked in to make two teams' : 'Need at least two checked in to play');
  const b = writeBatch(db);
  b.update(tRef(tid), { status: 'live', entrants, seeds, ...draw(t.format, entrants), startedAt: Date.now() });
  if (t.daily) {
    const today = samuiDay(), from = t.day && t.day > today ? t.day : today;
    const next = samuiDay(Date.parse(from + 'T00:00:00Z') - 7 * 3600e3, 1);
    const ref = doc(db, 'tournaments', 'd' + next.replace(/-/g, ''));
    if (!(await getDoc(ref)).exists()) {
      const n: Tournament = { name: t.name, format: t.format, teams: t.teams, status: 'signup', createdAt: Date.now() + 1, entrants: [], matches: [], max: t.max ?? DEFAULT_MAX, daily: true, day: next, time: t.time ?? '20:00' };
      b.set(ref, n); b.set(doc(db, 'tournaments', ref.id, 'secret', 'code'), { code: newCode() });
    }
  }
  await b.commit();
}

/** Avgjør en kamp: oppdaterer kampoppsettet, rangering og månedstabell i én transaksjon. */
export async function decide(tid: string, matchId: string, winner: string) {
  await runTransaction(db, async tx => {
    const snap = await tx.get(tRef(tid));
    const t = snap.data() as Tournament;
    const m = t.matches.find(x => x.id === matchId);
    if (!m || m.winner || t.status !== 'live') return;
    const [a, b] = sides(t, m);
    if (winner !== a && winner !== b) return;
    const loser = winner === a ? b : a;
    const ent = new Map(t.entrants.map(e => [e.id, e]));
    const wm = ent.get(winner)?.members ?? [], lm = ent.get(loser)?.members ?? [];
    const refs = [...wm, ...lm].map(id => doc(db, 'players', id));
    const ps = await Promise.all(refs.map(r => tx.get(r)));
    const rating = (i: number) => (ps[i].data()?.rating as number | undefined) ?? t.seeds?.[refs[i].id] ?? START_RATING;
    const avg = (from: number, n: number) => n ? Array.from({ length: n }, (_, i) => rating(from + i)).reduce((x, y) => x + y, 0) / n : START_RATING;
    const avgW = avg(0, wm.length), avgL = avg(wm.length, lm.length);
    let next = setWinner(t, matchId, winner);
    const champ = finished(next);
    if (champ) next = { ...next, status: 'done', champion: champ };
    const month = monthKey();
    ps.forEach((p, i) => {
      if (!p.exists()) return;
      const won = i < wm.length, name = p.data()!.name;
      const champMember = !!champ && (ent.get(champ)?.members ?? []).includes(p.id);
      tx.update(refs[i], {
        rating: rating(i) + eloDelta(won ? avgW : avgL, won ? avgL : avgW, won, (p.data()!.played as number | undefined) ?? 0), played: increment(1),
        wins: increment(won ? 1 : 0), losses: increment(won ? 0 : 1),
        ...(champMember ? { titles: increment(1) } : {}),
      });
      tx.set(doc(db, 'months', month, 'players', p.id), { name, wins: increment(won ? 1 : 0), losses: increment(won ? 0 : 1) }, { merge: true });
    });
    tx.update(tRef(tid), { matches: next.matches, queue: next.queue ?? null, status: next.status, champion: next.champion ?? null, applied: [...(t.applied ?? []), matchId], updatedAt: serverTimestamp() });
  });
}

/** Avslutt kvelden og kår vinneren (verten velger ved delt førsteplass). Gjør ingenting hvis den alt er avsluttet. */
export async function finishNight(tid: string, champion: string) {
  await runTransaction(db, async tx => {
    const snap = await tx.get(tRef(tid));
    const t = snap.data() as Tournament;
    if (!t || t.status !== 'live') return;
    const ent = t.entrants.find(e => e.id === champion);
    if (!ent) return;
    const refs = (ent?.members ?? []).map(id => doc(db, 'players', id));
    const ps = await Promise.all(refs.map(r => tx.get(r)));
    ps.forEach((p, i) => p.exists() && tx.update(refs[i], { titles: increment(1) }));
    tx.update(tRef(tid), { status: 'done', champion: ent.id });
  });
}
