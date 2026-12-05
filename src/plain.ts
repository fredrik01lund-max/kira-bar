import { INFO, SECTIONS } from './content';
import { sectionBody, ballChip, wire, openText, openClass } from './panels';

/** Linjer der 3D-utgavens tekst ikke passer (her kan du ikke se Pim lage drinken). */
const LINE: Record<number, string> = { 2: 'Thai ingredients, mixed when you order' };

/** Enkel utgave uten 3D: alt innhold på én rullbar side. Brukes når WebGL mangler eller med ?plain. */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.innerHTML = plainHTML(canTry3D);
  wire(root);
}

/** Innholdet på den enkle siden. Brukes også av scripts/prerender.mjs for å lage /all/ med ferdig tekst. */
export function plainHTML(canTry3D: boolean) {
  return `
    <a class="p-skip" href="#s1">Skip to content</a>
    <header class="p-top">
      <p class="eyebrow">Bophut, Koh Samui</p>
      <h1>Kira Bar <i>&amp; Restaurant</i></h1>
      <p class="tag">Pool, cocktails and sport.<br><span>And the unusual conversations you didn't know you needed.</span></p>
      <p class="${openClass()}">${openText()}</p>
      <p class="hours">Open ${INFO.hours}</p>
      <div class="actions center">
        <a class="btn" href="${INFO.phoneHref}">Call ${INFO.phone}</a>
        <a class="btn ghost" href="${INFO.maps}" target="_blank" rel="noopener">Google Maps</a>
      </div>
    </header>
    <nav class="p-nav" aria-label="Sections"><div>${SECTIONS.map(s => `<a href="#s${s.n}">${ballChip(s.n)}<span>${s.short}</span></a>`).join('')}</div></nav>
    ${SECTIONS.map(s => `
      <section id="s${s.n}" class="p-sec">
        <header>${ballChip(s.n)}<div><h2>${s.title.replace('&', '&amp;')}</h2><p class="line">${LINE[s.n] ?? s.line}</p></div></header>
        <div class="body">${sectionBody(s.n)}</div>
      </section>`).join('')}
    <footer class="p-foot">
      <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Open ${INFO.hours}</p>
      <p><button class="btn ghost" data-install hidden>Get the Kira app</button></p>
      ${canTry3D ? '<p><a href="/">Walk in and play pool in the 3D version</a></p>' : ''}
    </footer>`;
}
