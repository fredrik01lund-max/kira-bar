import './vanlig.css';
import { INFO, MENU, STARTERS, type Group, type Item } from './content';
import { samuiHour, isOpen } from './tid';
import { showMatches } from './matches';
import { DIMS } from './photos';
import { DIMS2 } from './photos-meny';
import { LOGO } from './logo';

/**
 * Den vanlige nettsiden: forside med cocktailen på biljardbordet hos Kira og bilder som henger i en lysslynge,
 * og én kort skjerm per del (meny, mat, pool, sport, arrangementer, finn oss).
 * Brukes på /all/, med ?plain og når WebGL mangler. Har egen HTML og eget stilark (vanlig.css),
 * så den interaktive utgaven ikke påvirkes. Alt innhold ligger i HTML-en hele tiden; skjermene byttes med #-adressen.
 */
const VIEWS = ['s2', 's3', 's1', 's4', 's6', 's8'];
const ALIAS: Record<string, string> = { s7: 's6', s5: 's6' };

export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.innerHTML = plainHTML(canTry3D);
  root.querySelectorAll<HTMLElement>('[data-matches]').forEach(showMatches);
  root.querySelectorAll<HTMLElement>('[data-starter]').forEach(el => (el.textContent = STARTERS[Math.floor(Math.random() * STARTERS.length)]));
  liveLine(root);
  views(root);
  menu(root);
  photos(root);
  neon(root);
}

/** Viser forsiden eller én skjerm, ut fra #-adressen. Tilbake-knappen i nettleseren virker som vanlig. */
function views(root: HTMLElement) {
  const route = (first: boolean) => {
    const h = location.hash.slice(1);
    const view = VIEWS.includes(h) ? h : ALIAS[h] ?? 'home';
    root.dataset.view = view;
    if (first && view === 'home') return;
    const target = ALIAS[h] ? document.getElementById(h) : null;
    if (target) target.scrollIntoView();
    else scrollTo(0, 0);
    const head = view === 'home' ? root.querySelector<HTMLElement>('h1') : root.querySelector<HTMLElement>(`#${view} h2`);
    if (!first) head?.focus({ preventScroll: true });
  };
  addEventListener('hashchange', () => route(false));
  route(true);
}

/** Menyen: på mobil er én gruppe åpen om gangen, på stor skjerm står alle åpne. */
function menu(root: HTMLElement) {
  const groups = [...root.querySelectorAll<HTMLDetailsElement>('details.v-grp')];
  const wide = matchMedia('(min-width: 900px)');
  const set = () => { if (wide.matches) groups.forEach(g => (g.open = true)); };
  wide.addEventListener('change', set);
  set();
  groups.forEach(g => g.addEventListener('toggle', () => {
    if (!g.open || wide.matches) return;
    groups.forEach(o => { if (o !== g) o.open = false; });
    const top = g.getBoundingClientRect().top;
    if (top < 0) scrollBy(0, top - 12);
  }));
}

/**
 * Neonskiltet lever som et gammelt skilt: det tennes med litt hakking når siden åpnes, og en gang iblant
 * dypper ett av rørene i lys et kort øyeblikk. Sjelden og svakt, og ikke i det hele tatt når brukeren har bedt om mindre bevegelse.
 */
function neon(root: HTMLElement) {
  const tubes = [...root.querySelectorAll<SVGElement>('.v-logo .n')];
  if (!tubes.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const tick = () => {
    if (!document.hidden && root.dataset.view === 'home' && scrollY < 300) {
      const t = tubes[Math.floor(Math.random() * tubes.length)];
      const kind = Math.random() < 0.3 ? 'v-buzz' : 'v-flick';
      t.classList.remove('v-flick', 'v-buzz');
      void t.getBoundingClientRect();
      t.classList.add(kind);
    }
    setTimeout(tick, 6000 + Math.random() * 10000);
  };
  setTimeout(tick, 5000 + Math.random() * 4000);
}

/** Trykk på et drinkbilde i menyen for å se det stort. */
function photos(root: HTMLElement) {
  const box = root.querySelector<HTMLDialogElement>('dialog.v-box');
  if (!box || !box.showModal) return;
  root.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pic]');
    if (b) {
      const img = b.querySelector('img')!;
      box.querySelector('img')!.src = img.src;
      box.querySelector('img')!.alt = img.alt;
      box.querySelector('p')!.textContent = b.dataset.pic!;
      box.showModal();
    } else if ((e.target as HTMLElement).closest('dialog.v-box')) box.close();
  });
}

/**
 * Kampen som går akkurat nå, rett under åpningstiden. Leses fra kamplista på sportsskjermen (som holder seg fersk selv),
 * så kampene bare hentes én gang. Skjult når ingen kamp er i gang.
 */
function liveLine(root: HTMLElement) {
  const el = root.querySelector<HTMLElement>('[data-live]'), src = root.querySelector<HTMLElement>('[data-matches]');
  if (!el || !src) return;
  const read = () => {
    const who = src.querySelector('.matches .live .who');
    el.hidden = !who;
    if (who) el.innerHTML = '<b>Live now</b> ' + who.innerHTML;
  };
  new MutationObserver(read).observe(src, { childList: true, subtree: true });
  read();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const base = () => import.meta.env.BASE_URL;

/** Et ekte bilde fra Kira. Alt-teksten sier bare det bildet viser. */
const ALT: Record<string, string> = {
  'bg-pool': 'A cocktail with passion fruit on the edge of the blue pool table at Kira, with the pool balls behind',
  'front-night': 'The front of Kira Bar & Restaurant at night, with the blue neon sign',
  'food-5': 'Several dishes on a set table at Kira',
  'food-1': 'A plate from the kitchen at Kira, with tomatoes, nuts and herbs',
  'food-2': 'A bowl of soup with prawns from the kitchen at Kira',
  'food-3': 'A seafood salad from the kitchen at Kira',
  'food-table': 'A table set with several dishes at Kira',
  'food-skewers': 'Grilled skewers with chicken and vegetables',
  'pool-game': 'A game of pool at Kira in the evening',
  'pool-drink': 'A cocktail standing on the edge of the pool table at Kira',
  'darts': 'The dartboard on the wall at Kira',
  'room-evening': 'Guests standing by the tables at Kira, with a TV on the wall',
  'room-tables': 'Guests at the tables at Kira in the evening',
  'room-full': 'A full room at Kira in the evening, with guests at the tables',
  'room-mural': 'Tables with green chairs in front of the jungle mural at Kira',
  'hero-wide': 'The terrace at Kira in the evening',
  'hero-tall': 'The terrace at Kira in the evening, with flowers, tables and the pool table',
  'd-gin-tonic': 'A gin and tonic with cucumber in front of gin bottles at Kira',
  'd-mojito': 'A passion fruit mojito with mint on the bar at Kira',
  'd-pornstar-martini': 'A Pornstar Martini with passion fruit on the bar at Kira',
  'd-amaretto-sour': 'An Amaretto Sour with white foam on the bar at Kira',
  'd-whiskey-sour': 'A Whiskey Sour over ice on the bar at Kira',
  'd-old-fashioned': 'An Old Fashioned next to a whisky bottle at Kira',
  'd-apple-martini': 'A green Apple Martini on the bar at Kira',
  'd-margarita': 'A Margarita with a salt rim, lime and chilli at Kira',
  'd-blue-hawaii': 'A turquoise cocktail in a pineapple glass at Kira',
  'd-kira-fire-garden': 'A Kira Fire Garden in a tall glass with lemongrass, on the bar at Kira',
  'd-sex-on-the-beach': 'A red Sex on the Beach with orange, on the edge of the pool table at Kira',
};
const OLD: Record<string, [string, number, number]> = { 'front-night': ['front-night.jpg', 900, 457], 'food-table': ['food-table.jpg', 675, 900], 'food-skewers': ['food-skewers.jpg', 675, 900] };
const pic = (name: string, eager = false) => {
  const o = OLD[name];
  const [w, h] = o ? [o[1], o[2]] : DIMS2[name] ?? DIMS[name];
  const src = o ? `${base()}img/${o[0]}` : `${base()}img/real/${name}.webp`;
  return `<img src="${src}" alt="${esc(ALT[name] ?? '').replace(/"/g, '&quot;')}" width="${w}" height="${h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
};
const out = (href: string, label: string, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${href}" target="_blank" rel="noopener">${label}</a>`;
const tel = (label = `Call ${INFO.phone}`, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${INFO.phoneHref}">${label}</a>`;

/** Bildet som hører til hver drink. Bildene i Kiras egen meny er nummerert, så koblingen er hentet derfra; resten har eieren sagt selv. */
const DRINK_PIC: Record<string, string> = {
  'Gin & Tonic': 'd-gin-tonic', 'Mojito': 'd-mojito', 'Pornstar Martini': 'd-pornstar-martini', 'Amaretto Sour': 'd-amaretto-sour',
  'Whiskey Sour': 'd-whiskey-sour', 'Old Fashioned': 'd-old-fashioned', 'Apple Martini': 'd-apple-martini', 'Margarita': 'd-margarita',
  'Blue Hawaii': 'd-blue-hawaii', 'Kira Fire Garden': 'd-kira-fire-garden', 'Sex on the Beach': 'd-sex-on-the-beach',
};

const item = (i: Item, tag = true) => {
  const p = DRINK_PIC[i.name];
  return `<li>${p ? `<button class="v-pic" type="button" data-pic="${esc(i.name)}" aria-label="See the photo of ${esc(i.name)}">${pic(p)}</button>` : ''}<span>${esc(i.name)}${tag && i.pick ? ' <em>Favourite</em>' : ''}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span><b>${i.p ?? ''}</b></li>`;
};
const group = (g: Group) => `
        <details class="v-grp">
          <summary><span>${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</span><i>${g.items.length}</i></summary>
          <ul class="v-items">${g.items.map(i => item(i)).join('')}</ul>
        </details>`;

const NAV: [string, string, string][] = [['s2', 'Cocktails', 'd-mojito'], ['s3', 'Food', 'food-5'], ['s1', 'Pool', 'pool-game'], ['s4', 'Sport', 'room-evening'], ['s6', 'Events', 'room-full'], ['s8', 'Find us', 'front-night']];
/** Lysslynga bildene henger i: en bue med små lyspærer. */
const garland = `<svg class="v-line" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 Q50 50 100 0" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><i class="v-bulb" style="left:3%;top:2px"></i><i class="v-bulb" style="left:33.3%;top:21px"></i><i class="v-bulb" style="left:66.7%;top:21px"></i><i class="v-bulb" style="left:97%;top:2px"></i>`;
const lantern = ([id, label, p]: [string, string, string], n: number) =>
  `<a class="v-lan v-l${n % 3}" href="#${id}" style="--s:${[40, 78, 26, 54, 22, 62][n]}px;--r:${[2, -2, 1.5, -1.5, 1, -2][n]}deg;--d:${n * -0.7}s"><span>${pic(p, n < 3)}</span><b>${label}</b></a>`;
const row = (from: number) => `<div class="v-row">${garland}${NAV.slice(from, from + 3).map((x, i) => lantern(x, from + i)).join('')}</div>`;

/** Toppen på hver skjerm: bakgrunnsbildet, tilbake-lenken og ett til tre bilder som henger i slynga. */
const cap = (pics: string[]) => `
      <div class="v-cap">
        <div class="v-wall">${pic('bg-pool')}</div>
        <a class="v-back" href="#top">Back</a>
        <div class="v-row v-hang">${garland}${pics.map((p, n) => `<span class="v-lan v-l${n % 3}" style="--s:${[30, 70, 44][n]}px;--r:${[-2, 1.5, -1][n]}deg;--d:${n * -0.9}s"><span>${pic(p)}</span></span>`).join('')}</div>
      </div>`;
const tabs = (on: string) => `<nav class="v-tabs" aria-label="Sections">${NAV.map(([id, label]) => `<a href="#${id}"${id === on ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;

/** Innholdet på den vanlige siden. Brukes også av scripts/prerender.mjs for å lage /all/ med ferdig tekst. */
export function plainHTML(canTry3D: boolean) {
  const open = isOpen(samuiHour());
  const favourites = MENU.slice(0, 2).flatMap(g => g.items.filter(i => i.pick));
  return `
    <a class="p-skip" href="#nav">Skip to content</a>
    <div class="v-home" id="top">
      <div class="v-wall"><picture><source media="(min-width: 900px)" srcset="${base()}img/real/bg-pool-wide.webp" width="${DIMS2['bg-pool-wide'][0]}" height="${DIMS2['bg-pool-wide'][1]}">${pic('bg-pool', true)}</picture></div>
      <header class="v-head">
        <h1 class="v-sign" tabindex="-1"><span class="v-sr">Kira Bar &amp; Restaurant</span>${LOGO.replace('role="img" aria-label="Kira Bar &amp; Restaurant"', 'aria-hidden="true"')}</h1>
        <p class="v-place">Bophut, Koh Samui</p>
        <p class="v-now"><b class="${open ? 'open' : 'closed'}" data-open>${open ? 'Open now until 02:00' : 'Opens at 14:00, Pim is asleep'}</b></p>
        <p class="v-live" data-live hidden></p>
        <p class="v-do">${tel(`Call ${INFO.phone}`, 'v-btn')}${out(INFO.maps, 'Map', 'v-btn ghost')}${out(INFO.messenger, 'Message Pim', 'v-btn ghost')}</p>
      </header>
      <nav class="v-lanterns" id="nav" aria-label="Sections">${row(0)}${row(3)}</nav>
      <div class="v-about">
        <p class="v-big">A local sports bar for family and friends, where visitors and people who live here sit at the same bar.</p>
        <p>${INFO.address.slice(0, 2).map(esc).join(', ')}.<br>Open ${INFO.hours}.</p>
        ${canTry3D ? '<p><a class="v-3d" href="/">Try the interactive version: walk in and play pool in 3D</a></p>' : ''}
      </div>
    </div>

    <section id="s2" class="v-screen">${cap(['d-mojito', 'd-kira-fire-garden', 'd-apple-martini'])}
      <div class="v-sheet">${tabs('s2')}
        <h2 tabindex="-1">Cocktails</h2>
        <p class="v-lead">Made by hand with Thai ingredients like lemongrass, chilli, fresh lime and passion fruit.</p>
        <div class="v-menu">
          <section class="v-fav">
            <h3>House favourites</h3>
            <ul class="v-items">${favourites.map(i => item(i, false)).join('')}</ul>
          </section>
          <section class="v-all">
            <h3>The whole menu</h3>
            <p class="v-note">Prices in Thai baht. Tap a photo to see the drink.</p>
            <div class="v-grps">${MENU.map(group).join('')}</div>
          </section>
        </div>
      </div>
    </section>

    <section id="s3" class="v-screen">${cap(['food-5', 'food-2', 'food-3'])}
      <div class="v-sheet">${tabs('s3')}
        <h2 tabindex="-1">Food</h2>
        <p class="v-lead">Pim does the cooking herself. Food is mostly served in the daytime.</p>
        <p>There is no food menu online yet. <b>Ask Pim what she is cooking today.</b></p>
        <p class="v-do">${tel('Call Pim', 'v-btn')}${out(INFO.messenger, 'Message Pim', 'v-btn ghost')}</p>
        <div class="v-pics">${pic('food-5')}${pic('food-2')}${pic('food-1')}${pic('food-3')}${pic('food-table')}${pic('food-skewers')}</div>
        <p class="v-note">Before Samui, Pim worked in and ran restaurants in Oslo, with food from many different countries.</p>
      </div>
    </section>

    <section id="s1" class="v-screen">${cap(['pool-game', 'pool-drink', 'darts'])}
      <div class="v-sheet">${tabs('s1')}
        <h2 tabindex="-1">Pim &amp; pool</h2>
        <p class="v-lead">Pim runs Kira. When the bar is quiet she will ask if you want a game of pool.</p>
        <p>Say yes. She looks sweet and innocent, but she will most likely beat you.</p>
        <ul class="v-list">
          <li>Pool table on the terrace</li>
          <li>Dartboard on the wall</li>
          <li>Beat Pim and you can brag about it forever</li>
        </ul>
        <div class="v-pics">${pic('pool-game')}${pic('pool-drink')}${pic('darts')}</div>
      </div>
    </section>

    <section id="s4" class="v-screen">${cap(['room-evening', 'room-tables', 'hero-wide'])}
      <div class="v-sheet">${tabs('s4')}
        <h2 tabindex="-1">Sport</h2>
        <p class="v-lead">Today's big matches. Ask Pim to put yours on.</p>
        <div data-matches></div>
        <p>Want a match that is not on the list? Tell Pim.</p>
        <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}</p>
        <p class="v-note">Pool and darts for half-time. Family and friends welcome.</p>
      </div>
    </section>

    <section id="s6" class="v-screen">${cap(['room-full', 'room-tables', 'room-mural'])}
      <div class="v-sheet">${tabs('s6')}
        <h2 tabindex="-1">Events</h2>
        <div class="v-cards">
          <section>
            <h3>Birthdays</h3>
            <p>You can celebrate your birthday at Kira. Tell Pim the date and how many of you are coming.</p>
            <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}</p>
          </section>
          <section>
            <h3 id="s7">Quiz &amp; karaoke</h3>
            <p>Quiz nights and karaoke nights. The days change, so check Facebook or ask Pim what is on this week.</p>
            <p class="v-do">${out(INFO.facebook, 'Facebook', 'v-btn ghost')}</p>
          </section>
          <section>
            <h3 id="s5">Conversations</h3>
            <p>Kira is the place for the unusual conversations you didn't know you needed.</p>
            <p class="v-q"><small>Try this one at the bar</small> <span data-starter>${STARTERS[0]}</span></p>
          </section>
        </div>
      </div>
    </section>

    <section id="s8" class="v-screen">${cap(['front-night', 'hero-wide', 'hero-tall'])}
      <div class="v-sheet">${tabs('s8')}
        <h2 tabindex="-1">Find us</h2>
        <p class="v-lead">Main Road in Bophut. Look for the blue neon sign.</p>
        <div class="v-front">${pic('front-night')}</div>
        <address>${INFO.address.map(esc).join('<br>')}</address>
        <p><b>Open ${INFO.hours}</b><br><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
        <p class="v-do">${out(INFO.maps, 'Open in Google Maps', 'v-btn')}${tel('Call', 'v-btn ghost')}${out(INFO.facebook, 'Facebook', 'v-btn ghost')}</p>
        <p class="v-note">Outdoor seating. Kids are welcome.</p>
      </div>
    </section>

    <footer class="v-foot">
      <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Open ${INFO.hours}</p>
      <p><button data-install hidden>Get the Kira app</button></p>
      <p class="v-note">Weather on this site: MET Norway. Music: Bossa In my Heart by SergeQuadrado (Pixabay). <a href="${base()}licenses.txt">Credits</a></p>
      <p class="v-note">No cookies, no tracking. Your games against Pim are only saved on your own phone.</p>
    </footer>
    <nav class="v-bar" aria-label="Contact">${tel('Call')}${out(INFO.maps, 'Map')}${out(INFO.messenger, 'Message')}</nav>
    <dialog class="v-box" aria-label="Photo"><img alt=""><p></p><button type="button">Close</button></dialog>`;
}
