import { INFO, MENU, SECTIONS, STARTERS, type Group } from './content';
import { samuiHour, isOpen } from './util';
import { showMatches } from './matches';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ext = (href: string, label: string, cls = 'btn ghost dark') => `<a class="${cls}" href="${href}" target="_blank" rel="noopener">${label}</a>`;
const call = (label = `Call ${INFO.phone}`) => `<a class="btn small" href="${INFO.phoneHref}">${label}</a>`;
const msg = (label = 'Message Pim') => ext(INFO.messenger, label, 'btn small');
const photo = (file: string, alt: string, cap: string) =>
  `<figure><img src="${import.meta.env.BASE_URL}img/${file}" alt="${esc(alt)}" loading="lazy" width="675" height="900"><figcaption>${esc(cap)}</figcaption></figure>`;

export const openText = () => (isOpen(samuiHour()) ? 'Open now · until 02:00' : 'Opens at 14:00 · Pim is asleep');
export const openClass = () => 'chip ' + (isOpen(samuiHour()) ? 'open' : 'closed');

const rows = (g: Group) => g.items.map(i =>
    `<li><span class="nm">${esc(i.name)}${i.pick ? ' <b class="pick" title="House favourite">★</b>' : ''}${i.note ? `<small>${esc(i.note)}</small>` : ''}</span><span class="pr">${i.p ?? ''}</span></li>`).join('');

function group(g: Group, open: boolean) {
  return `<details class="grp"${open ? ' open' : ''}><summary>${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</summary><ul class="menu">${rows(g)}</ul></details>`;
}

const BODY: Record<number, () => string> = {
  1: () => `
    <p class="lead">Pim runs Kira. She mixes the cocktails, cooks the food — and when the bar is quiet, she’ll ask if you fancy a game of pool.</p>
    <p>Say yes. She looks sweet and innocent. She will most likely crush you.</p>
    <ul class="facts">
      <li><span>🎱</span> Pool table on the terrace</li>
      <li><span>🎯</span> Dartboard on the wall</li>
      <li><span>🏆</span> Beat Pim and you win eternal bragging rights</li>
    </ul>
    <p class="fine">Before Samui, Pim worked in and ran restaurants in Oslo, Norway.</p>`,
  2: () => `
    <p class="lead">Kira’s speciality: cocktails made by hand, with Thai ingredients — lemongrass, chilli, fresh lime, passion fruit.</p>
    ${photo('cocktails.jpg', 'Two cocktails on the bar at Kira', 'Made at the bar, one at a time.')}
    <p class="fine">Prices in Thai baht (฿). <b class="pick">★</b> = house favourite.</p>
    ${MENU.map((g, i) => group(g, i < 2)).join('')}`,
  3: () => `
    <p class="lead">Pim does the cooking herself.</p>
    <p>She has worked in and run restaurants in Oslo, with food from many different countries. At Kira, food is mostly served in the daytime.</p>
    <div class="photos">
      ${photo('food-table.jpg', 'A table set with several dishes at Kira', 'From Pim’s kitchen.')}
      ${photo('food-skewers.jpg', 'Grilled skewers with chicken and vegetables', 'Fresh off the grill.')}
    </div>
    <p>There’s no food menu online yet. <b>Ask Pim what’s cooking today.</b></p>
    <div class="actions">${call()}</div>`,
  4: () => `
    <div data-matches></div>
    <p>Want one of them on the screen — or a match that’s not on the list? Tell Pim.</p>
    <div class="actions">${msg()}${call('Call Pim')}</div>
    <p class="fine">Pool and darts for half-time. Family and friends welcome.</p>`,
  5: () => `
    <p class="lead">“Kira is the place for the unusual conversations you didn’t know you needed.”</p>
    <p>The local sports bar for family and friends — visitors and people who live here, at the same bar.</p>
    <div class="starter">
      <small>Conversation starter</small>
      <p data-starter></p>
      <button class="btn small" data-next-starter>Another one</button>
    </div>
    <p class="fine">Take it to the bar. Results not guaranteed.</p>`,
  6: () => `
    <p class="lead">Yes — you can celebrate your birthday at Kira.</p>
    <p>Tell Pim the date and how many you are. She answers herself and takes it from there.</p>
    <div class="actions big">${msg('Message Pim on Messenger')}${call('Call Pim')}</div>`,
  7: () => `
    <p class="lead">Quiz nights. Karaoke nights. Sometimes a happy hour.</p>
    <p>The days and times change, so we don’t print them here. Check Facebook or ask Pim what’s on this week.</p>
    <ul class="facts">
      <li><span>🧠</span> Quiz night</li>
      <li><span>🎤</span> Karaoke</li>
      <li><span>🍹</span> Happy hour — ask at the bar</li>
    </ul>
    <div class="actions">${ext(INFO.facebook, 'What’s on — Facebook', 'btn small')}${call()}</div>`,
  8: () => `
    <p class="${openClass()}" data-open>${openText()}</p>
    <address>${INFO.address.map(esc).join('<br>')}</address>
    <p><b>Open ${INFO.hours}</b><br><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
    <div class="actions">${ext(INFO.maps, 'Open in Google Maps', 'btn small')}${call('Call')}${ext(INFO.facebook, 'Facebook')}</div>
    <figure class="wide"><img src="${import.meta.env.BASE_URL}img/front-night.jpg" alt="The front of Kira Bar &amp; Restaurant at night" loading="lazy" width="900" height="457"><figcaption>Look for the blue neon sign on Main Road.</figcaption></figure>
    <p class="fine">Outdoor seating · Kid-friendly</p>
    <p class="fine">Weather on this site: MET Norway. Music: “May Pen Rai” by SounovaMusic (Pixabay). <a href="${import.meta.env.BASE_URL}licenses.txt">Credits</a></p>
    <p class="fine">No cookies, no tracking. Your games against Pim are only saved on your own phone.</p>`,
};

/** Drikkemenyen som et menykort: hopp-knapper øverst, alle gruppene åpne under. */
const menuCard = () => `
    <nav class="cats" aria-label="Menu sections">${MENU.map((g, i) => `<button data-cat="${i}">${esc(g.title)}</button>`).join('')}</nav>
    <p class="fine">Prices in Thai baht (฿). <b class="pick">★</b> = house favourite.</p>
    ${MENU.map((g, i) => `<section class="card-grp" data-grp="${i}"><h3>${esc(g.title)}${g.note ? ` <small>${esc(g.note)}</small>` : ''}</h3><ul class="menu">${rows(g)}</ul></section>`).join('')}
    ${photo('cocktails.jpg', 'Two cocktails on the bar at Kira', 'Made at the bar, one at a time.')}`;

/**
 * Stoppene i 3D-utgaven: én knapp under tittelen. page = åpner helsiden, link = lenke ut,
 * table = tilbake til poolbordet, starter = bytter linja med en samtalestarter.
 */
export type Stop = { alt?: string; label: string; kind: 'page' | 'link' | 'table' | 'starter' | 'contact'; href?: string };
export const STOPS: Record<number, Stop> = {
  1: { label: 'Challenge Pim', kind: 'table' },
  2: { label: 'Menu', kind: 'page', alt: 'Mix me one' },
  3: { label: 'See the food', kind: 'page' },
  4: { label: 'Matches today', kind: 'page' },
  5: { label: 'Give me a starter', kind: 'starter' },
  6: { label: 'Message Pim', kind: 'contact', href: INFO.messenger },
  7: { label: 'This week on Facebook', kind: 'link', href: INFO.facebook },
  8: { label: 'Map, hours and phone', kind: 'page' },
};
/** Velg en cocktail som Pim lager mens du ser på (de to cocktailgruppene i menyen). */
export const mixBody = () => `
    <p class="lead">Pick one. Pim makes it while you watch.</p>
    ${MENU.slice(0, 2).map((g, gi) => `<h3 class="mix-h">${esc(g.title)}</h3><div class="mixes">${g.items.map((it, i) =>
      `<button class="mix" data-mix="${gi}:${i}"><span>${esc(it.name)}${it.pick ? ' <b class="pick">★</b>' : ''}</span><span class="pr">฿${it.p}</span></button>`).join('')}</div>`).join('')}
    <p class="fine">Just for fun — nothing is ordered. The real one is at the bar.</p>`;
export const pageBody = (n: number) => (n === 2 ? menuCard() : BODY[n]());
export { STARTERS };

export const sectionBody = (n: number) => BODY[n]();
export const ballChip = (n: number) => `<span class="ball" style="--c:${SECTIONS[n - 1].color}"><b>${n}</b></span>`;

/** Kobler på knappene i innholdet (samtalestarter, kampliste). Kan kalles flere ganger. */
export function wire(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-cat]').forEach(b => b.addEventListener('click', () =>
    root.querySelector(`[data-grp="${b.dataset.cat}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  root.querySelectorAll<HTMLElement>('[data-starter]').forEach(el => {
    let i = Math.floor(Math.random() * STARTERS.length);
    const show = () => (el.textContent = STARTERS[i % STARTERS.length]);
    show();
    el.parentElement!.querySelector('[data-next-starter]')!.addEventListener('click', () => { i++; show(); });
  });
  root.querySelectorAll<HTMLElement>('[data-matches]').forEach(showMatches);
}
