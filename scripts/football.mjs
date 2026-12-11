// Lager /football/: ukas viktige fotballkamper på TV hos Kira, ferdig i HTML-en så Google kan lese den,
// og to delebilder (i kveld og denne uka) laget av en fast mal, ikke av KI. Kjøres etter prerender.mjs,
// og hver morgen av GitHub (se .github/workflows/deploy.yml), så siden alltid viser de neste sju kveldene.
//
// Kampene kommer fra ESPNs åpne resultattavle (uoffisiell). Svarer den ikke, lages siden likevel, med «spør Pim».
// Ingen klubblogoer: de er varemerker. Bildene bruker lagnavn og lagfarger.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const HOUR = 3600e3;
const SITE = 'https://kirabarrestaurant.com';
const FEED = 'https://site.api.espn.com/apis/site/v2/sports/soccer/';
/** Liga og vekt: jo høyere, jo viktigere. */
const LEAGUES = [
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
const PER_NIGHT = 4, WEEK_IMAGE = 6, NIGHTS = 7;

const fmt = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', ...o });
const hhmm = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Åpningskvelden som starter på Samui-datoen til tidspunktet t: [åpner, stenger] og datoen ESPN spørres om. */
function night(t) {
  const d = new Date(t + 5 * HOUR); // Samui er UTC+7; før 02:00 hører natta til dagen før
  const open = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7);
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return { open, close: open + 12 * HOUR, ymd };
}

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (r.ok) return await r.json();
    } catch { /* prøver igjen */ }
  }
  return null;
}

const team = (c) => ({
  name: String(c.team?.shortDisplayName ?? c.team?.name ?? '?'),
  full: String(c.team?.displayName ?? c.team?.name ?? ''),
  color: /^[0-9a-f]{6}$/i.test(c.team?.color ?? '') ? '#' + c.team.color : '#8aa4bf',
  alt: /^[0-9a-f]{6}$/i.test(c.team?.alternateColor ?? '') ? '#' + c.team.alternateColor : '#ffffff',
});

/** Henter de neste kveldene. Gir lista over kvelder med kampene som vises, og om noen liga svarte i det hele tatt. */
export async function loadWeek(now = Date.now()) {
  const first = night(now);
  const nights = Array.from({ length: NIGHTS }, (_, i) => night(first.open + i * 24 * HOUR + HOUR));
  let answered = 0;
  const all = await Promise.all(nights.flatMap((n) => LEAGUES.map(async ([id, league, weight]) => {
    const feed = await get(`${FEED}${id}/scoreboard?dates=${n.ymd}`);
    if (feed) answered++;
    return (feed?.events ?? []).map((e) => {
      const c = e.competitions?.[0], t = Date.parse(e.date);
      const h = c?.competitors?.find((x) => x.homeAway === 'home'), a = c?.competitors?.find((x) => x.homeAway === 'away');
      if (!h || !a || isNaN(t) || e.status?.type?.state === 'post') return null;
      // Avspark mens Kira er åpen, og senest 00:30 så kampen rekker å bli ferdig før 02:00.
      if (t < n.open - 1.75 * HOUR || t > n.close - 1.5 * HOUR) return null;
      const home = team(h), away = team(a);
      const big = [home, away].filter((x) => has(x, BIG)).length;
      // Kamper uten noen av de store lagene tar vi ikke med (unntatt VM): dem er det få som kommer for å se.
      if (!big && id !== 'fifa.world') return null;
      const stage = String(c?.notes?.find((x) => x.headline)?.headline ?? '');
      const m = { id: e.id, t, league, home, away, night: n.ymd, stage, score: weight + big * 30 };
      if (isBig(m)) m.score += 100;
      m.big = isBig(m);
      return m;
    }).filter(Boolean);
  })));
  const seen = new Set();
  const list = all.flat().filter((m) => !seen.has(m.id) && seen.add(m.id));
  const out = nights.map((n) => ({
    ...n,
    matches: list.filter((m) => m.night === n.ymd).sort((x, y) => y.score - x.score || x.t - y.t).slice(0, PER_NIGHT).sort((x, y) => x.t - y.t),
  }));
  return { nights: out, ok: answered > 0 };
}

// ---------- Delebildene ----------

const FONT = (w) => require.resolve(`@expo-google-fonts/barlow-condensed/${w}/BarlowCondensed_${w}.ttf`);
const FONTS = ['500Medium', '600SemiBold', '700Bold', '800ExtraBold'].map(FONT);
const W = 1080, H = 1350;
const GOLD = '#ffd98a', NAVY = '#0a1e33', MUTE = 'rgba(255,255,255,0.72)';

/** Bredden et ord får i Barlow Condensed, grovt regnet. Brukes bare til å krympe lange lagnavn. */
const width = (s, size) => s.length * size * 0.47;

async function photo(file) {
  const buf = await sharp(file).resize(W, 760, { fit: 'cover', position: 'attention' }).modulate({ brightness: 0.72, saturation: 0.85 }).jpeg({ quality: 82 }).toBuffer();
  return 'data:image/jpeg;base64,' + buf.toString('base64');
}

function row(m, y, h, showDay) {
  const vs = `${m.home.name.toUpperCase()}  v  ${m.away.name.toUpperCase()}`;
  const size = Math.min(58, 700 / (vs.length * 0.47));
  const top = showDay ? `${dayShort.format(m.t - 6 * HOUR).toUpperCase()} · ${m.league.toUpperCase()}` : m.league.toUpperCase();
  return `
  <g transform="translate(60 ${y})">
    <rect width="960" height="${h}" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)"/>
    <rect x="18" y="${(h - 84) / 2}" width="176" height="84" rx="16" fill="${GOLD}"/>
    <text x="106" y="${h / 2 + 22}" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="64" fill="${NAVY}">${hhmm.format(m.t)}</text>
    <rect x="218" y="${h / 2 - 36}" width="10" height="72" rx="3" fill="${m.home.color}" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
    <rect x="232" y="${h / 2 - 36}" width="10" height="72" rx="3" fill="${m.away.color}" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
    <text x="266" y="${h / 2 - 14}" font-family="Barlow Condensed" font-weight="600" font-size="27" letter-spacing="2" fill="${MUTE}">${esc(top)}</text>
    <text x="266" y="${Math.min(h / 2 + 8 + size * 0.62, h - 14).toFixed(1)}" font-family="Barlow Condensed" font-weight="700" font-size="${size.toFixed(1)}" fill="#fff">${esc(vs)}</text>
  </g>`;
}

function poster({ bg, logo, title, sub, matches, showDay }) {
  const h = matches.length > 4 ? 100 : 132, gap = matches.length > 4 ? 12 : 16;
  const listH = matches.length * (h + gap) - gap;
  const y0 = Math.max(470, 1192 - listH);
  const tsize = Math.min(128, 980 / (title.length * 0.5));
  const [vx, vy, vw, vh] = logo.viewBox;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${NAVY}" stop-opacity="0.55"/><stop offset="0.45" stop-color="${NAVY}" stop-opacity="0.15"/>
      <stop offset="0.8" stop-color="${NAVY}" stop-opacity="0.85"/><stop offset="1" stop-color="${NAVY}"/>
    </linearGradient>
    <filter id="neon" x="-20%" y="-60%" width="140%" height="220%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="9" result="b1"/><feFlood flood-color="#4f9dff" flood-opacity="0.95"/><feComposite in2="b1" operator="in" result="g1"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="2.2" result="b2"/><feFlood flood-color="#cfefff"/><feComposite in2="b2" operator="in" result="g2"/>
      <feMerge><feMergeNode in="g1"/><feMergeNode in="g1"/><feMergeNode in="g2"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="${NAVY}"/>
  <image href="${bg}" x="0" y="0" width="${W}" height="760" preserveAspectRatio="xMidYMid slice"/>
  <rect x="0" y="0" width="${W}" height="770" fill="url(#fade)"/>
  <svg x="250" y="58" width="580" height="${(580 * vh / vw).toFixed(1)}" viewBox="${vx} ${vy} ${vw} ${vh}" overflow="visible"><g filter="url(#neon)">${logo.paths}</g></svg>
  <text x="${W / 2}" y="${y0 - 112}" text-anchor="middle" font-family="Barlow Condensed" font-weight="800" font-size="${tsize.toFixed(0)}" letter-spacing="3" fill="${GOLD}">${esc(title)}</text>
  <text x="${W / 2}" y="${y0 - 46}" text-anchor="middle" font-family="Barlow Condensed" font-weight="600" font-size="44" letter-spacing="6" fill="#fff">${esc(sub)}</text>
  ${matches.map((m, i) => row(m, y0 + i * (h + gap), h, showDay)).join('')}
  <line x1="60" x2="1020" y1="1222" y2="1222" stroke="rgba(255,255,255,0.18)"/>
  <text x="60" y="1272" font-family="Barlow Condensed" font-weight="700" font-size="36" letter-spacing="2" fill="#fff">KIRA BAR &amp; RESTAURANT · MAIN ROAD, BOPHUT</text>
  <text x="60" y="1314" font-family="Barlow Condensed" font-weight="500" font-size="30" letter-spacing="1" fill="${GOLD}">Open 14:00–02:00 · Kick-off in Samui time · kirabarrestaurant.com/football</text>
</svg>`;
}

function render(svg) {
  const png = new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Barlow Condensed' }, fitTo: { mode: 'width', value: W } }).render().asPng();
  return sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

// ---------- Teksten til Google-innlegg og Facebook ----------

const lineOf = (m, day) => `${day ? dayShort.format(m.t - 6 * HOUR) + ' ' : ''}${hhmm.format(m.t)}  ${m.home.name} v ${m.away.name} (${m.league})`;
const TAIL = 'Kira Bar & Restaurant, Main Road, Bophut. Open 14:00 to 02:00. Pool table, darts and handmade cocktails. Want another match on? Ask Pim.';

// ---------- Sidene ----------

function matchList(ms) {
  return `<ul class="matches">${ms.map((m) => `
          <li><span class="when">${hhmm.format(m.t)}</span><span class="who">${esc(m.home.name)} <i>v</i> ${esc(m.away.name)}<small>${esc(m.league)}</small></span></li>`).join('')}</ul>`;
}

function pageBody({ nights, ok }, pics, INFO, out, tel) {
  const withGames = nights.filter((n) => n.matches.length);
  const days = withGames.map((n) => `
        <h2 class="f-day">${esc(dayName.format(n.open + HOUR))}</h2>
        ${matchList(n.matches)}`).join('');
  const none = ok
    ? '<p class="m-none">No big match during opening hours in the next seven days. Got one in mind? Ask Pim.</p>'
    : "<p class='m-none'>The match list could not be loaded today. Ask Pim what is on.</p>";
  return `
    <a class="p-skip" href="#list">Skip to the matches</a>
    <div class="v-cap">
      <div class="v-wall" style="--pos:50% 45%"><img src="/img/real/ev-match.webp" alt="Guests in football shirts watching a match on the big screen at Kira" width="1400" height="1050" fetchpriority="high" decoding="async"></div>
      <a class="v-back" href="/all/#s4">Kira</a>
    </div>
    <div class="v-sheet" id="list">
      <h1 class="f-h1">Football on TV in Bophut this week</h1>
      <p class="v-lead">The big matches on the TV at Kira Bar &amp; Restaurant on Main Road in Bophut, Koh Samui. Kick-off times are in Samui time. Kira is open 14:00 to 02:00 every day.</p>
      ${pics.week ? `<p class="f-pic"><img src="${pics.week}" alt="This week's football at Kira: ${esc(withGames.flatMap((n) => n.matches).slice(0, WEEK_IMAGE).map((m) => `${m.home.name} v ${m.away.name}`).join(', '))}" width="1080" height="1350" loading="lazy" decoding="async"></p>` : ''}
      ${days || none}
      <p class="v-note">Premier League, Champions League, La Liga, Serie A, Bundesliga and the big cup games. Only matches that start while Kira is open are listed, and a time after midnight belongs to the same night. Want a match that is not here? Tell Pim.</p>
      <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}${out(INFO.maps, 'Map', 'v-btn ghost')}</p>
      <p class="v-note">Pool table, darts and handmade cocktails while you watch. Family and friends welcome.</p>
    </div>
    <footer class="v-foot">
      <p>${esc(INFO.name)}, ${esc(INFO.address.slice(0, 2).join(', '))}. Open ${esc(INFO.hours)}</p>
      <p><a href="/all/">Kira Bar &amp; Restaurant</a> &nbsp; ${out(INFO.maps, 'Kira on Google Maps')}</p>
      <p class="v-note">Match times from ESPN, updated every morning.</p>
    </footer>
    <nav class="v-bar" aria-label="Contact">${tel('Call')}${out(INFO.maps, 'Map')}${out(INFO.messenger, 'Message')}</nav>`;
}

function shareBody(texts, pics) {
  const block = (label, pic, text, file) => pic ? `
      <section class="f-share">
        <h2>${label}</h2>
        <img src="${pic}" alt="" width="1080" height="1350">
        <p class="v-do"><a class="v-btn" href="${pic}" download="${file}">Save the picture</a><button class="v-btn ghost" type="button" data-copy>Copy the text</button></p>
        <textarea readonly rows="8">${esc(text)}</textarea>
      </section>` : `
      <section class="f-share"><h2>${label}</h2><p class="m-none">No big match for this one.</p></section>`;
  return `
    <div class="v-sheet f-sheet">
      <h1 class="f-h1">Football posts for Pim</h1>
      <p class="v-lead">Made by itself every morning. Save the picture, copy the text, and post it on Google (Add update) and Facebook.</p>
      ${block('Tonight', pics.tonight, texts.tonight, 'kira-football-tonight.jpg')}
      ${block('This week', pics.week, texts.week, 'kira-football-week.jpg')}
    </div>
    <script>document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-copy]');if(!b)return;var t=b.closest('section').querySelector('textarea');t.select();try{navigator.clipboard.writeText(t.value)}catch(x){document.execCommand('copy')}b.textContent='Copied';});</script>`;
}

const STYLE = `<style>
#plain .f-h1{font:800 clamp(30px,8vw,44px)/1.08 var(--v-font);letter-spacing:-.01em;text-shadow:none}
#plain .f-day{margin-top:26px;font:700 21px/1.2 var(--v-font);color:var(--v-gold)}
#plain .f-pic{margin:20px 0 4px;max-width:420px}
#plain .f-pic img,#plain .f-share img{height:auto;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#plain .f-sheet{margin-top:0;border-radius:0}
#plain .f-share{margin-top:30px;max-width:460px}
#plain .f-share h2{margin-bottom:12px}
#plain .f-share .v-do{margin:14px 0 10px;display:flex;flex-wrap:wrap;gap:10px}
#plain .f-share button.v-btn{cursor:pointer;background:none;color:#fff;border-color:rgba(255,255,255,.5)}
#plain .f-share textarea{width:100%;font:15px/1.4 var(--v-font);border-radius:10px;padding:10px;background:#0a1e33;color:#fff;border:1px solid var(--v-rule)}
</style>`;

/** Bytter tittel, beskrivelse, adresse og delebilde i skallet fra /all/ og setter inn ny <main>. */
function shell(base, { url, title, desc, image, body, noindex }) {
  let h = base
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`)
    .replace(/<link rel="alternate" hreflang[^>]*>\s*/g, '')
    .replace(/<script type="module"[^>]*><\/script>\s*/g, '').replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
    .replace(/<noscript><style>[\s\S]*?<\/noscript>/, '')
    .replace('</head>', `${STYLE}\n</head>`)
    .replace(/<main id="plain"[\s\S]*<\/main>\s*<script>[\s\S]*?<\/script>/, () => `<main id="plain">${body}</main>`);
  if (image) h = h.replace(/(<meta property="og:image" content=")[^"]*/, `$1${image}`)
    .replace(/(<meta property="og:image:width" content=")[^"]*/, '$11080').replace(/(<meta property="og:image:height" content=")[^"]*/, '$11350')
    .replace(/(<meta property="og:image:alt" content=")[^"]*/, '$1Football on TV at Kira Bar &amp; Restaurant this week');
  if (noindex) h = h.replace('</title>', '</title>\n  <meta name="robots" content="noindex">').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/, '');
  return h;
}

async function main() {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  const { LOGO } = await vite.ssrLoadModule('/src/logo.ts');
  const { INFO } = await vite.ssrLoadModule('/src/content.ts');
  await vite.close();
  const vb = LOGO.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const logo = { viewBox: vb, paths: LOGO.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/ class="[^"]*"/g, '') };
  const out = (href, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${href}" target="_blank" rel="noopener">${label}</a>`;
  const tel = (label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${INFO.phoneHref}">${label}</a>`;

  const now = Number(process.env.KIRA_NOW) || Date.now();
  const week = process.env.KIRA_FEED_FILE ? JSON.parse(fs.readFileSync(process.env.KIRA_FEED_FILE, 'utf8')) : await loadWeek(now);
  const tonight = week.nights[0];
  const weekPick = week.nights.flatMap((n) => n.matches).sort((a, b) => b.score - a.score).slice(0, WEEK_IMAGE).sort((a, b) => a.t - b.t);

  fs.mkdirSync('dist/football/share', { recursive: true });
  for (const f of fs.readdirSync('dist/football')) if (/^(tonight|week)-\d+\.jpg$/.test(f)) fs.rmSync(path.join('dist/football', f));
  const bg = await photo('public/img/real/ev-match.webp');
  const pics = {};
  if (tonight.matches.length) {
    fs.writeFileSync(`dist/football/tonight-${tonight.ymd}.jpg`, await render(poster({ bg, logo, title: 'FOOTBALL TONIGHT', sub: dayName.format(tonight.open + HOUR).toUpperCase(), matches: tonight.matches, showDay: false })));
    pics.tonight = `/football/tonight-${tonight.ymd}.jpg`;
  }
  if (weekPick.length) {
    fs.writeFileSync(`dist/football/week-${tonight.ymd}.jpg`, await render(poster({ bg, logo, title: 'FOOTBALL THIS WEEK', sub: 'ON THE TV AT KIRA', matches: weekPick, showDay: true })));
    pics.week = `/football/week-${tonight.ymd}.jpg`;
  }
  // Google-innlegget: bare når kvelden har en storkamp. post.json leses av .github/workflows/google-post.yml.
  for (const f of fs.readdirSync('dist/football')) if (/^post-\d+\.jpg$/.test(f)) fs.rmSync(path.join('dist/football', f));
  const stars = tonight.matches.filter((m) => m.big);
  let post = { night: tonight.ymd, none: true };
  if (stars.length) {
    const one = stars.length === 1;
    fs.writeFileSync(`dist/football/post-${tonight.ymd}.jpg`, await render(poster({ bg, logo, title: one ? 'BIG MATCH TONIGHT' : 'BIG MATCHES TONIGHT', sub: dayName.format(tonight.open + HOUR).toUpperCase(), matches: stars, showDay: false })));
    const vs = (m) => `${m.home.name} v ${m.away.name}`;
    post = {
      night: tonight.ymd,
      image: `${SITE}/football/post-${tonight.ymd}.jpg`,
      title: one && (vs(stars[0]) + ' on TV at Kira').length <= 58 ? vs(stars[0]) + ' on TV at Kira' : 'Big football tonight at Kira',
      start: stars[0].t,
      end: stars[stars.length - 1].t + 2 * HOUR,
      summary: `${one ? 'Big match' : 'Big matches'} tonight, ${dayName.format(tonight.open + HOUR)}, at Kira Bar & Restaurant in Bophut:\n${stars.map((m) => lineOf(m, false)).join('\n')}\nKick-off in Samui time.\n\n${TAIL}`,
      url: `${SITE}/football/`,
    };
    pics.post = `/football/post-${tonight.ymd}.jpg`;
  }
  fs.writeFileSync('dist/football/post.json', JSON.stringify(post, null, 2));
  const texts = {
    tonight: tonight.matches.length ? `Football tonight at Kira:\n${tonight.matches.map((m) => lineOf(m, false)).join('\n')}\n\n${TAIL}\n${SITE}/football/` : '',
    week: weekPick.length ? `Football this week at Kira:\n${weekPick.map((m) => lineOf(m, true)).join('\n')}\n\n${TAIL}\n${SITE}/football/` : '',
  };

  const base = fs.readFileSync('dist/all/index.html', 'utf8');
  const page = shell(base, {
    url: `${SITE}/football/`,
    title: 'Football on TV in Bophut this week | Kira Bar &amp; Restaurant, Koh Samui',
    desc: 'Where to watch the Premier League, Champions League and other big football matches in Bophut, Koh Samui. Kick-off times in Samui time, updated every morning. Kira Bar &amp; Restaurant, Main Road, open 14:00 to 02:00.',
    image: pics.week ? SITE + pics.week : null,
    body: pageBody(week, pics, INFO, out, tel),
  });
  const share = shell(base, { url: `${SITE}/football/share/`, title: 'Football posts for Pim', desc: 'Pictures and text for Kira&#39;s football posts.', image: null, body: shareBody(texts, pics), noindex: true });
  for (const [name, h] of [['football', page], ['share', share]]) {
    if (/<script type="module"/.test(h) || !h.includes('<main id="plain">')) throw new Error('feil i /football/ ' + name);
  }
  fs.writeFileSync('dist/football/index.html', page);
  fs.writeFileSync('dist/football/share/index.html', share);

  const today = new Date(now + 7 * HOUR).toISOString().slice(0, 10);
  const sm = 'dist/sitemap.xml';
  if (fs.existsSync(sm)) {
    let s = fs.readFileSync(sm, 'utf8').replace(/\s*<url><loc>https:\/\/kirabarrestaurant\.com\/football\/<\/loc>.*?<\/url>/, '');
    s = s.replace('</urlset>', `  <url><loc>${SITE}/football/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>\n</urlset>`);
    fs.writeFileSync(sm, s);
  }
  const n = week.nights.reduce((a, x) => a + x.matches.length, 0);
  console.log(`dist/football/ ${n} kamper over ${week.nights.length} kvelder${week.ok ? '' : ' (ESPN svarte ikke)'}; bilder: ${Object.keys(pics).join(', ') || 'ingen'}`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('football.mjs')) await main();
