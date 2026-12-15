// Lager dist/all/index.html: den enkle siden med all tekst ferdig i HTML-en,
// så søkemotorer og KI-tjenester kan lese menyen og fakta uten å kjøre 3D.
import { createServer } from 'vite';
import fs from 'node:fs';

// Modulene ser etter window og localStorage når de lastes; i Node finnes de ikke.
globalThis.window ??= globalThis;
globalThis.location ??= new URL('https://kirabarrestaurant.com/all/');
globalThis.document ??= { hidden: true, addEventListener() {}, documentElement: { classList: { add() {} } } };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { plainHTML } = await vite.ssrLoadModule('/src/plain-html.ts');
const { openText } = await vite.ssrLoadModule('/src/panels.ts');
const { zhHTML } = await vite.ssrLoadModule('/src/plain-zh.ts');
const { websiteFirst } = await vite.ssrLoadModule('/src/entrance.ts');
await vite.close();

const body = plainHTML(true)
  .replaceAll(openText(), 'Open 14:00 to 02:00 every day')   // statusen settes riktig når siden lastes
  .replaceAll('src="./img/', 'src="/img/').replaceAll('href="./licenses', 'href="/licenses');

// Bytter skjerm ut fra #-adressen og setter åpent/stengt etter klokka på Samui (UTC+7). Ligger i selve HTML-en og er skrevet
// for gamle nettlesere, så menyen åpner seg selv om resten av skriptene ikke kommer fram. src/plain.ts tar over rulling og fokus når den er lastet.
const ROUTER = `(function(){var r=document.getElementById('plain'),A={s7:'s6',s5:'s6'};function f(e){var h=location.hash.slice(1);r.setAttribute('data-view',/^s[123468]$/.test(h)?h:A[h]||'home');if(e&&!window.__kiraViews){var t=(A[h]||h==='nav')&&document.getElementById(h);if(t)t.scrollIntoView();else window.scrollTo(0,0)}}window.addEventListener('hashchange',f);f();if(window.matchMedia&&matchMedia('(min-width: 900px)').matches){var d=r.querySelectorAll('details.v-grp'),i=0;for(;i<d.length;i++)d[i].open=true}var k=(new Date().getUTCHours()+7)%24,t=/[?&]time=([0-9.]+)/.exec(location.search);if(t)k=+t[1];var o=k>=14||k<2,b=r.querySelector('[data-open]');if(b){b.className=o?'open':'closed';b.textContent=o?'Open now until 02:00':'Opens at 14:00, Pim is asleep'}})();`;

const origin = 'https://kirabarrestaurant.com/';
const url = origin + 'all/';
const canonical = websiteFirst ? origin : url;
const title = 'Kira Bar &amp; Restaurant, Bophut, Koh Samui: cocktails, pool table, darts, karaoke and football';
const desc = 'Everything about Kira Bar &amp; Restaurant on Main Road in Bophut, Koh Samui: cocktail and drinks menu with prices in baht, pool table, darts, live football on TV, birthdays, quiz and karaoke. Open 14:00 to 02:00 every day.';
const street = fs.readFileSync('dist/index.html', 'utf8');
const html = street
  .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
  .replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`)
  .replace(/(<link rel="canonical" href=")[^"]*/, `$1${canonical}`)
  // Engelsk og kinesisk peker på hverandre, også når inngangen byttes tilbake.
  .replace(/(<link rel="canonical" href="[^"]*">)/, `$1\n  <link rel="alternate" hreflang="en" href="${canonical}">\n  <link rel="alternate" hreflang="zh-Hans" href="https://kirabarrestaurant.com/zh/">`)
  .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
  .replaceAll('="./', '="/')
  // Siden skal virke før (og uten) det store skriptet: riktig utseende med en gang, og 3D-skallet er ikke med i denne fila.
  .replace('<html lang="en">', '<html lang="en" class="plain">').replace('<body>', '<body class="plain">')
  .replace(/<canvas id="c"[\s\S]*?(?=<main id="plain")/, '')
  .replace(/<noscript><p[\s\S]*?<\/noscript>/, '')
  .replace('<main id="plain" hidden></main>', `<noscript><style>#plain[data-view] .v-home,#plain[data-view] .v-screen{display:block!important}#plain .v-now [data-open]::before{display:none}@media(min-width:900px){#plain[data-view] .v-screen{display:grid!important}}</style></noscript><main id="plain" data-view="home">${body}</main>
  <script>${ROUTER}</script>`);
for (const must of ['hreflang="zh-Hans"', 'class="p-skip"', '<html lang="en" class="plain">', '<body class="plain">', ROUTER]) if (!html.includes(must)) throw new Error('mangler i /all/: ' + must.slice(0, 40));
if (html.includes('id="ui"') || html.includes('<canvas')) throw new Error('3D-skallet ble med i /all/');
fs.mkdirSync('dist/all', { recursive: true });
fs.writeFileSync('dist/all/index.html', html);
console.log('dist/all/index.html', Math.round(html.length / 1024) + ' kB');

// /zh/: kinesisk side. Samme skall og stilark som /all/, men uten skript (virker uten Google og uten JavaScript fra utlandet).
const zurl = 'https://kirabarrestaurant.com/zh/';
const zh = html
  .replace('<html lang="en" class="plain">', '<html lang="zh-Hans" class="plain">')
  .replace(/<title>.*?<\/title>/, '<title>Kira Bar &amp; Restaurant 苏梅岛波普运动酒吧：台球、飞镖、卡拉OK、鸡尾酒、足球直播</title>')
  .replace(/(<meta name="description" content=")[^"]*/, '$1苏梅岛波普（Bophut）主路上的 Kira Bar &amp; Restaurant。台球桌、飞镖、卡拉OK和问答之夜、手工鸡尾酒和电视足球直播。每天 14:00 至 02:00 营业。')
  .replace(/(<link rel="canonical" href=")[^"]*/, '$1' + zurl)
  .replace(/(<meta property="og:url" content=")[^"]*/, '$1' + zurl)
  .replace(/<script type="module"[^>]*><\/script>\s*/g, '').replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
  .replace(/<script src="\/(mus|mobil-katt).js"[^>]*><\/script>\s*/g, '')
  .replace(/<noscript><style>[\s\S]*?<\/noscript>/, '')
  .replace(/<main id="plain"[\s\S]*<\/main>\s*<script>[\s\S]*?<\/script>/, () => '<main id="plain">' + zhHTML() + '</main>');
if (!zh.includes('lang="zh-Hans"') || zh.includes('data-view') || /<script(?! type="application\/ld\+json")/.test(zh)) throw new Error('feil i /zh/');
fs.mkdirSync('dist/zh', { recursive: true });
fs.writeFileSync('dist/zh/index.html', zh);
console.log('dist/zh/index.html', Math.round(zh.length / 1024) + ' kB');

// Inngangen er et eget siste steg. Behold /all/ og alle #-lenker uansett valg.
fs.mkdirSync('dist/experience', { recursive: true });
fs.writeFileSync('dist/experience/index.html', street.replace(`rel="canonical" href="${origin}"`, `rel="canonical" href="${origin}experience/"`)
  .replace(`property="og:url" content="${origin}"`, `property="og:url" content="${origin}experience/"`));
if (websiteFirst) {
  // Samme innhold og språklenker som /all/, behold én kanonisk engelsk adresse.
  const home = html.replace(/<title>.*?<\/title>/, street.match(/<title>.*?<\/title>/)[0])
    .replace(/<meta name="description"[^>]*>/, street.match(/<meta name="description"[^>]*>/)[0])
    .replace(`property="og:url" content="${url}"`, `property="og:url" content="${origin}"`);
  fs.writeFileSync('dist/index.html', home);
}
