import './vanlig.css';
import { INFO, MENU, STARTERS, type Group } from './content';
import { samuiHour, isOpen } from './tid';
import { showMatches } from './matches';
import { DIMS } from './photos';

/**
 * Den vanlige nettsiden: alt innhold på én rullbar side, bygget rundt ekte bilder fra Kira.
 * Brukes på /all/, med ?plain og når WebGL mangler. Har egen HTML og eget stilark (vanlig.css),
 * så den interaktive utgaven ikke påvirkes. Tekstene er de samme som i panels.ts.
 */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.innerHTML = plainHTML(canTry3D);
  root.querySelectorAll<HTMLElement>('[data-matches]').forEach(showMatches);
  root.querySelectorAll<HTMLElement>('[data-starter]').forEach(el => (el.textContent = STARTERS[Math.floor(Math.random() * STARTERS.length)]));
  liveLine(root);
  motion(root);
}

/**
 * Kampen som går akkurat nå, rett under åpningstiden. Leses fra kamplista lenger ned (som holder seg fersk selv),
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

/** Rolig bevegelse: bilder og tekstfelt glir inn når de kommer til syne, og overskriftene flytter seg litt over bildet. */
function motion(root: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  root.classList.add('k-js');
  const io = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('k-on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  root.querySelectorAll('.k-main, .k-panel, .k-extra img, .k-caps figure, .k-strip').forEach(el => io.observe(el));
  const heads = [...root.querySelectorAll<HTMLElement>('.k-sec > h2')];
  let wait = false;
  const shift = () => {
    wait = false;
    for (const h of heads) {
      const r = h.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      h.style.setProperty('--k-shift', ((r.top - innerHeight * 0.45) * 0.09).toFixed(1) + 'px');
    }
  };
  addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(shift); } }, { passive: true });
  shift();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const base = () => import.meta.env.BASE_URL;

/** Et ekte bilde fra Kira (public/img/real). Alt-teksten sier bare det bildet viser. */
const real = (name: string, alt: string, cls = '', eager = false) => {
  const [w, h] = DIMS[name];
  return `<img${cls ? ` class="${cls}"` : ''} src="${base()}img/real/${name}.webp" alt="${alt}" width="${w}" height="${h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
};
/** De eldre bildene i public/img, med bildetekst. */
const old = (file: string, alt: string, cap: string, w: number, h: number) =>
  `<figure><img src="${base()}img/${file}" alt="${alt}" width="${w}" height="${h}" loading="lazy" decoding="async"><figcaption>${cap}</figcaption></figure>`;
const out = (href: string, label: string, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${href}" target="_blank" rel="noopener">${label}</a>`;
const tel = (label = `Call ${INFO.phone}`) => `<a href="${INFO.phoneHref}">${label}</a>`;

/** Drikkemenyen satt som et trykt menykort: overskrift, tynne linjer, prisen til høyre. */
const card = (g: Group) => `
      <section class="k-grp">
        <h3>${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</h3>
        <ul>${g.items.map(i => `<li><span>${esc(i.name)}${i.pick ? ' <em>House favourite</em>' : ''}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span><b>${i.p ?? ''}</b></li>`).join('')}</ul>
      </section>`;

/** Innholdet på den vanlige siden. Brukes også av scripts/prerender.mjs for å lage /all/ med ferdig tekst. */
export function plainHTML(canTry3D: boolean) {
  const open = isOpen(samuiHour());
  return `
    <a class="p-skip" href="#s2">Skip to content</a>
    <header class="k-top">
      <a class="k-mark" href="#top">Kira Bar <span>&amp; Restaurant</span></a>
      <nav aria-label="Sections">
        <a href="#s2">Cocktails</a><a href="#s3">Food</a><a href="#s1">Pool</a><a href="#s4">Sport</a><a href="#s6">Events</a><a href="#s8">Find us</a>
      </nav>
      <a class="k-tel" href="${INFO.phoneHref}">${INFO.phone}</a>
    </header>

    <section class="k-hero" id="top">
      <picture>
        <source media="(min-width: 760px)" srcset="${base()}img/real/hero-wide.webp" width="${DIMS['hero-wide'][0]}" height="${DIMS['hero-wide'][1]}">
        ${real('hero-tall', 'The terrace at Kira in the evening, with flowers, tables and the pool table', '', true)}
      </picture>
      <div class="k-hero-txt">
        <p class="k-place">Bophut, Koh Samui</p>
        <h1>Kira Bar <span>&amp; Restaurant</span></h1>
        <p class="k-tag">Pool, cocktails and sport. Pim will most likely beat you at the first one.</p>
        <p class="k-now"><b class="${open ? 'open' : 'closed'}" data-open>${open ? 'Open now until 02:00' : 'Opens at 14:00, Pim is asleep'}</b> Open ${INFO.hours}</p>
        <p class="k-live" data-live hidden></p>
        <p class="k-do">${out(INFO.maps, 'Find us on Google Maps', 'k-btn')} ${tel()}</p>
      </div>
    </section>

    <section class="k-sec k-intro">
      <figure class="k-main">${real('room-mural', 'Tables with green chairs in front of the jungle mural at Kira')}</figure>
      <div class="k-panel">
        <p class="k-big">A local sports bar for family and friends, where visitors and people who live here sit at the same bar.</p>
        <ul class="k-facts">
          <li>Pool table and darts</li>
          <li>Cocktails made by hand</li>
          <li>Food from Pim's kitchen</li>
          <li>Sport on the screens</li>
        </ul>
      </div>
      <div class="k-extra">${real('room-evening', 'Guests standing by the tables at Kira, under paper umbrellas in the ceiling')}</div>
    </section>

    <section id="s2" class="k-sec k-tall k-drinks">
      <h2>Cocktails</h2>
      <figure class="k-main">${real('drink-passion', 'A yellow cocktail with passion fruit and mint on the bar at Kira')}</figure>
      <div class="k-panel">
        <p class="k-sub">Thai ingredients, mixed when you order</p>
        <p class="k-big">Cocktails made by hand with Thai ingredients like lemongrass, chilli, fresh lime and passion fruit.</p>
      </div>
      <div class="k-extra">
        ${real('drink-green', 'A green cocktail in a martini glass on the bar at Kira')}
        ${real('drink-sour', 'A cocktail with white foam in a stemmed glass at Kira')}
        ${real('drink-gin', 'A drink over ice in front of gin bottles at Kira')}
        ${real('drink-orange', 'A cocktail with orange peel on the bar at Kira')}
      </div>
      <div class="k-menu">
        <p class="k-note">Prices in Thai baht.</p>
        <div class="k-cols">${MENU.map(card).join('')}</div>
      </div>
    </section>

    <section id="s3" class="k-sec k-flip k-food">
      <h2>Food</h2>
      <figure class="k-main">${real('food-5', 'Several dishes on a set table at Kira')}</figure>
      <div class="k-panel">
        <p class="k-big">Pim does the cooking herself.</p>
        <p>She has worked in and run restaurants in Oslo, with food from many different countries. At Kira, food is mostly served in the daytime.</p>
        <p>There is no food menu online yet. <b>Ask Pim what she is cooking today.</b></p>
        <p class="k-links">${tel()}</p>
      </div>
      <div class="k-extra">
        ${real('food-2', 'A bowl of soup with prawns from the kitchen at Kira')}
        ${real('food-1', 'A plate from the kitchen at Kira, with tomatoes, nuts and herbs')}
        ${real('food-3', 'A seafood salad from the kitchen at Kira')}
      </div>
      <div class="k-caps">
        ${old('food-table.jpg', 'A table set with several dishes at Kira', "From Pim's kitchen.", 675, 900)}
        ${old('food-skewers.jpg', 'Grilled skewers with chicken and vegetables', 'Fresh off the grill.', 675, 900)}
      </div>
    </section>

    <section id="s1" class="k-sec k-pool">
      <h2>Pim &amp; pool</h2>
      <figure class="k-main">${real('pool-game', 'A game of pool at Kira in the evening, seen across the second table')}</figure>
      <div class="k-panel">
        <p class="k-big">Pim runs Kira. She mixes the cocktails and cooks the food, and when the bar is quiet she will ask if you want a game of pool.</p>
        <p>Say yes. She looks sweet and innocent, but she will most likely beat you.</p>
        <ul class="k-list">
          <li>Pool table on the terrace</li>
          <li>Dartboard on the wall</li>
          <li>Beat Pim and you can brag about it forever</li>
        </ul>
        <p class="k-note">Before Samui, Pim worked in and ran restaurants in Oslo, Norway.</p>
      </div>
      <div class="k-extra">
        ${real('pool-drink', 'A cocktail standing on the edge of the pool table at Kira')}
        ${real('darts', 'The dartboard on the wall at Kira')}
      </div>
    </section>

    <div class="k-strip" tabindex="0" aria-label="Photos from Kira">
      ${real('hero-wide', 'The terrace at Kira in the evening')}
      ${real('drink-green', 'A green cocktail in a martini glass on the bar at Kira')}
      ${real('room-tables', 'Guests at the tables at Kira in the evening')}
      ${real('pool-drink', 'A cocktail standing on the edge of the pool table at Kira')}
      ${real('food-2', 'A bowl of soup with prawns from the kitchen at Kira')}
      ${real('room-mural', 'Tables with green chairs in front of the jungle mural at Kira')}
      ${real('drink-sour', 'A cocktail with white foam in a stemmed glass at Kira')}
      ${real('room-evening', 'Guests standing by the tables at Kira, under paper umbrellas in the ceiling')}
    </div>

    <section id="s4" class="k-sec k-sport">
      <h2>Sport</h2>
      <div class="k-board">
        <p class="k-sub">Today's big matches. Ask Pim to put yours on</p>
        <div data-matches></div>
        <p>Want one of these on the screen, or a match that is not on the list? Tell Pim.</p>
        <p class="k-links">${out(INFO.messenger, 'Message Pim')} ${tel('Call Pim')}</p>
        <p class="k-note">Pool and darts for half-time. Family and friends welcome.</p>
      </div>
    </section>

    <section id="s6" class="k-sec k-flip k-events">
      <h2>Events</h2>
      <figure class="k-main">${real('room-full', 'A full room at Kira in the evening, with guests at the tables and the bar behind')}</figure>
      <dl class="k-panel">
        <dt>Birthdays</dt>
        <dd>
          <p>You can celebrate your birthday at Kira.</p>
          <p>Tell Pim the date and how many of you are coming. She answers herself and sorts out the rest.</p>
          <p class="k-links">${out(INFO.messenger, 'Message Pim on Messenger')} ${tel('Call Pim')}</p>
        </dd>
        <dt id="s7">Quiz &amp; karaoke</dt>
        <dd>
          <p>Quiz nights and karaoke nights.</p>
          <p>The days and times change, so they are not listed here. Check Facebook or ask Pim what is on this week.</p>
          <p class="k-links">${out(INFO.facebook, 'This week on Facebook')} ${tel()}</p>
        </dd>
        <dt id="s5">Conversations</dt>
        <dd>
          <p>Kira is the place for the unusual conversations you didn't know you needed.</p>
          <p>A local sports bar for family and friends, where visitors and people who live here sit at the same bar.</p>
          <p class="k-q"><small>Conversation starter</small> <span data-starter>${STARTERS[0]}</span></p>
          <p class="k-note">Try it at the bar.</p>
        </dd>
      </dl>
    </section>

    <section id="s8" class="k-sec k-find">
      <h2>Find us</h2>
      <figure class="k-main"><img src="${base()}img/front-night.jpg" alt="The front of Kira Bar &amp; Restaurant at night" loading="lazy" decoding="async" width="900" height="457"></figure>
      <div class="k-panel">
        <p class="k-sub">Main Road in Bophut, look for the blue neon sign</p>
        <address>${INFO.address.map(esc).join('<br>')}</address>
        <p><b>Open ${INFO.hours}</b><br><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
        <p class="k-do">${out(INFO.maps, 'Open in Google Maps', 'k-btn')} ${tel('Call')} ${out(INFO.facebook, 'Facebook')}</p>
        <p class="k-note">Outdoor seating. Kids are welcome.</p>
      </div>
    </section>

    <footer class="k-foot">
      <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Open ${INFO.hours}</p>
      ${canTry3D ? '<p><a href="/">The interactive version: walk in and play pool in 3D</a></p>' : ''}
      <p><button data-install hidden>Get the Kira app</button></p>
      <p class="k-note">Weather on this site: MET Norway. Music: Bossa In my Heart by SergeQuadrado (Pixabay). <a href="${base()}licenses.txt">Credits</a></p>
      <p class="k-note">No cookies, no tracking. Your games against Pim are only saved on your own phone.</p>
    </footer>
    <nav class="k-bar" aria-label="Contact">${tel('Call')}${out(INFO.maps, 'Map')}${out(INFO.messenger, 'Messenger')}</nav>`;
}
