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
  query, orderBy, limit, runTransaction, increment, serverTimestamp,
} from 'firebase/firestore';
import { type Entrant, type Format, type Tournament, draw, makeTeams, shuffle, setWinner, sides, finished, elo, START_RATING, monthKey } from './model';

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
export type Entry = { id: string; name: string };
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

// ---------- lesing (live) ----------
const tRef = (id: string) => doc(db, 'tournaments', id);
export const watchTournament = (id: string, cb: (t: T | null) => void) =>
  onSnapshot(tRef(id), s => cb(s.exists() ? ({ id: s.id, ...(s.data() as Tournament) }) : null));
export const watchEntries = (id: string, cb: (e: Entry[]) => void) =>
  onSnapshot(query(collection(db, 'tournaments', id, 'entries'), orderBy('at')), s => cb(s.docs.map(d => ({ id: d.id, name: d.data().name }))));
export const watchReports = (id: string, cb: (r: Report[]) => void) =>
  onSnapshot(collection(db, 'tournaments', id, 'reports'), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Report, 'id'>) }))));
export const watchRecent = (cb: (t: T[]) => void) =>
  onSnapshot(query(collection(db, 'tournaments'), orderBy('createdAt', 'desc'), limit(30)), s => cb(s.docs.map(d => ({ id: d.id, ...(d.data() as Tournament) }))));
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
export async function join(tid: string, name: string) {
  const u = await me(); name = name.trim().slice(0, 20);
  const p = doc(db, 'players', u.uid);
  const has = (await getDoc(p)).exists();
  if (has) await updateDoc(p, { name }); else await setDoc(p, { name, createdAt: Date.now() });
  await setDoc(doc(db, 'tournaments', tid, 'entries', u.uid), { name, at: Date.now() });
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
export async function createTournament(name: string, format: Format, teams: boolean): Promise<string> {
  const t: Tournament = { name: name.trim().slice(0, 40) || 'Pool night', format, teams, status: 'signup', createdAt: Date.now(), entrants: [], matches: [] };
  return (await addDoc(collection(db, 'tournaments'), t)).id;
}
export async function addGuest(tid: string, name: string) {
  name = name.trim().slice(0, 20); if (!name) return;
  const id = 'g_' + Math.random().toString(36).slice(2, 10);
  await setDoc(doc(db, 'players', id), { name, createdAt: Date.now() });
  await setDoc(doc(db, 'tournaments', tid, 'entries', id), { name, at: Date.now() });
}
export const removeEntry = (tid: string, id: string) => deleteDoc(doc(db, 'tournaments', tid, 'entries', id));
export const deleteTournament = (tid: string) => deleteDoc(tRef(tid));

export async function start(tid: string) {
  const es = (await getDocs(collection(db, 'tournaments', tid, 'entries'))).docs.map(d => ({ id: d.id, name: d.data().name as string, members: [d.id] }));
  const snap = await getDoc(tRef(tid)); const t = snap.data() as Tournament;
  let entrants: Entrant[] = shuffle(es);
  if (t.teams) entrants = makeTeams(entrants);
  if (entrants.length < 2) throw new Error('Need at least two to play');
  await updateDoc(tRef(tid), { status: 'live', entrants, ...draw(t.format, entrants), startedAt: Date.now() });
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
    const rating = (i: number) => (ps[i].data()?.rating as number | undefined) ?? START_RATING;
    const avg = (from: number, n: number) => n ? Array.from({ length: n }, (_, i) => rating(from + i)).reduce((x, y) => x + y, 0) / n : START_RATING;
    const [wNew, lNew] = elo(avg(0, wm.length), avg(wm.length, lm.length));
    const dW = wNew - avg(0, wm.length), dL = lNew - avg(wm.length, lm.length);
    let next = setWinner(t, matchId, winner);
    const champ = finished(next);
    if (champ) next = { ...next, status: 'done', champion: champ };
    const month = monthKey();
    ps.forEach((p, i) => {
      if (!p.exists()) return;
      const won = i < wm.length, name = p.data()!.name;
      const champMember = !!champ && (ent.get(champ)?.members ?? []).includes(p.id);
      tx.update(refs[i], {
        rating: Math.round(rating(i) + (won ? dW : dL)), played: increment(1),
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
