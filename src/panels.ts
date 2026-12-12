import { INFO, MENU, BALL_COLORS } from './content';
import { samuiHour, isOpen } from './tid';
import { showMatches } from './matches';

/*
 * Det lille som trengs av innhold i 3D-baren: kveldens kamper ved TV-en og «Mix me one» ved bardisken.
 * Menyer, priser, adresse og resten bor på den vanlige siden (src/plain-html.ts).
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ext = (href: string, label: string, cls = 'btn ghost dark') => `<a class="${cls}" href="${href}" target="_blank" rel="noopener">${label}</a>`;
const call = (label = 'Call') => `<a class="btn small" href="${INFO.phoneHref}">${label}</a>`;
const msg = (label = 'Message Pim') => ext(INFO.messenger, label, 'btn small');

export const openText = () => (isOpen(samuiHour()) ? 'Open now until 02:00' : 'Opens at 14:00, Pim is asleep');
export const openClass = () => 'chip ' + (isOpen(samuiHour()) ? 'open' : 'closed');

/** Kveldens kamper, ved TV-en. */
export const matchesBody = () => `
    <div data-matches></div>
    <p>Want one of these on the screen, or a match that is not on the list? Tell Pim.</p>
    <div class="actions">${msg()}${call('Call Pim')}</div>
    <p class="fine">Pool and darts for half-time. Family and friends welcome.</p>`;
/** Velg en cocktail som Pim lager mens du ser på (de to cocktailgruppene i menyen). */
export const mixBody = () => `
    <p class="lead">Pick a drink and watch Pim make it.</p>
    ${MENU.slice(0, 2).map((g, gi) => `<h3 class="mix-h">${esc(g.title)}</h3><div class="mixes">${g.items.map((it, i) =>
      `<button class="mix" data-mix="${gi}:${i}"><span>${esc(it.name)}${it.pick ? ' <em class="fav">House favourite</em>' : ''}</span><span class="pr">฿${it.p}</span></button>`).join('')}</div>`).join('')}
    <p class="fine">This is just for fun, nothing is ordered. The real one is at the bar.</p>`;
export const ballChip = (n: number) => `<span class="ball" style="--c:${BALL_COLORS[n - 1]}"><b>${n}</b></span>`;

/** Kobler på kamplista. Kan kalles flere ganger. */
export function wire(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-matches]').forEach(showMatches);
}
