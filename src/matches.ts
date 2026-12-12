/**
 * Dagens fotballkamper, hentet direkte fra ESPNs åpne resultattavle (uoffisiell, kan forsvinne). Bare kamper som
 * går mens Kira er åpen (14:00–02:00 Samui-tid). Utvalget følger de samme reglene som kampsiden /football/
 * (src/kampvalg.js), så kveldens storkamp alltid er med. Svarer ikke ESPN, brukes lista kampsiden ble bygget med
 * samme morgen (/football/tonight.json), og først når den også mangler står det «spør Pim».
 */
import { FEED, HOUR, LEAGUES, night, readEvent, choose } from './kampvalg.js';

/** Så mange kamper vises på det meste. Kampsiden viser de 4 viktigste; her er det plass til flere. */
const TOTAL = 8;

export type Match = { league: string; score: number; t: number; live: boolean; clock: string; home: string; away: string; hs: string; as: string };

/** Åpningskvelden vi er i nå: [åpner, stenger] i UTC-millisekunder, og datoen feeden skal spørres om. */
export const barNight = (now: number): { open: number; close: number; ymd: string } => night(now);

/** Plukker kampene som vises, fra rå feed-svar per liga (null = ligaen svarte ikke), i samme rekkefølge som LEAGUES. */
export function pickMatches(feeds: (any | null)[], now: number): Match[] {
  const n = barNight(now);
  const all: any[] = [];
  feeds.forEach((feed, i) => {
    for (const e of feed?.events ?? []) {
      const m = readEvent(e, LEAGUES[i], n);
      // Kamper som startet for lenge siden og ikke lenger er i gang, er over selv om feeden ikke sier det ennå.
      if (m && (m.live || m.t >= now - 2.5 * HOUR)) all.push(m);
    }
  });
  return choose(all, TOTAL)
    .map((m: any): Match => ({ league: m.league, score: m.score, t: m.t, live: m.live, clock: m.clock, home: m.home.name, away: m.away.name, hs: m.hs, as: m.as }))
    .sort((a, b) => +b.live - +a.live || a.t - b.t || b.score - a.score);
}

/** Én liga. Gir opp etter 8 sekunder, så et nett som henger ikke lar lista stå og vente for alltid. */
function feed(url: string): Promise<any | null> {
  const stop = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = setTimeout(() => stop?.abort(), 8000);
  return fetch(url, stop ? { signal: stop.signal } : undefined).then(r => (r.ok ? r.json() : null)).catch(() => null).finally(() => clearTimeout(timer));
}

let cache: { at: number; list: Match[] } | null = null;
export async function loadMatches(): Promise<Match[]> {
  const now = Date.now();
  if (cache && now - cache.at < 50e3) return cache.list;
  const test = (window as any).__matchFeed as undefined | (() => (any | null)[]); // bare til prøving
  const { ymd } = barNight(now);
  const feeds = test ? test() : await Promise.all(LEAGUES.map(([id]: any[]) => feed(`${FEED}${id}/scoreboard?dates=${ymd}`)));
  if (feeds.every(f => !f)) throw new Error('no feed');
  cache = { at: now, list: pickMatches(feeds, now) };
  return cache.list;
}

/**
 * Reserven når ESPN ikke svarer: kveldens liste slik kampsiden ble bygget med den i dag morges.
 * null = fila mangler eller gjelder en annen kveld. Kamper som må være ferdige, tas ikke med.
 */
async function loadReserve(): Promise<Match[] | null> {
  const now = Date.now();
  const file = await feed(`${import.meta.env.BASE_URL}football/tonight.json`);
  if (!file || file.ymd !== barNight(now).ymd || !Array.isArray(file.matches)) return null;
  return file.matches.filter((m: any) => typeof m?.t === 'number' && m.t >= now - 2.5 * HOUR)
    .map((m: any): Match => ({ league: String(m.league ?? ''), score: 0, t: m.t, live: false, clock: '', home: String(m.home ?? '?'), away: String(m.away ?? '?'), hs: '', as: '' }));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const samuiTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });

function html(list: Match[], reserve = false) {
  if (!list.length) return '<p class="m-none">No big match during opening hours today. Got another one in mind? Ask Pim.</p>';
  return `<ul class="matches">${list.map(m => `
    <li${m.live ? ' class="live"' : ''}>
      <span class="when">${m.live ? `<b>LIVE</b><small>${esc(m.clock)}</small>` : samuiTime.format(m.t)}</span>
      <span class="who">${esc(m.home)} <i>${m.live ? `${esc(m.hs)}-${esc(m.as)}` : 'v'}</i> ${esc(m.away)}<small>${esc(m.league)}</small></span>
    </li>`).join('')}</ul>
    <p class="fine">Kick-off in Samui time.${reserve ? '' : ' Scores update by themselves.'}</p>`;
}

/** Korte linjer til TV-en i baren: «LIVE Chelsea 1–2 Liverpool» eller «19:30 Chelsea v Liverpool». De fem viktigste, i tidsrekkefølge. */
export const tickerLines = (list: Match[]) => [...list].sort((a, b) => b.score - a.score || a.t - b.t).slice(0, 5).sort((a, b) => +b.live - +a.live || a.t - b.t).map(m => (m.live ? `LIVE  ${m.home} ${m.hs}-${m.as} ${m.away}` : `${samuiTime.format(m.t)}  ${m.home} v ${m.away}`));

/** Fyller en kampliste og holder den fersk så lenge den står på siden. */
export function showMatches(el: HTMLElement) {
  let timer = 0;
  const run = async () => {
    if (!el.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return;
    try {
      const list = await loadMatches();
      if (el.isConnected) el.innerHTML = html(list);
    } catch {
      // ESPN svarte ikke. Står det en liste med resultater der fra før, blir den stående. Ellers vises morgenens liste fra kampsiden.
      if (!el.isConnected || el.querySelector('.matches:not(.reserve)')) return;
      const list = await loadReserve().catch(() => null);
      if (!el.isConnected || el.querySelector('.matches:not(.reserve)')) return;
      el.innerHTML = list?.length ? html(list, true).replace('class="matches"', 'class="matches reserve"') : "<p class='m-none'>Can't load today's matches right now. Ask Pim what is on.</p>";
    }
  };
  el.innerHTML = "<p class='m-none'>Checking today's matches</p>";
  run();
  timer = window.setInterval(run, 60e3);
}

if (import.meta.env.DEV) (window as any).__matches = { clear: () => (cache = null) };
