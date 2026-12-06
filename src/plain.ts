import { INFO, SECTIONS } from './content';
import { sectionBody, wire, openText, openClass } from './panels';
import { DIMS } from './photos';

/** Linjer der 3D-utgavens tekst ikke passer (her kan du ikke se Pim lage drinken). */
const LINE: Record<number, string> = { 2: 'Thai ingredients, mixed when you order' };

/** Den vanlige nettsiden: alt innhold på én rullbar side, bygget rundt ekte bilder fra Kira. Brukes på /all/, med ?plain og når WebGL mangler. */
export function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  root.innerHTML = plainHTML(canTry3D);
  wire(root);
}

/** Et ekte bilde fra Kira (public/img/real). Bildeteksten sier bare det bildet viser. */
const real = (name: string, alt: string, eager = false) => {
  const [w, h] = DIMS[name];
  return `<img src="${import.meta.env.BASE_URL}img/real/${name}.webp" alt="${alt}" width="${w}" height="${h}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
};
const head = (n: number) => { const s = SECTIONS[n - 1]; return `<header class="w-head"><h2>${s.title.replace('&', '&amp;')}</h2><p>${LINE[n] ?? s.line}</p></header>`; };

/** Innholdet på den vanlige siden. Brukes også av scripts/prerender.mjs for å lage /all/ med ferdig tekst. */
export function plainHTML(canTry3D: boolean) {
  const base = import.meta.env.BASE_URL;
  return `
    <a class="p-skip" href="#s2">Skip to content</a>
    <header class="w-nav">
      <a class="w-logo" href="#top">Kira Bar <i>&amp; Restaurant</i></a>
      <nav aria-label="Sections">
        <a href="#s2">Cocktails</a><a href="#s3">Food</a><a href="#s1">Pool</a><a href="#s4">Sport</a><a href="#s6">Events</a><a href="#s8">Find us</a>
      </nav>
      <a class="btn w-call" href="${INFO.phoneHref}">Call</a>
    </header>

    <section class="w-hero" id="top">
      <picture>
        <source media="(min-width: 760px)" srcset="${base}img/real/hero-wide.webp" width="${DIMS['hero-wide'][0]}" height="${DIMS['hero-wide'][1]}">
        ${real('hero-tall', 'The terrace at Kira in the evening, with flowers, tables and the pool table', true)}
      </picture>
      <div class="w-hero-in">
        <p class="eyebrow">Bophut, Koh Samui</p>
        <h1>Kira Bar <i>&amp; Restaurant</i></h1>
        <p class="tag">Pool, cocktails and sport.</p>
        <p class="${openClass()}" data-open>${openText()}</p>
        <p class="hours">Open ${INFO.hours}</p>
        <div class="actions center">
          <a class="btn" href="${INFO.maps}" target="_blank" rel="noopener">Find us on Google Maps</a>
          <a class="btn ghost" href="${INFO.phoneHref}">Call ${INFO.phone}</a>
        </div>
      </div>
    </section>

    <section class="w-sec w-intro">
      <div class="w-split">
        <div class="body">
          <h2>The unusual conversations you didn't know you needed</h2>
          <p class="lead">A local sports bar for family and friends, where visitors and people who live here sit at the same bar.</p>
          <ul class="facts">
            <li>Pool table and darts</li>
            <li>Cocktails made by hand</li>
            <li>Food from Pim's kitchen</li>
            <li>Sport on the screens</li>
          </ul>
        </div>
        <figure>${real('room-mural', 'Tables with green chairs in front of the jungle mural at Kira')}</figure>
      </div>
    </section>

    <section id="s2" class="w-sec">
      ${head(2)}
      <div class="w-strip">
        ${real('drink-passion', 'A yellow cocktail with passion fruit and mint on the bar at Kira')}
        ${real('drink-green', 'A green cocktail in a martini glass on the bar at Kira')}
        ${real('drink-sour', 'A cocktail with white foam in a stemmed glass at Kira')}
        ${real('drink-gin', 'A drink over ice in front of gin bottles at Kira')}
        ${real('drink-orange', 'A cocktail with orange peel on the bar at Kira')}
      </div>
      <div class="body w-narrow">${sectionBody(2)}</div>
    </section>

    <section id="s3" class="w-sec w-alt">
      ${head(3)}
      <div class="w-grid">
        ${real('food-2', 'A bowl of soup with prawns from the kitchen at Kira')}
        ${real('food-1', 'A plate from the kitchen at Kira, with tomatoes, nuts and herbs')}
        ${real('food-3', 'A seafood salad from the kitchen at Kira')}
        ${real('food-5', 'Several dishes on a set table at Kira')}
      </div>
      <div class="body w-narrow">${sectionBody(3)}</div>
    </section>

    <section id="s1" class="w-sec">
      <div class="w-split flip">
        <div class="body">${head(1)}${sectionBody(1)}</div>
        <figure>${real('pool-drink', 'A cocktail standing on the edge of the pool table at Kira')}</figure>
      </div>
    </section>

    <section id="s4" class="w-sec w-alt">
      ${head(4)}
      <div class="body w-narrow">${sectionBody(4)}</div>
    </section>

    <section id="s6" class="w-sec">
      <header class="w-head"><h2>Events</h2><p>Birthdays, quiz nights and karaoke</p></header>
      <div class="w-cards">
        <article class="body"><h3>${SECTIONS[5].title}</h3>${sectionBody(6)}</article>
        <article id="s7" class="body"><h3>${SECTIONS[6].title.replace('&', '&amp;')}</h3>${sectionBody(7)}</article>
        <article id="s5" class="body"><h3>${SECTIONS[4].title}</h3>${sectionBody(5)}</article>
      </div>
    </section>

    <section id="s8" class="w-sec w-alt">
      ${head(8)}
      <div class="body w-narrow">${sectionBody(8)}</div>
    </section>

    <footer class="p-foot">
      <p>${INFO.name}, ${INFO.address.slice(0, 2).join(', ')}. Open ${INFO.hours}</p>
      <p><button class="btn ghost" data-install hidden>Get the Kira app</button></p>
      ${canTry3D ? '<p><a class="btn" href="/">Extreme website: walk in and play pool in 3D</a></p>' : ''}
    </footer>`;
}
