// Katten som guide på mobil (bare berøringsskjerm, bare den vanlige siden). Den dukker opp to steder, der den hjelper:
// 1. Første gang bildekortene («House favourites») er på skjermen: katten titter opp bak det neste kortet og dytter
//    raden litt til siden, så man ser at kortene kan sveipes. Én gang, aldri igjen (huskes i localStorage).
// 2. Når gjesten har scrollet fram og tilbake en stund uten å trykke på noe: katten titter opp bak «Message» nederst
//    og vinker. Én gang per besøk (sessionStorage).
// Et trykk hvor som helst får katten til å gå. Mindre bevegelse på telefonen: ingen katt. Ingenting sendes noe sted.
(function () {
  if (!window.matchMedia || !matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;
  var html = document.documentElement;
  var SWIPE = 'kira-katt-sveip', HELP = 'kira-katt-hjelp';
  function get(store, k) { try { return store.getItem(k); } catch (e) { return '1'; } }
  function set(store, k) { try { store.setItem(k, '1'); } catch (e) { /* privat modus: da vises den bare ikke igjen i økten */ } }
  function plain() { return html.classList.contains('plain'); }

  var cat = null, loading = null, busy = false, timer = 0, lastTap = Date.now(), moves = [];
  function load() { return loading || (loading = import('/katt.js').then(function (m) { cat = m; return m; })); }
  function away() { clearTimeout(timer); busy = false; if (cat) cat.hide(); }
  function leaveIn(ms) { clearTimeout(timer); timer = setTimeout(away, ms); }

  // Et trykk hvor som helst: katten går, og telleren for «leter» begynner på nytt.
  addEventListener('touchstart', function () { lastTap = Date.now(); moves = []; if (busy) away(); }, { passive: true, capture: true });
  addEventListener('hashchange', function () { if (busy) away(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && busy) away(); });

  // 1. Sveipehint på bildekortene.
  function hint(row, card) {
    var el = card.querySelector('.v-card') || card;
    var r = el.getBoundingClientRect();
    if (r.left > innerWidth - 70 || r.top < 70 || r.bottom > innerHeight) return;
    set(localStorage, SWIPE); busy = true;
    load().then(function () {
      if (!busy) return;
      var r2 = el.getBoundingClientRect();
      var x = (Math.max(r2.left, 0) + Math.min(r2.right, innerWidth)) / 2;
      cat.show(el, x, r2.top, { style: 'pop', pin: true });
      cat.look(x - 160, r2.top + 40);
      // Dytter raden så langt det går uten at katten kommer over overskriften («House favourites») til venstre.
      var push = 110, head = row.previousElementSibling;
      if (head) {
        var range = document.createRange(); range.selectNodeContents(head);
        var tr = range.getBoundingClientRect();
        if (tr.bottom > r2.top - 70) push = Math.max(0, Math.min(110, x - 40 - tr.right - 10));
      }
      if (push >= 18) setTimeout(function () {
        if (!busy) return;
        // Raden låser seg ellers til neste kort; låsen er av mens katten dytter, og på igjen etterpå.
        row.style.scrollSnapType = 'none';
        row.scrollBy({ left: push, behavior: 'smooth' });
        setTimeout(function () { if (busy) row.scrollTo({ left: 0, behavior: 'smooth' }); }, 750);
        setTimeout(function () { row.style.scrollSnapType = ''; }, 1500);
      }, 1000);
      leaveIn(3300);
    }).catch(function () { busy = false; });
  }
  if (!get(localStorage, SWIPE)) {
    var rows = document.querySelectorAll('.v-cardrow');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting || busy || !plain() || get(localStorage, SWIPE)) return;
        var row = e.target, cards = row.querySelectorAll('li');
        if (cards.length < 2 || row.scrollLeft > 4) return;
        setTimeout(function () {
          var rr = row.getBoundingClientRect();
          if (busy || get(localStorage, SWIPE) || rr.top < 60 || rr.bottom > innerHeight - 70) return;
          hint(row, cards[1]);
        }, 900);
      });
    }, { threshold: [0.9] });
    rows.forEach(function (row) {
      io.observe(row);
      // Sveiper gjesten selv først, trengs ikke hintet.
      var own = function () { if (!busy) set(localStorage, SWIPE); };
      row.addEventListener('touchmove', own, { passive: true });
    });
  }

  // 2. Hjelp når gjesten leter: minst to vendinger og to skjermhøyder scrolling de siste 25 sekundene, ingen trykk på 20 sekunder.
  var lastY = scrollY, lastDir = 0;
  addEventListener('scroll', function () {
    if (!plain()) return;
    var y = scrollY, d = y - lastY; lastY = y;
    if (Math.abs(d) < 3) return;
    var dir = d > 0 ? 1 : -1, now = Date.now();
    moves.push({ t: now, d: Math.abs(d), turn: lastDir !== 0 && dir !== lastDir });
    lastDir = dir;
  }, { passive: true });
  setInterval(function () {
    if (busy || !plain() || document.hidden || get(sessionStorage, HELP)) return;
    var now = Date.now();
    moves = moves.filter(function (m) { return now - m.t < 25000; });
    if (now - lastTap < 20000) return;
    var turns = 0, dist = 0;
    moves.forEach(function (m) { dist += m.d; if (m.turn) turns++; });
    if (turns < 2 || dist < innerHeight * 2) return;
    var btn = document.querySelector('.v-bar a:last-child');
    if (!btn || !btn.offsetParent) return;
    set(sessionStorage, HELP); busy = true;
    load().then(function () {
      if (!busy) return;
      var r = btn.getBoundingClientRect();
      cat.show(btn, r.left + r.width / 2, r.top, { style: 'wave' });
      cat.look(r.left + r.width / 2, r.bottom + 120);
      leaveIn(4200);
    }).catch(function () { busy = false; });
  }, 1500);
})();
