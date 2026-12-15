import './vanlig.css';
import { samuiHour, isOpen } from './tid';
import { showMatches } from './matches';

/**
 * Den vanlige nettsiden: forside med cocktailen på biljardbordet hos Kira og bilder som henger i en lysslynge,
 * og én kort skjerm per del (meny, mat, pool, sport, arrangementer, finn oss).
 * Brukes på /all/, med ?plain og når WebGL mangler. Har egen HTML (plain-html.ts) og eget stilark (vanlig.css),
 * så den interaktive utgaven ikke påvirkes. Alt innhold ligger i HTML-en hele tiden; skjermene byttes med #-adressen.
 *
 * På /all/ ligger HTML-en ferdig i siden (scripts/prerender.mjs), med et lite skript som bytter skjerm. Siden virker derfor
 * også om denne fila aldri kommer fram på dårlig nett. Her kobles bare resten på: kamper, meny som foldes, stort bilde, neon.
 */
const VIEWS = ['s2', 's3', 's1', 's4', 's6', 's8'];
const ALIAS: Record<string, string> = { s7: 's6', s5: 's6' };

export async function renderPlain(canTry3D: boolean) {
  document.body.classList.add('plain');
  document.documentElement.classList.add('plain');
  const root = document.getElementById('plain')!;
  root.hidden = false;
  if (!root.querySelector('.v-home')) root.innerHTML = (await import('./plain-html')).plainHTML(canTry3D);
  else if (!canTry3D) {
    root.querySelector('.v-about .v-3d')?.parentElement?.remove();
    root.querySelectorAll('.v-to3d').forEach(a => a.remove());
  }
  // Hvert steg for seg: stopper ett i en gammel nettleser, skal de andre fortsatt virke.
  const steps: (() => void)[] = [
    () => views(root), () => {
      openNow(root);
      setInterval(() => openNow(root), 60_000);
      addEventListener('pageshow', () => openNow(root));
    },
    () => menu(root), () => photos(root), () => retry(root), () => starter(root),
    () => { liveLine(root); later(() => root.querySelectorAll<HTMLElement>('[data-matches]').forEach(showMatches)); },
    () => neon(root),
  ];
  for (const s of steps) try { s(); } catch (err) { console.error(err); }
}

/** Kjører når siden er ferdig lastet, så kampene ikke kjemper med bildene om et tregt nett. */
function later(fn: () => void) {
  if (document.readyState === 'complete') setTimeout(fn, 0);
  else addEventListener('load', () => setTimeout(fn, 0), { once: true });
}

/** Åpent eller stengt akkurat nå, etter klokka på Samui. */
function openNow(root: HTMLElement) {
  const open = isOpen(samuiHour());
  root.querySelectorAll<HTMLElement>('[data-open]').forEach(el => {
    el.className = open ? 'open' : 'closed';
    el.textContent = open ? 'Open now until 02:00' : 'Opens at 14:00, Pim is asleep';
  });
}

/** Et nytt samtaleemne hver gang. Lista ligger i HTML-en. */
function starter(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-starter]').forEach(el => {
    const all = (el.dataset.starter || '').split('|').filter(Boolean);
    if (all.length) el.textContent = all[Math.floor(Math.random() * all.length)];
  });
}

/** Viser forsiden eller én skjerm, ut fra #-adressen. Tilbake-knappen i nettleseren virker som vanlig. */
function views(root: HTMLElement) {
  (window as any).__kiraViews = true; // det lille skriptet i /all/ lar denne ta over rulling og fokus
  const route = (first: boolean) => {
    const h = location.hash.slice(1);
    const view = VIEWS.includes(h) ? h : ALIAS[h] ?? 'home';
    root.dataset.view = view;
    const target = ALIAS[h] || h === 'nav' ? document.getElementById(h) : null;
    if (first && view === 'home' && !target) return;
    if (target) target.scrollIntoView();
    else scrollTo(0, 0);
    const head = view === 'home' ? root.querySelector<HTMLElement>('h1') : root.querySelector<HTMLElement>(`#${view} h2`);
    if (!first) (target ?? head)?.focus({ preventScroll: true });
  };
  addEventListener('hashchange', () => route(false));
  route(true);
}

/** Menyen: på mobil er én gruppe åpen om gangen, på stor skjerm står alle åpne. */
function menu(root: HTMLElement) {
  const groups = [...root.querySelectorAll<HTMLDetailsElement>('details.v-grp')];
  const wide = matchMedia('(min-width: 900px)');
  const set = () => {
    root.querySelector('.v-grps')?.classList.toggle('expanded', wide.matches);
    groups.forEach(g => {
      g.open = wide.matches;
      const summary = g.querySelector('summary')!;
      summary.tabIndex = wide.matches ? -1 : 0;
      summary.setAttribute('aria-disabled', String(wide.matches));
    });
  };
  if (wide.addEventListener) wide.addEventListener('change', set);
  else (wide as any).addListener?.(set); // eldre Safari
  if (wide.matches) set();
  groups.forEach(g => g.querySelector('summary')!.addEventListener('click', e => {
    if (wide.matches) e.preventDefault();
  }));
  groups.forEach(g => g.addEventListener('toggle', () => {
    if (wide.matches) { g.open = true; return; }
    if (!g.open) return;
    groups.forEach(o => { if (o !== g) o.open = false; });
    const top = g.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight - 260) scrollBy(0, top - 16);
  }));
}

/**
 * Neonskiltet lever som et gammelt skilt: det tennes med litt hakking når siden åpnes, og en gang iblant
 * dypper ett av rørene i lys et kort øyeblikk, hele tiden mens forsiden står oppe. Svakt, og ikke i det hele tatt når brukeren har bedt om mindre bevegelse.
 */
function neon(root: HTMLElement) {
  const tubes = [...root.querySelectorAll<SVGElement>('.v-logo .n')];
  if (!tubes.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const tick = () => {
    if (!document.hidden && root.dataset.view === 'home' && scrollY < 500) {
      const t = tubes[Math.floor(Math.random() * tubes.length)];
      const r = Math.random(), kind = r < 0.25 ? 'v-drop' : r < 0.55 ? 'v-buzz' : 'v-flick'; // av og til faller et rør nesten helt ut
      t.closest('.v-logo')?.classList.add('v-lit');
      t.classList.remove('v-flick', 'v-buzz', 'v-drop');
      void t.getBoundingClientRect();
      t.classList.add(kind);
    }
    setTimeout(tick, 2500 + Math.random() * 5000);
  };
  setTimeout(tick, 4000 + Math.random() * 2000);
}

/** Trykk på et drinkbilde i menyen for å se det stort. Det store bildet hentes først da. */
function photos(root: HTMLElement) {
  const box = root.querySelector<HTMLDialogElement>('dialog.v-box');
  if (!box || !box.showModal) return;
  const big = box.querySelector('img')!;
  root.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pic]');
    if (b) {
      const img = b.querySelector('img')!;
      big.src = img.currentSrc || img.src; // det lille bildet står der med en gang, det store tar over når det er kommet
      big.alt = img.alt;
      const want = b.dataset.full;
      if (want) { const pre = new Image(); pre.onload = () => { if (box.open && big.alt === img.alt) big.src = want; }; pre.src = want; }
      box.querySelector('p')!.textContent = b.dataset.pic!;
      box.showModal();
    } else if ((e.target as HTMLElement).closest('dialog.v-box')) box.close();
  });
}

/**
 * Ustabilt nett: et bilde som ikke kom fram, prøves igjen etter litt, og en gang til når telefonen får nett tilbake.
 * Høyst tre forsøk per bilde, så en fil som faktisk mangler ikke spørres om i det uendelige.
 */
function retry(root: HTMLElement) {
  const tries = new WeakMap<HTMLImageElement, number>();
  const failed = new Set<HTMLImageElement>();
  const again = (img: HTMLImageElement) => {
    const n = tries.get(img) ?? 0;
    if (n >= 3 || !img.isConnected) { failed.delete(img); return; }
    tries.set(img, n + 1);
    const src = img.getAttribute('src');
    if (!src) return;
    img.removeAttribute('src');
    img.setAttribute('src', src);
  };
  root.addEventListener('error', e => {
    const img = e.target as HTMLImageElement;
    if (!(img instanceof HTMLImageElement) || !img.getAttribute('src')) return;
    failed.add(img);
    if (navigator.onLine !== false) setTimeout(() => { if (failed.has(img)) again(img); }, 2500 * ((tries.get(img) ?? 0) + 1));
  }, true);
  root.addEventListener('load', e => { failed.delete(e.target as HTMLImageElement); }, true);
  addEventListener('online', () => failed.forEach(again));
  // Bilder som røk før dette skriptet var klart, ga beskjed uten at noen hørte det. De finnes her.
  root.querySelectorAll('img').forEach(img => {
    if (img.complete && !img.naturalWidth && img.getAttribute('src')) { failed.add(img); setTimeout(() => { if (failed.has(img)) again(img); }, 1500); }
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
