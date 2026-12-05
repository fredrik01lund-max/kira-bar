import { INFO, SECTIONS } from './content';
import { sectionBody, ballChip, wire } from './panels';
import { samuiHour, isOpen } from './util';

/** Linjer som passer en vanlig side bedre enn 3D-utgavens (der du ser Pim lage drinken). */
const LINE: Record<number, string> = { 2: 'Thai flavours, made by hand at the bar' };

/** Enkel utgave uten 3D: en vanlig side med alt innholdet. Brukes når WebGL mangler eller med ?plain. */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  const open = isOpen(samuiHour());
  const status = open ? 'Open now until 02:00' : 'Closed now, opens at 14:00';
  const img = (f: string) => `${import.meta.env.BASE_URL}img/${f}`;
  root.className = 'pl';
  root.innerHTML = `
    <div class="pl-head">
      <div class="pl-bar">
        <a class="pl-logo" href="#top">Kira Bar <i>&amp; Restaurant</i></a>
        <a class="pl-call" href="${INFO.phoneHref}">Call</a>
      </div>
      <nav class="pl-nav" aria-label="Sections">${SECTIONS.map(s => `<a href="#s${s.n}">${ballChip(s.n)}<span>${s.short}</span></a>`).join('')}</nav>
    </div>

    <section class="pl-hero" id="top">
      <img src="${img('front-night.jpg')}" alt="The front of Kira Bar &amp; Restaurant at night" width="900" height="457">
      <div class="pl-hero-in">
        <p class="pl-eyebrow">Bophut, Koh Samui</p>
        <h1>Kira Bar <i>&amp; Restaurant</i></h1>
        <p class="pl-tag">Pool, cocktails and sport.<span>And the unusual conversations you didn't know you needed.</span></p>
        <p class="pl-status ${open ? 'open' : 'closed'}">${status}</p>
        <div class="pl-cta">
          <a class="pl-btn" href="${INFO.phoneHref}">Call ${INFO.phone}</a>
          <a class="pl-btn alt" href="${INFO.maps}" target="_blank" rel="noopener">Directions</a>
        </div>
      </div>
    </section>

    <ul class="pl-facts">
      <li><b>Open</b>${INFO.hours}</li>
      <li><b>Where</b>Main Road, Bophut</li>
      <li><b>Play</b>Pool, darts and sport on the screens</li>
    </ul>

    ${SECTIONS.map(s => `
      <section id="s${s.n}" class="pl-sec">
        <header>${ballChip(s.n)}<div><h2>${s.title.replace('&', '&amp;')}</h2><p>${LINE[s.n] ?? s.line}</p></div></header>
        <div class="body">${sectionBody(s.n)}</div>
      </section>`).join('')}

    <footer class="pl-foot">
      <p class="pl-logo">Kira Bar <i>&amp; Restaurant</i></p>
      <p>${INFO.address.join(', ')}</p>
      <p>Open ${INFO.hours}</p>
      <p><a href="${INFO.phoneHref}">${INFO.phone}</a></p>
      <p class="pl-links"><a href="${INFO.facebook}" target="_blank" rel="noopener">Facebook</a><a href="${INFO.maps}" target="_blank" rel="noopener">Google Maps</a>${canTry3D ? '<a href="./">Play pool with Pim in 3D</a>' : ''}</p>
    </footer>`;
  root.querySelectorAll<HTMLElement>('[data-open]').forEach(el => { el.textContent = status; el.className = 'pl-status ' + (open ? 'open' : 'closed'); });
  wire(root);
}
