/**
 * Dagens store fotballkamper, hentet direkte fra ESPNs åpne resultattavle (uoffisiell, kan forsvinne –
 * da faller siden tilbake til «spør Pim»). Bare kamper som går mens Kira er åpen (14:00–02:00 Samui-tid).
 */
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
/** Viktigst først. Avgjør rekkefølgen når kamper starter samtidig. */
const LEAGUES: [string, string][] = [
  ['fifa.world', 'World Cup'],
  ['uefa.champions', 'Champions League'],
  ['eng.1', 'Premier League'],
  ['esp.1', 'La Liga'],
  ['ita.1', 'Serie A'],
  ['ger.1', 'Bundesliga'],
  ['fra.1', 'Ligue 1'],
  ['uefa.europa', 'Europa League'],
  ['eng.fa', 'FA Cup'],
];
const PER_LEAGUE = 3, TOTAL = 8;
const HOUR = 3600e3;

export type Match = { league: string; rank: number; t: number; live: boolean; clock: string; home: string; away: string; hs: string; as: string };

/** Åpningskvelden vi er i nå: [åpner, stenger] i UTC-millisekunder, og datoen feeden skal spørres om. */
export function barNight(now: number) {
  const d = new Date(now + 5 * HOUR); // Samui er UTC+7; før 02:00 hører natta til dagen før
  const open = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7); // 14:00 på Samui
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return { open, close: open + 12 * HOUR, ymd };
}

/** Plukker kampene som vises, fra rå feed-svar per liga (null = ligaen svarte ikke). */
export function pickMatches(feeds: (any | null)[], now: number): Match[] {
  const { open, close } = barNight(now);
  const out: Match[] = [];
  feeds.forEach((feed, rank) => {
    let n = 0;
    for (const e of feed?.events ?? []) {
      const c = e.competitions?.[0], state = e.status?.type?.state, t = Date.parse(e.date);
      const home = c?.competitors?.find((x: any) => x.homeAway === 'home'), away = c?.competitors?.find((x: any) => x.homeAway === 'away');
      if (!home || !away || isNaN(t) || state === 'post') continue;
      const live = state === 'in';
      // Avspark fra litt før åpning (kampen går fortsatt 14:00) til 00:30, så den rekker å bli ferdig.
      if (t < open - 1.75 * HOUR || t > close - 1.5 * HOUR) continue;
      if (!live && t < now - 2.5 * HOUR) continue;
      if (n++ >= PER_LEAGUE) break;
      out.push({
        league: LEAGUES[rank][1], rank, t, live,
        clock: String(e.status?.type?.shortDetail ?? e.status?.displayClock ?? 'Live'),
        home: String(home.team?.shortDisplayName ?? home.team?.name ?? '?'), away: String(away.team?.shortDisplayName ?? away.team?.name ?? '?'),
        hs: String(home.score ?? ''), as: String(away.score ?? ''),
      });
    }
  });
  return out.sort((a, b) => +b.live - +a.live || a.t - b.t || a.rank - b.rank).slice(0, TOTAL);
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
  const feeds = test ? test() : await Promise.all(LEAGUES.map(([id]) => feed(`${FEED}${id}/scoreboard?dates=${ymd}`)));
  if (feeds.every(f => !f)) throw new Error('no feed');
  cache = { at: now, list: pickMatches(feeds, now) };
  return cache.list;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const samuiTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });

function html(list: Match[]) {
  if (!list.length) return '<p class="m-none">No big match during opening hours today. Got another one in mind? Ask Pim.</p>';
  return `<ul class="matches">${list.map(m => `
    <li${m.live ? ' class="live"' : ''}>
      <span class="when">${m.live ? `<b>LIVE</b><small>${esc(m.clock)}</small>` : samuiTime.format(m.t)}</span>
      <span class="who">${esc(m.home)} <i>${m.live ? `${esc(m.hs)}-${esc(m.as)}` : 'v'}</i> ${esc(m.away)}<small>${esc(m.league)}</small></span>
    </li>`).join('')}</ul>
    <p class="fine">Kick-off in Samui time. Scores update by themselves.</p>`;
}

/** Korte linjer til TV-en i baren: «LIVE Chelsea 1–2 Liverpool» eller «19:30 Chelsea v Liverpool». */
export const tickerLines = (list: Match[]) => list.slice(0, 5).map(m => (m.live ? `LIVE  ${m.home} ${m.hs}-${m.as} ${m.away}` : `${samuiTime.format(m.t)}  ${m.home} v ${m.away}`));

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
      if (el.isConnected && !el.querySelector('.matches')) el.innerHTML = "<p class='m-none'>Can't load today's matches right now. Ask Pim what is on.</p>";
    }
  };
  el.innerHTML = "<p class='m-none'>Checking today's matches</p>";
  run();
  timer = window.setInterval(run, 60e3);
}

if (import.meta.env.DEV) (window as any).__matches = { clear: () => (cache = null) };
