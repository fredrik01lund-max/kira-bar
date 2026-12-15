import { INFO, MENU, STARTERS, type Group, type Item } from './content';
import { samuiHour, isOpen } from './tid';
import { DIMS } from './photos';
import { DIMS2 } from './photos-meny';
import { LOGO } from './logo';
import { streetPath } from './entrance';

// All HTML til den vanlige nettsiden. Egen fil, så /all/ (som har HTML-en ferdig) slipper å laste menyen og logoen én gang til som skript.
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
  'sport-shot': 'A guest lining up a shot at the pool table at Kira, with the dragon mural behind',
  'sport-group': 'Guests and Pim gathered around the pool table at Kira, holding trays of shots',
  'ev-birthday': 'A guest in a white party dress at Kira, with pink balloons and a Happy Birthday banner',
  'ev-halloween': 'Guests in Halloween costumes by the pool table at Kira',
  'ev-match': 'Guests in football shirts watching a match on the big screen at Kira',
  'ev-songkran': 'Songkran outside Kira on Main Road, with buckets, water pistols and powder',
  'ev-halloween-dance': 'Guests in costumes dancing in front of the dragon mural at Kira',
  'ev-games': 'Guests playing chess at the tables in front of the bar at Kira',
  'sport-dart': 'The dartboard at Kira under a lamp, with paper fans on the wall',
  'sport-backgammon': 'A wooden backgammon board with dice on a table at Kira',
  'sport-chess': 'A chess board and a four in a row game on a table, the pool table and a TV with sport behind',
};
/** Bilder som ikke kommer fra bildeskriptene: bredde og høyde. */
const EXTRA: Record<string, [number, number]> = { 'sport-shot': [1600, 1200], 'sport-group': [1600, 1200], 'sport-dart': [900, 1200], 'ev-birthday': [647, 1400], 'ev-halloween': [1050, 1400], 'ev-match': [1400, 1050], 'ev-songkran': [1400, 1050], 'ev-halloween-dance': [1050, 1400], 'ev-games': [1400, 1050], 'sport-backgammon': [1200, 900], 'sport-chess': [1200, 900] };
/** Festsnora på Events: bilder fra kvelder hos Kira som henger på en lysslynge og kan sveipes sidelengs. */
const PARTY: [string, string][] = [['ev-birthday', 'Birthday'], ['ev-halloween', 'Halloween'], ['ev-match', 'Match night'], ['ev-songkran', 'Songkran on Main Road'], ['ev-halloween-dance', 'Dancing on Halloween'], ['ev-games', 'Chess at the bar']];
const party = () => `<ul class="v-party" aria-label="Photos from nights at Kira">${PARTY.map(([n, t], i) =>
  `<li style="--r:${[-3, 2.5, -1.5, 3, -2.5, 2][i]}deg;--d:${i * -0.9}s"><button class="v-snap" type="button" data-pic="${t}" data-full="${full(n)}" aria-label="See the photo: ${t}">${pic(n)}<span>${t}</span></button></li>`).join('')}</ul>`;
/** Et bilde festet på oppslagstavla, med nål og en kort tekst skrevet på papiret. */
const pin = (name: string, text: string, cls: string) =>
  `<button class="v-pin ${cls}" type="button" data-pic="${text}" data-full="${full(name)}" aria-label="See the photo: ${text}">${pic(name)}<span>${text}</span></button>`;
const OLD: Record<string, [string, number, number]> = { 'front-night': ['front-night.jpg', 900, 457], 'food-table': ['food-table.jpg', 675, 900], 'food-skewers': ['food-skewers.jpg', 675, 900] };
export const full = (name: string) => (OLD[name] ? `${base()}img/${OLD[name][0]}` : `${base()}img/real/${name}.webp`);
/**
 * small: de runde bildene er små på skjermen, så de får en egen liten, kvadratisk utgave (scripts/smaabilder.mjs) i stedet for hele bildet.
 * load: 'first' = bakgrunnen, hentes først; 'now' = synlig med en gang; ellers hentes bildet når det nærmer seg skjermen.
 */
export const pic = (name: string, load: 'first' | 'now' | 'lazy' = 'lazy', small: 0 | 176 | 300 = 0) => {
  const o = OLD[name];
  const [w, h] = small ? [small, small] : o ? [o[1], o[2]] : DIMS2[name] ?? DIMS[name] ?? EXTRA[name];
  const src = small ? `${base()}img/thumb/${name}-${small}.webp` : full(name);
  return `<img src="${src}" alt="${esc(ALT[name] ?? '').replace(/"/g, '&quot;')}" width="${w}" height="${h}"${load === 'first' ? ' fetchpriority="high"' : load === 'now' ? '' : ' loading="lazy"'} decoding="async">`;
};
export const out = (href: string, label: string, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${href}" target="_blank" rel="noopener">${label}</a>`;
const tel = (label = `Call ${INFO.phone}`, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${INFO.phoneHref}">${label}</a>`;

/** Bildet som hører til hver drink. Bildene i Kiras egen meny er nummerert, så koblingen er hentet derfra; resten har eieren sagt selv. */
const DRINK_PIC: Record<string, string> = {
  'Gin & Tonic': 'd-gin-tonic', 'Mojito': 'd-mojito', 'Pornstar Martini': 'd-pornstar-martini', 'Amaretto Sour': 'd-amaretto-sour',
  'Whiskey Sour': 'd-whiskey-sour', 'Old Fashioned': 'd-old-fashioned', 'Apple Martini': 'd-apple-martini', 'Margarita': 'd-margarita',
  'Blue Hawaii': 'd-blue-hawaii', 'Kira Fire Garden': 'd-kira-fire-garden', 'Sex on the Beach': 'd-sex-on-the-beach',
};

const item = (i: Item, tag = true) => {
  const p = DRINK_PIC[i.name];
  return `<li>${p ? `<button class="v-pic" type="button" data-pic="${esc(i.name)}" data-full="${full(p)}" aria-label="See the photo of ${esc(i.name)}">${pic(p, 'lazy', 176)}</button>` : ''}<span>${esc(i.name)}${tag && i.pick ? ' <em>Favourite</em>' : ''}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span><b>${i.p ?? ''}</b></li>`;
};
/** Et drinkkort: stort bilde, navn og pris. Hele kortet viser bildet i stort når man trykker. */
const card = (i: Item) => {
  const p = DRINK_PIC[i.name];
  return `<li><button class="v-card" type="button" data-pic="${esc(i.name)}" data-full="${full(p)}" aria-label="See the photo of ${esc(i.name)}, ${i.p} baht">${pic(p)}<span><b>${esc(i.name)}</b><i>${i.p ?? ''}</i></span>${i.note ? `<small>${esc(i.note)}</small>` : ''}</button></li>`;
};
const group = (g: Group) => `
        <details class="v-grp">
          <summary><span>${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</span><i>${g.items.length}</i></summary>
          <ul class="v-items">${g.items.map(i => item(i)).join('')}</ul>
        </details>`;

const NAV: [string, string, string][] = [['s2', 'Drinks', 'd-mojito'], ['s3', 'Food', 'food-5'], ['s1', 'Pool', 'pool-game'], ['s4', 'Sport', 'room-evening'], ['s6', 'Events', 'room-full'], ['s8', 'Find us', 'front-night']];
/** Lysslynga bildene henger i: en bue med små lyspærer. */
const garland = `<svg class="v-line" viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 Q50 50 100 0" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><i class="v-bulb" style="left:3%;top:2px"></i><i class="v-bulb" style="left:33.3%;top:21px"></i><i class="v-bulb" style="left:66.7%;top:21px"></i><i class="v-bulb" style="left:97%;top:2px"></i>`;
const lantern = ([id, label, p]: [string, string, string], n: number, names?: Record<string, string>) =>
  `<a class="v-lan v-l${n % 3}" href="#${id}" style="--s:${[40, 78, 26, 54, 22, 62][n]}px;--r:${[2, -2, 1.5, -1.5, 1, -2][n]}deg;--d:${n * -0.7}s"><span>${pic(p, n < 3 ? 'now' : 'lazy', 300).replace('-300.webp', '-kule-300.webp')}</span><b>${names?.[id] ?? label}</b></a>` // kulebildet, se scripts/kulebilder.mjs;
const row = (from: number, names?: Record<string, string>) => `<div class="v-row">${garland}${NAV.slice(from, from + 3).map((x, i) => lantern(x, from + i, names)).join('')}</div>`;
/** Kulene med lysslynga på forsiden. names: andre navn på kulene (den kinesiske siden). */
export const lanterns = (label: string, names?: Record<string, string>) => `<nav class="v-lanterns v-kuler" id="nav" tabindex="-1" aria-label="${label}">${row(0, names)}${row(3, names)}</nav>`;

/** Toppen på hver skjerm: ett stort, ekte bilde fra akkurat den delen av Kira, og tilbake-lenken. Bildet hentes først når skjermen åpnes. */
const cap = (hero: string, pos = '50% 50%', cls = '') => `
      <div class="v-cap${cls ? ' ' + cls : ''}">
        <div class="v-wall" style="--pos:${pos}">${pic(hero)}</div>
        <a class="v-back" href="#top">Back</a>
      </div>`;
const tabs = (on: string) => `<nav class="v-tabs" aria-label="Sections">${NAV.map(([id, label]) => `<a href="#${id}"${id === on ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;

export const homePhoto = () => `<picture><source media="(min-width: 900px)" srcset="${base()}img/real/bg-pool-wide.webp" width="${DIMS2['bg-pool-wide'][0]}" height="${DIMS2['bg-pool-wide'][1]}">${pic('bg-pool', 'first')}</picture>`;

/** Innholdet på den vanlige siden. scripts/prerender.mjs legger det ferdig i /all/; i nettleseren bygges det bare når siden ikke er laget på forhånd (?plain, eller uten WebGL). */
export function plainHTML(canTry3D: boolean) {
  const open = isOpen(samuiHour());
  const favourites = MENU.slice(0, 2).flatMap(g => g.items.filter(i => i.pick));
  return `
    <a class="p-skip" href="#nav">Skip to content</a>
    ${canTry3D ? `<a class="v-to3d v-inner-link" href="${streetPath}">Experience Kira</a>` : ''}
    <div class="v-home" id="top">
      <div class="v-wall">${homePhoto()}</div>
      <header class="v-head">
        <h1 class="v-sign" tabindex="-1"><span class="v-sr">Kira Bar &amp; Restaurant</span>${LOGO.replace('role="img" aria-label="Kira Bar &amp; Restaurant"', 'aria-hidden="true"')}</h1>
        <p class="v-place">Bophut, Koh Samui</p>
        <p class="v-now"><b class="${open ? 'open' : 'closed'}" data-open>${open ? 'Open now until 02:00' : 'Opens at 14:00, Pim is asleep'}</b></p>
        <p class="v-live" data-live hidden></p>
        <p class="v-do">${tel(`Call ${INFO.phone}`, 'v-btn')}${out(INFO.maps, 'Map', 'v-btn ghost')}${out(INFO.messenger, 'Message Pim', 'v-btn ghost')}</p>
        ${canTry3D ? `<a class="v-to3d" href="${streetPath}">Experience Kira<small>3D bar and games</small></a>` : ''}
      </header>
      ${lanterns('Sections')}
      <div class="v-about">
        <p class="v-big">A local sports bar for family and friends, where visitors and people who live here sit at the same bar.</p>
        <p>Sports bar and cocktail bar with a pool table, darts, karaoke and quiz nights, and live football.<br>${INFO.address.slice(0, 2).map(esc).join(', ')}.<br>Open ${INFO.hours}.</p>
        ${canTry3D ? `<p><a class="v-3d" href="${streetPath}">Try the interactive version: walk in and play pool in 3D</a></p>` : ''}
      </div>
    </div>

    <section id="s2" class="v-screen">${cap('d-mojito', '50% 45%')}
      <div class="v-sheet">${tabs('s2')}
        <h2 tabindex="-1">Cocktails</h2>
        <p class="v-lead">Handmade cocktails in Bophut, with Thai ingredients like lemongrass, chilli, fresh lime and passion fruit.</p>
        <div class="v-menu">
          <section class="v-fav">
            <h3>House favourites</h3>
            <ul class="v-cardrow" aria-label="House favourites with photos">${favourites.filter(i => DRINK_PIC[i.name]).map(card).join('')}</ul>
            <ul class="v-items">${favourites.filter(i => !DRINK_PIC[i.name]).map(i => item(i, false)).join('')}</ul>
          </section>
          <section class="v-all">
            <h3>The whole menu</h3>
            <p class="v-note">Prices in Thai baht. Tap a photo to see the drink.</p>
            <div class="v-grps">${MENU.map(group).join('')}</div>
          </section>
        </div>
      </div>
    </section>

    <section id="s3" class="v-screen">${cap('food-5', '50% 55%')}
      <div class="v-sheet">${tabs('s3')}
        <h2 tabindex="-1">Food</h2>
        <p class="v-lead">Pim does the cooking herself. Food is mostly served in the daytime.</p>
        <p>There is no food menu online yet. <b>Ask Pim what she is cooking today.</b></p>
        <p class="v-do">${tel('Call Pim', 'v-btn')}${out(INFO.messenger, 'Message Pim', 'v-btn ghost')}</p>
        <div class="v-pics">${pic('food-2')}${pic('food-1')}${pic('food-3')}${pic('food-table')}${pic('food-skewers')}</div>
        <p class="v-note">Before Samui, Pim worked in and ran restaurants in Oslo, with food from many different countries.</p>
      </div>
    </section>

    <section id="s1" class="v-screen">${cap('pool-game', '50% 45%')}
      <div class="v-sheet">${tabs('s1')}
        <h2 tabindex="-1">Pool table &amp; darts</h2>
        <p class="v-lead">Pim runs Kira. When the bar is quiet she will ask if you want a game of pool.</p>
        <p>Say yes. She looks sweet and innocent, but she will most likely beat you.</p>
        <ul class="v-list">
          <li>Pool table on the terrace</li>
          <li>Dartboard on the wall</li>
          <li>Beat Pim and you can brag about it forever</li>
        </ul>
        <div class="v-pics v-two">${pic('pool-drink')}${pic('darts')}</div>
      </div>
    </section>

    <section id="s4" class="v-screen">${cap('sport-shot', '72% 55%', 'v-kb')}
      <div class="v-sheet">${tabs('s4')}
        <h2 tabindex="-1">Sport</h2>
        <p class="v-lead">Today's big matches. Ask Pim to put yours on.</p>
        <div data-matches></div>
        <p><a class="v-3d" href="/football/">All the big matches this week</a></p>
        <p>Watch the Premier League, Champions League and other football on the TV at Kira in Bophut. Want a match that is not on the list? Tell Pim.</p>
        <figure class="v-hung">
          <div class="v-row v-hung-line">${garland}</div>
          <button class="v-print" type="button" data-pic="Pool night at Kira" data-full="${full('sport-group')}" aria-label="See the photo from a pool night at Kira">${pic('sport-group')}</button>
        </figure>
        <div class="v-pinboard">${pin('sport-dart', 'Darts', 'p-dart')}${pin('sport-backgammon', 'Backgammon', 'p-bg')}${pin('sport-chess', 'Chess and four in a row', 'p-chess')}</div>
        <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}</p>
        <p class="v-note">Pool, darts and board games for half-time. Family and friends welcome.</p>
      </div>
    </section>

    <section id="s6" class="v-screen">${cap('room-full', '50% 50%')}
      <div class="v-sheet">${tabs('s6')}
        <h2 tabindex="-1">Events</h2>
        ${party()}
        <div class="v-cards">
          <section>
            <h3>Birthdays</h3>
            <p>You can celebrate your birthday at Kira. Tell Pim the date and how many of you are coming.</p>
            <p class="v-do">${out(INFO.messenger, 'Message Pim', 'v-btn')}${tel('Call Pim', 'v-btn ghost')}</p>
          </section>
          <section>
            <h3 id="s7" tabindex="-1">Karaoke &amp; quiz nights</h3>
            <p>Karaoke nights and quiz nights at Kira in Bophut. The days change, so check Facebook or ask Pim what is on this week.</p>
            <p class="v-do">${out(INFO.facebook, 'Facebook', 'v-btn ghost')}</p>
          </section>
          <section>
            <h3 id="s5" tabindex="-1">Conversations</h3>
            <p>Kira is the place for the unusual conversations you didn't know you needed.</p>
            <p class="v-q"><small>Try this one at the bar</small> <span data-starter="${STARTERS.map(esc).join('|').replace(/"/g, '&quot;')}">${esc(STARTERS[0])}</span></p>
          </section>
        </div>
      </div>
    </section>

    <section id="s8" class="v-screen">${cap('hero-tall', '50% 55%')}
      <div class="v-sheet">${tabs('s8')}
        <h2 tabindex="-1">Find us</h2>
        <p class="v-lead">Main Road in Bophut. Look for the blue neon sign.</p>
        <div class="v-front">${pic('front-night')}</div>
        <address>${INFO.address.map(esc).join('<br>')}</address>
        <p><b>Open ${INFO.hours}</b><br><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
        <p class="v-do">${out(INFO.maps, 'Open in Google Maps', 'v-btn')}${tel('Call', 'v-btn ghost')}${out(INFO.facebook, 'Facebook', 'v-btn ghost')}</p>
        <p class="v-note">Outdoor seating. Kids are welcome.</p>
        <section class="v-review">
          <h3>Been to Kira?</h3>
          <p>A short review helps other travellers find us.</p>
          <p class="v-do">${out(INFO.reviewGoogle, 'Review on Google', 'v-btn ghost')}${out(INFO.reviewTrip, 'Review on Tripadvisor', 'v-btn ghost')}</p>
        </section>
      </div>
    </section>

    <footer class="v-foot">
      <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Open ${INFO.hours}</p>
      <p>${out(INFO.tripadvisor, 'Kira on Tripadvisor')} ${out(INFO.maps, 'Kira on Google Maps')} <a href="/football/">Football this week</a> <a href="/zh/" lang="zh-Hans" hreflang="zh-Hans">中文</a></p>
      <p><button data-install hidden>Get the Kira app</button></p>
      <p class="v-note">Weather on this site: MET Norway. Music: Bossa In my Heart by SergeQuadrado (Pixabay). <span class="v-credits"><a href="${base()}licenses.txt">Credits</a> <a href="/privacy/">Privacy</a></span></p>
      <p class="v-note">No cookies, no tracking. Your games against Pim are only saved on your own phone.</p>
    </footer>
    <nav class="v-bar" aria-label="Contact">${tel('Call')}${out(INFO.maps, 'Map')}${out(INFO.messenger, 'Message')}</nav>
    <dialog class="v-box" aria-label="Photo"><img alt=""><p></p><button type="button">Close</button></dialog>`;
}
