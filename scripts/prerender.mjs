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
const { plainHTML } = await vite.ssrLoadModule('/src/plain.ts');
const { openText } = await vite.ssrLoadModule('/src/panels.ts');
await vite.close();

let body = plainHTML(true)
  .replaceAll(openText(), 'Open 14:00 to 02:00 every day')   // statusen settes riktig når siden lastes
  .replaceAll('src="./img/', 'src="/img/').replaceAll('href="./licenses', 'href="/licenses');

const url = 'https://kirabarrestaurant.com/all/';
const title = 'Kira Bar &amp; Restaurant, Bophut Koh Samui: cocktail menu, prices, pool and sport';
const desc = 'Everything about Kira Bar &amp; Restaurant on Main Road in Bophut, Koh Samui: cocktail and drinks menu with prices in baht, pool table, live sport, birthdays, quiz and karaoke. Open 14:00 to 02:00 every day.';
let html = fs.readFileSync('dist/index.html', 'utf8')
  .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
  .replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`)
  .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
  .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
  .replaceAll('="./', '="/')
  .replace('<main id="plain" hidden></main>', `<noscript><style>#plain[data-view] .v-home,#plain[data-view] .v-screen{display:block!important}</style></noscript><main id="plain" data-view="home">${body}</main>`);
if (!html.includes('class="p-skip"')) throw new Error('fant ikke #plain');
fs.mkdirSync('dist/all', { recursive: true });
fs.writeFileSync('dist/all/index.html', html);
console.log('dist/all/index.html', Math.round(html.length / 1024) + ' kB');
