// Musepeker og hover-effekt på den vanlige nettsiden (/all/, /zh/, /football/), bare på PC med mus eller styreflate.
// Pekeren er en varm lyspære som i lysslynga på siden, med en tynn ring som henger litt etter.
// Over knapper og lenker legger ringen seg rundt knappen og lyser; over bilder og kort blir den et varmt spotlys.
// Mobil, nettbrett og 3D-utgaven får ingenting av dette. Ingenting sendes noe sted.
(function () {
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var html = document.documentElement;
  var CLICK = 'a[href], button, summary, label, [role="button"], [data-copy], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"]';
  var PHOTO = '.v-card, .v-pin, .v-snap, .v-print, .v-pic, .f-poster';
  var TYPE = 'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]';

  var css =
    'html.kc-on.plain, html.kc-on.plain * { cursor: none !important; }' +
    'html.kc-on.plain :is(' + TYPE + ') { cursor: text !important; }' +
    'html.kc-on.plain select { cursor: default !important; }' +
    '.kc { position: fixed; left: 0; top: 0; z-index: 2147483000; pointer-events: none; opacity: 0; transition: opacity .2s; will-change: translate; }' +
    'html.kc-on.kc-show.plain .kc { opacity: 1; }' +
    'html.kc-type .kc { opacity: 0 !important; }' +
    '.kc-dot { width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: #fff3d6;' +
    '  box-shadow: 0 0 4px 1px #ffd98a, 0 0 14px 5px rgba(255, 184, 77, .55), 0 0 30px 10px rgba(255, 160, 60, .18); transition: opacity .2s, scale .15s; }' +
    'html.kc-down .kc-dot { scale: .7; }' +
    '.kc-ring { box-sizing: border-box; width: 36px; height: 36px; border-radius: 50%; border: 1.5px solid rgba(255, 255, 255, .6);' +
    '  box-shadow: 0 0 10px rgba(255, 217, 138, .18); transition: opacity .2s, width .22s, height .22s, border-radius .22s, border-color .22s, box-shadow .22s, background-color .22s, scale .12s; }' +
    '.kc-ring.snap { border-color: #ffd98a; background-color: rgba(255, 217, 138, .07);' +
    '  box-shadow: 0 0 0 1px rgba(255, 217, 138, .25), 0 0 18px rgba(255, 190, 90, .55), 0 0 40px rgba(255, 160, 60, .25), inset 0 0 12px rgba(255, 190, 90, .3); }' +
    '.kc-ring.spot { border-color: rgba(255, 217, 138, .75); background: radial-gradient(circle, rgba(255, 226, 170, .26) 0, rgba(255, 210, 140, .1) 45%, rgba(255, 210, 140, 0) 70%);' +
    '  box-shadow: 0 0 24px rgba(255, 190, 90, .35); mix-blend-mode: screen; }' +
    '.kc-ring.spot.zoom::before, .kc-ring.spot.zoom::after { content: ""; position: absolute; left: 50%; top: 50%; background: #fff3d6; border-radius: 2px; box-shadow: 0 0 6px rgba(255, 190, 90, .9); }' +
    '.kc-ring.spot.zoom::before { width: 14px; height: 2px; margin: -1px 0 0 -7px; }' +
    '.kc-ring.spot.zoom::after { width: 2px; height: 14px; margin: -7px 0 0 -1px; }' +
    'html.kc-on.kc-show.plain .kc-ring.spot.zoom ~ .kc-dot, html.kc-on.kc-show.plain .kc-ring.snap ~ .kc-dot { opacity: 0; }' +
    'html.kc-down .kc-ring { scale: .88; }' +
    '.kc-hit { position: fixed; left: 0; top: 0; z-index: 2147482999; pointer-events: none; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%;' +
    '  border: 2px solid #ffd98a; box-shadow: 0 0 12px rgba(255, 190, 90, .8); animation: kc-hit .5s ease-out forwards; }' +
    '@keyframes kc-hit { from { scale: 1; opacity: .9; } to { scale: 5; opacity: 0; } }';

  var ring, dot, x = -100, y = -100, rx = -100, ry = -100, rw = 36, rh = 36, target = null, mode = '', raf = 0;

  function build() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    ring = document.createElement('div');
    ring.className = 'kc kc-ring';
    dot = document.createElement('div');
    dot.className = 'kc kc-dot';
    document.body.append(ring, dot);
  }

  /** Hva pekeren står over: en knapp (ringen legger seg rundt), et bilde eller stort kort (spotlys) eller ingenting. */
  function pick(el) {
    if (!el || !el.closest) return null;
    if (el.closest(TYPE)) return { type: true };
    var p = el.closest(PHOTO);
    if (p) return { el: p, mode: 'spot', zoom: true };
    var c = el.closest(CLICK);
    if (!c) return null;
    var ball = c.matches('a.v-lan') && c.querySelector(':scope > span');
    if (ball) return { el: ball, mode: 'snap', zoom: false };
    var r = c.getBoundingClientRect();
    return { el: c, mode: r.width <= 360 && r.height <= 96 ? 'snap' : 'spot', zoom: false };
  }

  function aim(el) {
    var t = pick(el);
    html.classList.toggle('kc-type', !!(t && t.type));
    var nextEl = t && !t.type ? t.el : null, nextMode = t && !t.type ? t.mode : '';
    target = nextEl;
    if (nextMode !== mode) {
      ring.classList.toggle('snap', nextMode === 'snap');
      ring.classList.toggle('spot', nextMode === 'spot');
      mode = nextMode;
    }
    ring.classList.toggle('zoom', !!(t && t.zoom));
    if (mode === 'snap') {
      var rad = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 8;
      ring.style.borderRadius = Math.min(rad + 6, 99) + 'px';
    } else ring.style.borderRadius = '';
    kick();
  }

  function frame() {
    raf = 0;
    var tx = x, ty = y, tw = 36, th = 36;
    if (mode === 'snap' && target && target.isConnected) {
      var r = target.getBoundingClientRect();
      tw = r.width + 12; th = r.height + 12;
      // Ringen følger knappen, men drar seg litt mot pekeren, så den kjennes levende.
      tx = r.left + r.width / 2 + (x - (r.left + r.width / 2)) * .12;
      ty = r.top + r.height / 2 + (y - (r.top + r.height / 2)) * .12;
    } else if (mode === 'spot') { tw = th = 84; }
    var k = still ? 1 : .22;
    rx += (tx - rx) * k; ry += (ty - ry) * k; rw += (tw - rw) * (still ? 1 : .3); rh += (th - rh) * (still ? 1 : .3);
    ring.style.width = rw + 'px';
    ring.style.height = rh + 'px';
    ring.style.translate = (rx - rw / 2) + 'px ' + (ry - rh / 2) + 'px';
    dot.style.translate = x + 'px ' + y + 'px';
    if (mode === 'snap' || Math.abs(tx - rx) + Math.abs(ty - ry) + Math.abs(tw - rw) + Math.abs(th - rh) > .3) kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  function on() { return html.classList.contains('plain'); }

  addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') { html.classList.remove('kc-on', 'kc-show'); return; }
    if (!on()) return;
    if (!ring) build();
    var first = !html.classList.contains('kc-show');
    x = e.clientX; y = e.clientY;
    if (first) { rx = x; ry = y; }
    html.classList.add('kc-on', 'kc-show');
    kick();
  }, { passive: true });

  addEventListener('pointerover', function (e) { if (ring && e.pointerType === 'mouse') aim(e.target); }, { passive: true });
  document.addEventListener('mouseleave', function () { html.classList.remove('kc-show'); });
  addEventListener('blur', function () { html.classList.remove('kc-show', 'kc-down'); });

  // Når siden ruller, flytter innholdet seg under en pekeren som står stille.
  addEventListener('scroll', function () { if (ring && html.classList.contains('kc-show')) aim(document.elementFromPoint(x, y)); }, { passive: true, capture: true });

  addEventListener('pointerdown', function (e) {
    if (!ring || e.pointerType !== 'mouse') return;
    html.classList.add('kc-down');
    if (still) return;
    var h = document.createElement('div');
    h.className = 'kc-hit';
    h.style.translate = e.clientX + 'px ' + e.clientY + 'px';
    document.body.appendChild(h);
    setTimeout(function () { h.remove(); }, 600);
  }, { passive: true });
  addEventListener('pointerup', function () { html.classList.remove('kc-down'); }, { passive: true });
})();
