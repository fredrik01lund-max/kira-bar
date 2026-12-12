// Reglene for hvilke fotballkamper Kira viser. Brukes av både Sport-skjermen (src/matches.ts, i nettleseren)
// og kampsiden (scripts/football.mjs, ved bygging), så de to alltid velger likt. Ren JavaScript, slik at
// byggeskriptene kan lese filen uten omvei.
export const HOUR = 3600e3;
export const FEED = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
/** Liga og vekt: jo høyere, jo viktigere. */
export const LEAGUES = [
  ['fifa.world', 'World Cup', 100], ['uefa.champions', 'Champions League', 90], ['eng.1', 'Premier League', 80],
  ['uefa.europa', 'Europa League', 55], ['eng.fa', 'FA Cup', 55], ['esp.1', 'La Liga', 60], ['ita.1', 'Serie A', 50],
  ['ger.1', 'Bundesliga', 50], ['fra.1', 'Ligue 1', 40],
];
/** Lag som trekker folk. Sammenlignes med lagets fulle navn i små bokstaver. */
const BIG = ['manchester city', 'manchester united', 'liverpool', 'arsenal', 'chelsea', 'tottenham', 'newcastle', 'real madrid', 'barcelona',
  'atlético madrid', 'atletico madrid', 'bayern', 'dortmund', 'internazionale', 'inter milan', 'ac milan', 'juventus', 'napoli', 'paris saint'];
/** Toppklubbene. To av dem mot hverandre er en storkamp. */
const TOP = ['manchester city', 'manchester united', 'liverpool', 'arsenal', 'chelsea', 'tottenham', 'real madrid', 'barcelona',
  'bayern', 'paris saint', 'juventus', 'internazionale', 'inter milan', 'ac milan'];
/** Derbyer som er storkamper selv om bare ett av lagene er en toppklubb. */
const DERBIES = [['liverpool', 'everton'], ['real madrid', 'atl'], ['newcastle', 'sunderland'], ['dortmund', 'bayern'], ['internazionale', 'ac milan']];
const has = (t, list) => list.some((b) => t.full.toLowerCase().includes(b));

/**
 * Storkamp: verdt et eget innlegg på Google. Bevisst strengt, de fleste kvelder har ingen.
 * VM-kamp, to toppklubber, et kjent derby, eller finale/semifinale/kvartfinale med et stort lag.
 */
export function isBig(m) {
  if (m.league === 'World Cup') return true;
  if (has(m.home, TOP) && has(m.away, TOP)) return true;
  const a = m.home.full.toLowerCase(), b = m.away.full.toLowerCase();
  if (DERBIES.some(([x, y]) => (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x)))) return true;
  return /final/i.test(m.stage ?? '') && (has(m.home, BIG) || has(m.away, BIG));
}

/** Åpningskvelden som starter på Samui-datoen til tidspunktet t: [åpner, stenger] og datoen ESPN spørres om. */
export function night(t) {
  const d = new Date(t + 5 * HOUR); // Samui er UTC+7; før 02:00 hører natta til dagen før
  const open = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7); // 14:00 på Samui
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return { open, close: open + 12 * HOUR, ymd };
}

const team = (c) => ({
  name: String(c.team?.shortDisplayName ?? c.team?.name ?? '?'),
  full: String(c.team?.displayName ?? c.team?.name ?? ''),
  color: /^[0-9a-f]{6}$/i.test(c.team?.color ?? '') ? '#' + c.team.color : '#8aa4bf',
  alt: /^[0-9a-f]{6}$/i.test(c.team?.alternateColor ?? '') ? '#' + c.team.alternateColor : '#ffffff',
});

/**
 * Én kamp fra ESPN-svaret til én liga, eller null når den ikke hører til kvelden n: ferdigspilt, eller avspark
 * utenfor åpningstiden (fra litt før åpning, så kampen fortsatt går 14:00, til 00:30, så den rekker å bli ferdig).
 * draw = et av de store lagene spiller (eller VM): bare slike kamper står på kampsiden.
 */
export function readEvent(e, [id, league, weight], n) {
  const c = e.competitions?.[0], t = Date.parse(e.date), state = e.status?.type?.state;
  const h = c?.competitors?.find((x) => x.homeAway === 'home'), a = c?.competitors?.find((x) => x.homeAway === 'away');
  if (!h || !a || isNaN(t) || state === 'post') return null;
  if (t < n.open - 1.75 * HOUR || t > n.close - 1.5 * HOUR) return null;
  const home = team(h), away = team(a);
  const big = [home, away].filter((x) => has(x, BIG)).length;
  const stage = String(c?.notes?.find((x) => x.headline)?.headline ?? '');
  const m = {
    id: e.id, t, league, home, away, night: n.ymd, stage, score: weight + big * 30, draw: big > 0 || id === 'fifa.world',
    live: state === 'in', clock: String(e.status?.type?.shortDetail ?? e.status?.displayClock ?? 'Live'),
    hs: String(h.score ?? ''), as: String(a.score ?? ''),
  };
  m.big = isBig(m);
  if (m.big) m.score += 100;
  return m;
}

/** De viktigste kampene, høyst cap: først kampene med et stort lag, så etter poeng, så tidligste avspark. */
export const choose = (list, cap) => [...list].sort((x, y) => +y.draw - +x.draw || y.score - x.score || x.t - y.t).slice(0, cap);
