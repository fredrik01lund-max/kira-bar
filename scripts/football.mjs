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
const SITE = 'https://kirabarrestaurant.com';
// Reglene for kamputvalget ligger i src/kampvalg.js, som Sport-skjermen også bruker.
import { HOUR, FEED, LEAGUES, isBig, night, readEvent, choose } from '../src/kampvalg.js';
export { isBig };
const PER_NIGHT = 4, WEEK_IMAGE = 6, NIGHTS = 7;

const fmt = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', ...o });
const hhmm = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
const dayName = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const dayShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (r.ok) return await r.json();
    } catch { /* prøver igjen */ }
  }
  return null;
}

/** Henter de neste kveldene. Gir lista over kvelder med kampene som vises, og om noen liga svarte i det hele tatt. */
export async function loadWeek(now = Date.now()) {
  const first = night(now);
  const nights = Array.from({ length: NIGHTS }, (_, i) => night(first.open + i * 24 * HOUR + HOUR));
  let answered = 0;
  const all = await Promise.all(nights.flatMap((n) => LEAGUES.map(async (lg) => {
    const feed = await get(`${FEED}${lg[0]}/scoreboard?dates=${n.ymd}`);
    if (feed) answered++;
    // Kamper uten noen av de store lagene tar vi ikke med (unntatt VM): dem er det få som kommer for å se.
    return (feed?.events ?? []).map((e) => readEvent(e, lg, n)).filter((m) => m?.draw);
  })));
  const seen = new Set();
  const list = all.flat().filter((m) => !seen.has(m.id) && seen.add(m.id));
  const out = nights.map((n) => ({
    ...n,
    matches: choose(list.filter((m) => m.night === n.ymd), PER_NIGHT).sort((x, y) => x.t - y.t),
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

function row(m, y, h, showDay, w = 960, x = 60) {
  const vs = `${m.home.name.toUpperCase()}  v  ${m.away.name.toUpperCase()}`;
  const size = Math.min(58, (w - 260) / (vs.length * 0.47));
  const top = showDay ? `${dayShort.format(m.t - 6 * HOUR).toUpperCase()} · ${m.league.toUpperCase()}` : m.league.toUpperCase();
  return `
  <g transform="translate(${x} ${y})">
    <rect width="${w}" height="${h}" rx="22" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)"/>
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

/** Liggende 4:3-bilde til Google-innlegget. Google beskjærer innleggsbilder til omtrent 4:3, så stående plakater mister kampene nederst. */
export const GW = 1200, GH = 900;
export async function photoWide(file) {
  const buf = await sharp(file).resize(GW, GH, { fit: 'cover', position: 'attention' }).modulate({ brightness: 0.62, saturation: 0.85 }).jpeg({ quality: 82 }).toBuffer();
  return 'data:image/jpeg;base64,' + buf.toString('base64');
}
export function posterWide({ bg, logo, title, sub, matches, showDay = false }) {
  const h = matches.length > 2 ? 104 : 124, gap = 14;
  const listH = matches.length * (h + gap) - gap;
  const y0 = 790 - listH;
  const [vx, vy, vw, vh] = logo.viewBox;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${GW}" height="${GH}" viewBox="0 0 ${GW} ${GH}">
  <defs>
    <linearGradient id="side" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${NAVY}" stop-opacity="0.8"/><stop offset="0.6" stop-color="${NAVY}" stop-opacity="0.25"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0.1"/></linearGradient>
    <linearGradient id="low" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="${NAVY}" stop-opacity="0"/><stop offset="1" stop-color="${NAVY}" stop-opacity="0.95"/></linearGradient>
    <filter id="neon" x="-20%" y="-60%" width="140%" height="220%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="8" result="b1"/><feFlood flood-color="#4f9dff" flood-opacity="0.95"/><feComposite in2="b1" operator="in" result="g1"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="2" result="b2"/><feFlood flood-color="#cfefff"/><feComposite in2="b2" operator="in" result="g2"/>
      <feMerge><feMergeNode in="g1"/><feMergeNode in="g1"/><feMergeNode in="g2"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <image href="${bg}" x="0" y="0" width="${GW}" height="${GH}" preserveAspectRatio="xMidYMid slice"/>
  <rect width="${GW}" height="${GH}" fill="url(#side)"/>
  <rect width="${GW}" height="${GH}" fill="url(#low)"/>
  <svg x="60" y="50" width="420" height="${(420 * vh / vw).toFixed(1)}" viewBox="${vx} ${vy} ${vw} ${vh}" overflow="visible"><g filter="url(#neon)">${logo.paths}</g></svg>
  <text x="60" y="${y0 - 84}" font-family="Barlow Condensed" font-weight="800" font-size="112" letter-spacing="2" fill="${GOLD}">${esc(title)}</text>
  <text x="62" y="${y0 - 28}" font-family="Barlow Condensed" font-weight="600" font-size="40" letter-spacing="5" fill="#fff">${esc(sub)}</text>
  ${matches.map((m, i) => row(m, y0 + i * (h + gap), h, showDay, 1080, 60)).join('')}
  <text x="60" y="856" font-family="Barlow Condensed" font-weight="600" font-size="32" letter-spacing="1.5" fill="#fff">KIRA BAR &amp; RESTAURANT · MAIN ROAD, BOPHUT · <tspan fill="${GOLD}">Kick-off in Samui time</tspan></text>
</svg>`;
}

export function render(svg, width = W) {
  const png = new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Barlow Condensed' }, fitTo: { mode: 'width', value: width } }).render().asPng();
  return sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

// ---------- Teksten til Google-innlegg og Facebook ----------

const lineOf = (m, day) => `${day ? dayShort.format(m.t - 6 * HOUR) + ' ' : ''}${hhmm.format(m.t)}  ${m.home.name} v ${m.away.name} (${m.league})`;
const TAIL = 'Kira Bar & Restaurant, Main Road, Bophut. Open 14:00 to 02:00. Pool table, darts and handmade cocktails. Want another match on? Ask Pim.';

// ---------- Sidene ----------

const shortDay = fmt({ weekday: 'short', day: 'numeric', month: 'short' });

function matchList(ms) {
  return `<ul class="f-games">${ms.map((m) => `
            <li${m.big ? ' class="f-big"' : ''}><span class="f-time">${hhmm.format(m.t)}</span><span class="f-bars" aria-hidden="true"><i style="background:${m.home.color}"></i><i style="background:${m.away.color}"></i></span><span class="f-who"><b>${esc(m.home.name)} <i>v</i> ${esc(m.away.name)}</b><small>${esc(m.league)}${m.big ? ' · <em>Big match</em>' : ''}</small></span></li>`).join('')}
          </ul>`;
}

function pageBody({ nights, ok }, pics, INFO, out, tel) {
  const withGames = nights.filter((n) => n.matches.length);
  const days = withGames.map((n) => `
        <section class="f-day" data-night="${n.ymd}">
          <h2><span class="f-rel"></span>${esc(dayName.format(n.open + HOUR))}</h2>
          ${matchList(n.matches)}
        </section>`).join('');
  const none = ok
    ? '<p class="f-none">No big match during opening hours in the next seven days. Got one in mind? Ask Pim.</p>'
    : "<p class='f-none'>The match list could not be loaded today. Ask Pim what is on.</p>";
  const next = withGames.flatMap((n) => n.matches).find((m) => m.big);
  return `
    <a class="p-skip" href="#list">Skip to the matches</a>
    <header class="f-top">
      <img class="f-bg" src="/img/real/ev-match.webp" alt="Guests in football shirts watching a match on the big screen at Kira" width="1400" height="1050" fetchpriority="high" decoding="async">
      <a class="v-back" href="/all/#s4">Kira</a>
      <div class="f-head">
        <h1>Football on TV in Bophut this week</h1>
        <p>The big matches on the TV at Kira Bar &amp; Restaurant, Main Road, Bophut. Times are Samui time. Open 14:00 to 02:00 every day.</p>
        ${next ? `<p class="f-next">Big match: <b>${esc(next.home.name)} v ${esc(next.away.name)}</b>, ${esc(shortDay.format(next.t - 6 * HOUR))} at ${hhmm.format(next.t)}</p>` : ''}
      </div>
    </header>
    <div class="f-body" id="list">
      <div class="f-days">${days || none}
      </div>
      <div class="f-more">
        ${pics.week ? `<a class="f-poster" href="${pics.week}" target="_blank" rel="noopener"><img src="${pics.week}" alt="This week's football at Kira as a picture" width="1080" height="1350" loading="lazy" decoding="async"><span>Picture of this week's matches</span></a>` : ''}
        <div class="f-info">
          <p>Premier League, Champions League, La Liga, Serie A, Bundesliga and the big cup games. Only matches that start while Kira is open are listed. A time after midnight belongs to the night before.</p>
          <p>Want a match that is not here? Tell Pim. Pool table, darts and handmade cocktails while you watch.</p>
          <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}${out(INFO.maps, 'Map', 'v-btn ghost')}</p>
        </div>
      </div>
    </div>
    <footer class="v-foot">
      <p>${esc(INFO.name)}, ${esc(INFO.address.slice(0, 2).join(', '))}. Open ${esc(INFO.hours)}</p>
      <p><a href="/all/">Kira Bar &amp; Restaurant</a> ${out(INFO.maps, 'Kira on Google Maps')}</p>
      <p class="v-note">Match times from ESPN, updated every morning.</p>
    </footer>
    <nav class="v-bar" aria-label="Contact">${tel('Call')}${out(INFO.maps, 'Map')}${out(INFO.messenger, 'Message')}</nav>
    <script>
      // Merker «Tonight» og «Tomorrow» etter Samui-dato, og skjuler kvelder som er over.
      (function () {
        var d = new Date(Date.now() + 5 * 36e5), k = function (t) { return t.toISOString().slice(0, 10).replace(/-/g, ''); };
        var today = k(d), tomorrow = k(new Date(d.getTime() + 864e5));
        document.querySelectorAll('.f-day').forEach(function (el) {
          var n = el.getAttribute('data-night');
          if (n < today && document.querySelectorAll('.f-day').length > 1) el.hidden = true;
          var r = el.querySelector('.f-rel');
          if (n === today) { r.textContent = 'Tonight'; el.classList.add('f-now'); } else if (n === tomorrow) r.textContent = 'Tomorrow';
        });
      })();
    </script>`;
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
#plain .f-top{position:relative;min-height:clamp(330px,62vw,440px);display:flex;align-items:flex-end;overflow:hidden;background:#1c4467}
#plain .f-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 42%}
#plain .f-top::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,30,51,.45) 0,rgba(10,30,51,0) 28%,rgba(10,30,51,.6) 50%,rgba(10,30,51,.85) 82%,var(--v-bg) 100%)}
#plain .f-head{position:relative;z-index:2;padding:clamp(155px,46vw,240px) 20px 22px;width:100%}
#plain .f-head h1{font:800 clamp(30px,8.4vw,54px)/1.05 var(--v-font);letter-spacing:-.01em;margin:0;text-shadow:0 2px 18px rgba(0,0,0,.5)}
#plain .f-head p{margin-top:12px;font-size:17px;line-height:1.45;color:rgba(255,255,255,.88);max-width:640px}
#plain .f-head .f-next{display:inline-block;margin-top:14px;padding:9px 14px;border-radius:12px;background:rgba(255,217,138,.14);border:1px solid rgba(255,217,138,.45);color:#fff;font-size:17px}
#plain .f-head .f-next b{color:var(--v-gold)}
#plain .f-body{padding:6px 14px 24px}
#plain .f-days{display:grid;gap:14px}
#plain .f-day{background:var(--v-sheet);border:1px solid var(--v-rule);border-radius:18px;padding:14px 14px 6px}
#plain .f-day.f-now{border-color:rgba(255,217,138,.6);box-shadow:0 0 0 1px rgba(255,217,138,.25) inset}
#plain .f-day h2{font:700 18px/1.2 var(--v-font);color:#fff;margin:0 0 6px;letter-spacing:0}
#plain .f-rel:not(:empty){display:inline-block;margin-right:8px;padding:3px 9px;border-radius:99px;background:var(--v-gold);color:var(--v-dark);font-size:13px;font-weight:800;vertical-align:2px;text-transform:uppercase;letter-spacing:.04em}
#plain .f-games{list-style:none;margin:0;padding:0}
#plain .f-games li{display:grid;grid-template-columns:auto auto minmax(0,1fr);overflow-wrap:anywhere;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--v-rule)}
#plain .f-games li:first-child{border-top:0}
#plain .f-time{min-width:64px;text-align:center;padding:7px 8px;border-radius:9px;background:rgba(255,255,255,.1);font:800 19px/1 var(--v-font);font-variant-numeric:tabular-nums;color:#fff}
#plain .f-big .f-time{background:var(--v-gold);color:var(--v-dark)}
#plain .f-bars{display:flex;gap:3px;height:34px}
#plain .f-bars i{width:5px;border-radius:3px;box-shadow:0 0 0 1px rgba(255,255,255,.18)}
#plain .f-who b{display:block;font:700 18px/1.25 var(--v-font);color:#fff}
#plain .f-who b i{font-style:normal;font-weight:400;color:var(--v-mute);padding:0 2px}
#plain .f-who small{display:block;margin-top:2px;font-size:16px;color:var(--v-mute)}
#plain .f-who em{font-style:normal;font-weight:700;color:var(--v-gold)}
#plain .f-none{padding:18px;border-radius:18px;background:var(--v-sheet);font-size:17px}
#plain .f-more{margin-top:22px;display:grid;gap:18px}
#plain .f-poster{display:flex;gap:14px;align-items:center;text-decoration:none;color:#fff;font-weight:600}
#plain .f-poster img{width:96px;height:auto;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.4)}
#plain .f-poster span{text-decoration:underline;text-underline-offset:3px}
#plain .f-info p{font-size:18px;line-height:1.5;color:var(--v-mute);margin-top:10px}
#plain .f-info .v-do{margin-top:16px}
@media (min-width:900px){
  #plain .f-top{min-height:500px}
  #plain .f-bg{object-position:50% 38%}
  #plain .f-head,#plain .f-body{max-width:1160px;margin:0 auto;padding-left:40px;padding-right:40px}
  #plain .f-head{padding-top:200px;padding-bottom:30px}
  #plain .f-head p{font-size:18px}
  #plain .v-back{left:26px;top:26px}
  #plain .f-days{grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:18px;align-items:start}
  #plain .f-day{padding:18px 20px 8px}
  #plain .f-day h2{font-size:20px}
  #plain .f-more{grid-template-columns:200px minmax(0,1fr);align-items:start;gap:30px;margin-top:34px}
  #plain .f-poster{flex-direction:column;align-items:flex-start}
  #plain .f-poster img{width:200px}
  #plain .f-poster:hover img{transform:translateY(-2px)}
  #plain .f-none,#plain .f-info:only-child{grid-column:1/-1}
  #plain .f-info{max-width:680px}
  #plain .f-top-small .f-head,#plain .f-text{max-width:840px}
}
#plain .f-pic img,#plain .f-share img{height:auto;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
#plain .f-share{margin-top:30px;max-width:460px}
#plain .f-share h2{margin-bottom:12px}
#plain .f-share .v-do{margin:14px 0 10px;display:flex;flex-wrap:wrap;gap:10px}
#plain .f-share button.v-btn{cursor:pointer;background:none;color:#fff;border-color:rgba(255,255,255,.5)}
#plain .f-top-small{min-height:0}
#plain .f-top-small .f-head{padding-top:90px}
#plain .f-text{display:grid;gap:16px;padding-bottom:40px}
#plain .f-text .f-day{padding:20px 20px 10px;max-width:760px}
#plain .f-text .f-day h2{color:var(--v-gold);font-size:22px}
#plain .f-text .v-do .v-btn{flex:1 1 auto}
@media(min-width:540px){#plain .f-text .v-do .v-btn{flex:none}}
@media(max-width:899px){#plain .f-info .v-do .v-btn{flex:1 1 auto}}

#plain .f-text .f-day p{font-size:18px;line-height:1.55;color:rgba(255,255,255,.86);margin:0 0 10px}
#plain .f-text .f-day h2{margin-bottom:10px}
#plain .f-text .f-day .f-upd{color:var(--v-mute);font-size:16px}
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

// ---------- Personvern (/privacy/) ----------
// Kort og ærlig: det siden faktisk gjør. Google krever lenken for at appen «Kira Google posts» kan stå i produksjon.
function privacyBody(INFO, out, tel) {
  return `
    <a class="p-skip" href="#list">Skip to the text</a>
    <header class="f-top f-top-small">
      <a class="v-back" href="/all/">Kira</a>
      <div class="f-head">
        <h1>Privacy</h1>
        <p>What this website and Kira Bar &amp; Restaurant keep about you. Short version: almost nothing.</p>
      </div>
    </header>
    <div class="f-body f-text" id="list">
      <section class="f-day">
        <h2>This website</h2>
        <p>No cookies, no tracking, no ads and no visitor statistics.</p>
        <p>A few things are saved only on your own phone or computer, in the browser: your best shot and your games against Pim in Experience Kira, and small settings like whether you have seen a tip. You can delete them by clearing the site data in your browser.</p>
      </section>
      <section class="f-day">
        <h2>Other services the page uses</h2>
        <p>Your browser fetches the weather from MET Norway and match times from ESPN. No name, email or account is sent, but like any website they can see your IP address.</p>
        <p>The Map, Message and calendar buttons open Google Maps, Apple Maps, Facebook Messenger or your calendar. Their own privacy rules apply there.</p>
      </section>
      <section class="f-day">
        <h2>Pool tournaments</h2>
        <p>When you sign up for a tournament at Kira, we keep the name you choose, your level, your team mate and your results, so the draw and the table work. If you make a regular account, your email address and password are handled by Google Firebase. We never see your password.</p>
        <p>This is only used to run the tournaments at Kira. It is not sold or shared, and we do not send you marketing.</p>
        <p>Want your name or account deleted? Ask Pim at the bar, by phone or on Messenger, and we will delete it.</p>
      </section>
      <section class="f-day">
        <h2>Football posts on Google</h2>
        <p>Kira uses a small app, Kira Google posts, to put the big football matches on Kira&#39;s own Google Business Profile. It only manages Kira&#39;s own profile. It does not read or keep anything about guests or other Google users.</p>
      </section>
      <section class="f-day">
        <h2>Contact</h2>
        <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Phone ${INFO.phone}.</p>
        <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}</p>
        <p class="f-upd">Updated 14 December 2026.</p>
      </section>
    </div>`;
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
    const bgWide = await photoWide('public/img/real/ev-match.webp');
    fs.writeFileSync(`dist/football/post-${tonight.ymd}.jpg`, await render(posterWide({ bg: bgWide, logo, title: one ? 'BIG MATCH TONIGHT' : 'BIG MATCHES TONIGHT', sub: dayName.format(tonight.open + HOUR).toUpperCase(), matches: stars }), GW));
    const vs = (m) => `${m.home.name} v ${m.away.name}`;
    post = {
      night: tonight.ymd,
      image: `${SITE}/football/post-${tonight.ymd}.jpg`,
      title: one && (vs(stars[0]) + ' on TV at Kira').length <= 58 ? vs(stars[0]) + ' on TV at Kira' : 'Big football tonight at Kira',
      kickoff: stars[0].t,
      start: Math.max(tonight.open, stars[0].t - HOUR),
      end: stars[stars.length - 1].t + 2 * HOUR,
      summary: `${one ? 'Big match' : 'Big matches'} tonight, ${dayName.format(tonight.open + HOUR)}, at Kira Bar & Restaurant in Bophut:\n${stars.map((m) => lineOf(m, false)).join('\n')}\nKick-off in Samui time.\n\n${TAIL}`,
      url: `${SITE}/football/`,
    };
    pics.post = `/football/post-${tonight.ymd}.jpg`;
  }
  fs.writeFileSync('dist/football/post.json', JSON.stringify(post, null, 2));
  // Reserven til Sport-skjermen (src/matches.ts): kveldens liste, brukt når gjestens telefon ikke får svar fra ESPN.
  fs.writeFileSync('dist/football/tonight.json', JSON.stringify({ ymd: tonight.ymd, built: now,
    matches: tonight.matches.map((m) => ({ t: m.t, league: m.league, home: m.home.name, away: m.away.name })) }));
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
  const privacy = shell(base, {
    url: `${SITE}/privacy/`,
    title: 'Privacy | Kira Bar &amp; Restaurant, Bophut, Koh Samui',
    desc: 'What the Kira Bar &amp; Restaurant website and pool tournaments keep about you. No cookies, no tracking.',
    image: null,
    body: privacyBody(INFO, out, tel),
  });
  if (/<script type="module"/.test(privacy) || !privacy.includes('<main id="plain">')) throw new Error('feil i /privacy/');
  fs.mkdirSync('dist/privacy', { recursive: true });
  fs.writeFileSync('dist/privacy/index.html', privacy);

  const today = new Date(now + 7 * HOUR).toISOString().slice(0, 10);
  const sm = 'dist/sitemap.xml';
  if (fs.existsSync(sm)) {
    let s = fs.readFileSync(sm, 'utf8').replace(/\s*<url><loc>https:\/\/kirabarrestaurant\.com\/football\/<\/loc>.*?<\/url>/, '');
    if (!s.includes('/privacy/')) s = s.replace('</urlset>', `  <url><loc>${SITE}/privacy/</loc><lastmod>2026-12-14</lastmod><changefreq>yearly</changefreq></url>\n</urlset>`);
    s = s.replace('</urlset>', `  <url><loc>${SITE}/football/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>\n</urlset>`);
    fs.writeFileSync(sm, s);
  }
  const n = week.nights.reduce((a, x) => a + x.matches.length, 0);
  console.log(`dist/football/ ${n} kamper over ${week.nights.length} kvelder${week.ok ? '' : ' (ESPN svarte ikke)'}; bilder: ${Object.keys(pics).join(', ') || 'ingen'}`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('football.mjs')) await main();
