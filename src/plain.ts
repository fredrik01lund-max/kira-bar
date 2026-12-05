import { INFO, MENU, type Group } from './content';
import { ballChip, wire } from './panels';
import { samuiHour, isOpen } from './util';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const img = (f: string) => `${import.meta.env.BASE_URL}img/${f}`;
const out = (href: string, label: string, cls = 'pl-btn') => `<a class="${cls}" href="${href}" target="_blank" rel="noopener">${label}</a>`;
/** Kula ved overskriften er bare pynt; fargen følger kula for samme tema i 3D-utgaven. */
const mark = (n: number) => `<span aria-hidden="true">${ballChip(n)}</span>`;

const items = (g: Group) => g.items.map(i => `
  <li><span class="nm">${esc(i.name)}${i.pick ? '<em class="fav">House favourite</em>' : ''}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span>${i.p ? `<span class="pr">${i.p}</span>` : ''}</li>`).join('');

/** Cocktailene står åpne, resten av drikkekartet kan foldes ut. */
const drinks = () => MENU.map((g, i) => {
  const head = `${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}`;
  return i < 2
    ? `<h3>${head}</h3><ul class="pl-menu">${items(g)}</ul>`
    : `<details class="pl-more"><summary>${head}</summary><ul class="pl-menu">${items(g)}</ul></details>`;
}).join('');

/**
 * Den vanlige siden (uten 3D): bygget for å finne fram raskt.
 * Det folk oftest leter etter (åpent nå, tider, adresse, telefon) står først, så resten i en fast rekkefølge.
 */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.className = 'pl';
  const open = isOpen(samuiHour());
  const status = open ? 'Open now, until 02:00' : 'Closed now, opens at 14:00';
  const [street, area, region] = INFO.address;
  const NAV: [string, string][] = [['drinks', 'Drinks'], ['food', 'Food'], ['sport', 'Sport'], ['bar', 'Pool'], ['events', 'Events'], ['visit', 'Visit']];

  root.innerHTML = `
    <a class="pl-skip" href="#main">Skip to content</a>
    <header class="pl-sign">
      <p class="pl-name">Kira Bar <span>&amp; Restaurant</span></p>
    </header>
    <nav class="pl-nav" aria-label="On this page"><ul>${NAV.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul></nav>

    <main id="main" tabindex="-1">
      <section class="pl-intro" aria-labelledby="intro-h">
        <img class="pl-photo" src="${img('front-night.jpg')}" alt="The front of Kira at night, with the blue neon sign" width="900" height="457">
        <div class="pl-wrap">
          <h1 id="intro-h">Kira Bar &amp; Restaurant in Bophut, Koh Samui</h1>
          <p class="pl-lede">A sports bar on Main Road with pool, darts, cocktails and food. Pim runs the bar and the kitchen.</p>
          <dl class="pl-info">
            <div><dt>Today</dt><dd><span class="pl-status ${open ? 'open' : 'closed'}">${status}</span></dd></div>
            <div><dt>Hours</dt><dd>${INFO.hours}</dd></div>
            <div><dt>Address</dt><dd>${esc(street)}, ${esc(area)}</dd></div>
            <div><dt>Phone</dt><dd><a href="${INFO.phoneHref}">${INFO.phone}</a></dd></div>
          </dl>
          <div class="pl-actions">
            <a class="pl-btn main" href="${INFO.phoneHref}">Call Pim</a>
            ${out(INFO.maps, 'Directions')}
            ${out(INFO.messenger, 'Message on Messenger')}
          </div>
        </div>
      </section>

      <section id="drinks" class="pl-sec" aria-labelledby="drinks-h">
        <h2 id="drinks-h">${mark(2)}Drinks</h2>
        <p>Cocktails are made by hand at the bar, one at a time, with Thai ingredients like lemongrass, chilli, fresh lime and passion fruit.</p>
        <p class="pl-note">Prices in Thai baht.</p>
        <div class="pl-card">${drinks()}</div>
        <figure><img src="${img('cocktails.jpg')}" alt="Two cocktails on the bar at Kira" loading="lazy" width="675" height="900"></figure>
      </section>

      <section id="food" class="pl-sec" aria-labelledby="food-h">
        <h2 id="food-h">${mark(3)}Food</h2>
        <p>Pim does the cooking herself. She has worked in and run restaurants in Oslo, with food from many countries. At Kira, food is mostly served in the daytime.</p>
        <p>There is no food menu online yet. Ask Pim what she is cooking today.</p>
        <div class="pl-photos">
          <figure><img src="${img('food-table.jpg')}" alt="A table with several dishes at Kira" loading="lazy" width="675" height="900"></figure>
          <figure><img src="${img('food-skewers.jpg')}" alt="Grilled skewers with chicken and vegetables" loading="lazy" width="675" height="900"></figure>
        </div>
      </section>

      <section id="sport" class="pl-sec" aria-labelledby="sport-h">
        <h2 id="sport-h">${mark(4)}Sport</h2>
        <p>Today's big matches, with kick-off in Samui time. Want one on the screen, or a match that is not on the list? Tell Pim.</p>
        <div data-matches></div>
        <div class="pl-actions">${out(INFO.messenger, 'Ask for a match')}</div>
      </section>

      <section id="bar" class="pl-sec" aria-labelledby="bar-h">
        <h2 id="bar-h">${mark(1)}Pool and darts</h2>
        <p>The pool table is on the terrace and the dartboard is on the wall. When the bar is quiet, Pim will ask if you want a game. She will most likely beat you.</p>
        <div class="pl-starter">
          <h3>Something to talk about at the bar</h3>
          <p data-starter aria-live="polite"></p>
          <button class="pl-btn" data-next-starter>Another question</button>
        </div>
        ${canTry3D ? '<p><a href="./">Play pool against Pim in the 3D version of this site</a></p>' : ''}
      </section>

      <section id="events" class="pl-sec" aria-labelledby="events-h">
        <h2 id="events-h">${mark(6)}Events</h2>
        <h3>Birthdays</h3>
        <p>You can celebrate your birthday at Kira. Tell Pim the date and how many of you are coming, and she sorts out the rest.</p>
        <div class="pl-actions">${out(INFO.messenger, 'Message Pim about a birthday')}</div>
        <h3>Quiz and karaoke</h3>
        <p>Quiz nights and karaoke nights change from week to week, so they are not listed here.</p>
        <div class="pl-actions">${out(INFO.facebook, 'See this week on Facebook')}</div>
      </section>

      <section id="visit" class="pl-sec" aria-labelledby="visit-h">
        <h2 id="visit-h">${mark(8)}Visit</h2>
        <address>${esc(street)}<br>${esc(area)}<br>${esc(region)}</address>
        <p>Open ${INFO.hours}. Outdoor seating, and kids are welcome.</p>
        <p>Look for the blue neon sign on Main Road.</p>
        <div class="pl-actions">${out(INFO.maps, 'Open in Google Maps', 'pl-btn main')}<a class="pl-btn" href="${INFO.phoneHref}">Call ${INFO.phone}</a></div>
      </section>
    </main>

    <footer class="pl-foot">
      <p><b>${INFO.name}</b>, ${esc(street)}, ${esc(area)}</p>
      <p><a href="${INFO.facebook}" target="_blank" rel="noopener">Facebook</a>${canTry3D ? ' <a href="./">3D version</a>' : ''} <a href="${import.meta.env.BASE_URL}licenses.txt">Credits</a></p>
      <p class="pl-note">No cookies and no tracking. Weather on the 3D version from MET Norway.</p>
    </footer>`;
  wire(root);
}
