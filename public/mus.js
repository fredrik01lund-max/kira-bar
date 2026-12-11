// Musepeker og hover-effekt på den vanlige nettsiden (/all/, /football/), bare på PC med mus eller styreflate.
// Pekeren er en liten biljardkø (public/img/cue-*.png, tegnet av scripts/peker.mjs). Over noe man kan trykke på
// kommer en hvit 3D-katt opp bak det og holder seg fast i kanten med potene (src/katt3d.ts, bygget til /katt3d.js).
// Et klikk gir en liten ring, som når køen treffer kula, og katten myser fornøyd.
// Mobil, nettbrett, /zh/ og 3D-utgaven får ingenting av dette. Ingenting sendes noe sted.
(function () {
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var html = document.documentElement;
  var CLICK = 'a[href], button, summary, label, [role="button"], [data-copy], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], .v-card, .v-pin, .v-snap, .v-print, .v-pic';
  var TYPE = 'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]';
  var CUE = 'url(/img/cue-32.png) 2 2, auto';
  var CUE2 = 'image-set(url(/img/cue-32.png) 1x, url(/img/cue-64.png) 2x, url(/img/cue-96.png) 3x) 2 2, auto';

  var css =
    'html.kc-on.plain, html.kc-on.plain * { cursor: ' + CUE + ' !important; cursor: ' + CUE2 + ' !important; }' +
    'html.kc-on.plain :is(' + TYPE + ') { cursor: text !important; }' +
    'html.kc-on.plain select { cursor: default !important; }' +
    '.kc-hit { position: fixed; left: 0; top: 0; z-index: 2147482999; pointer-events: none; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%;' +
    '  border: 2px solid #fff; box-shadow: 0 0 10px rgba(255, 255, 255, .7); animation: kc-hit .45s ease-out forwards; }' +
    '@keyframes kc-hit { from { scale: 1; opacity: .9; } to { scale: 4.5; opacity: 0; } }';

  var started = false, cat = null, over = null, mx = 0, my = 0;

  function start() {
    if (started) return;
    started = true;
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    // Katten er pynt: kommer den ikke (gammel nettleser, uten WebGL), virker siden akkurat som før.
    if (!still) import('/katt3d.js').then(function (m) { cat = m; if (over) cat.show(over, mx, my); }).catch(function () {});
  }

  /** Det man kan trykke på under pekeren. Bildekulene: selve kula, så katten holder i kula og ikke i navnet under. */
  function pick(el) {
    if (!el || !el.closest || el.closest(TYPE)) return null;
    var c = el.closest(CLICK);
    if (!c) return null;
    return (c.matches('a.v-lan') && c.querySelector(':scope > span')) || c;
  }

  function aim(el) {
    over = pick(el);
    if (!cat) return;
    if (over) cat.show(over, mx, my); else cat.hide();
  }

  function on() { return html.classList.contains('plain'); }

  addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') { html.classList.remove('kc-on'); if (cat) cat.hide(); return; }
    if (!on()) return;
    start();
    html.classList.add('kc-on');
    mx = e.clientX; my = e.clientY;
    if (cat) cat.look(mx, my);
  }, { passive: true });

  addEventListener('pointerover', function (e) {
    if (!started || e.pointerType !== 'mouse') return;
    mx = e.clientX; my = e.clientY;
    aim(e.target);
  }, { passive: true });
  document.addEventListener('mouseleave', function () { over = null; if (cat) cat.hide(); });
  addEventListener('blur', function () { over = null; if (cat) cat.hide(); });

  // Når siden ruller, flytter innholdet seg under en peker som står stille.
  addEventListener('scroll', function () { if (started) aim(document.elementFromPoint(mx, my)); }, { passive: true, capture: true });

  addEventListener('pointerdown', function (e) {
    if (!started || e.pointerType !== 'mouse') return;
    if (cat) cat.tap();
    if (still) return;
    var h = document.createElement('div');
    h.className = 'kc-hit';
    h.style.translate = e.clientX + 'px ' + e.clientY + 'px';
    document.body.appendChild(h);
    setTimeout(function () { h.remove(); }, 500);
  }, { passive: true });
})();
