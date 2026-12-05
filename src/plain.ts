import { INFO, SECTIONS } from './content';
import { sectionBody, ballChip, wire } from './panels';
import { samuiHour, isOpen } from './util';

/** Det Pim sier øverst i hver del (bare ting som stemmer, ingen tilbud). */
const SAYS: Record<number, string> = {
  1: 'Play with me? I look sweet, but I win na.',
  2: 'I make every drink myself, one at a time ka.',
  3: 'Hungry? Ask me what I cook today na.',
  4: 'Tell me your match, I put it on na.',
  5: 'Come sit at the bar, we talk ka.',
  6: 'Birthday? Tell me the date and I sort out the rest ka.',
  7: 'Quiz or karaoke this week? Check Facebook or ask me na.',
  8: 'Look for the blue neon sign on Main Road ka.',
};

const MARTINI = `<svg class="pl-glass" viewBox="0 0 40 52" aria-hidden="true" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h32L20 24z" stroke="#ffd1ea"/><path d="M20 24v20M11 46h18" stroke="#ffd1ea"/><path d="M27 4l8-3" stroke="#ffe066"/><circle cx="25" cy="10" r="2.5" stroke="#b6ff7a"/></svg>`;

/** Enkel utgave uten 3D: Kira som et poolbord, med papirark for hver del. Brukes når WebGL mangler eller med ?plain. */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.className = 'pl';
  const open = isOpen(samuiHour());
  const status = open ? 'Open now until 02:00' : 'Closed now, opens at 14:00';
  const hello = open ? 'Sawasdee ka! We are open now until 02:00 😇' : 'Sawasdee ka! We are closed now. We open 14:00 to 02:00 every day 😇';
  const ball = (n: number) => ballChip(n);
  root.innerHTML = `
    <header class="pl-top" id="top">
      <div class="pl-sign"><h1>Kira Bar <i>&amp; Restaurant</i></h1>${MARTINI}</div>
      <img class="pl-photo" src="${import.meta.env.BASE_URL}img/front-night.jpg" alt="The front of Kira Bar &amp; Restaurant at night" width="900" height="457">
    </header>
    <nav class="pl-rail" aria-label="Sections">${SECTIONS.map(s => `<a href="#s${s.n}" aria-label="${s.title.replace('&', '&amp;')}">${ball(s.n)}<span>${s.short}</span></a>`).join('')}</nav>

    <div class="pl-felt">
      <p class="pl-tag">Pool, cocktails and sport.<span>And the unusual conversations you didn't know you needed.</span></p>
      <div class="pl-hello"><p class="pl-bubble">${hello}</p><span class="pl-sig">Pim</span></div>
      <div class="pl-cta">
        <a href="${INFO.phoneHref}"><span class="ball cue"></span>Call Pim</a>
        <a href="${INFO.maps}" target="_blank" rel="noopener">${ball(8)}Find us</a>
        ${canTry3D ? `<a class="wide" href="./">${ball(1)}Walk in and play pool with Pim</a>` : ''}
      </div>

      ${SECTIONS.map(s => `
        <section id="s${s.n}" class="pl-sec">
          <span class="pl-big">${ball(s.n)}</span>
          <h2>${s.title.replace('&', '&amp;')}</h2>
          <p class="pl-bubble">${SAYS[s.n]}</p>
          <div class="body">${sectionBody(s.n)}</div>
        </section>`).join('')}
    </div>

    <footer class="pl-foot">
      <p class="pl-name">Kira Bar <i>&amp; Restaurant</i></p>
      <p>${INFO.address.join(', ')}</p>
      <p>Open ${INFO.hours}</p>
      <p><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
      <p class="pl-links"><a href="${INFO.facebook}" target="_blank" rel="noopener">Facebook</a><a href="${INFO.maps}" target="_blank" rel="noopener">Google Maps</a>${canTry3D ? '<a href="./">Play pool with Pim in 3D</a>' : ''}</p>
    </footer>`;
  root.querySelectorAll<HTMLElement>('[data-open]').forEach(el => { el.textContent = status; el.className = 'pl-status ' + (open ? 'open' : 'closed'); });
  wire(root);
}
