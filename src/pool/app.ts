/**
 * Kira Pool Nights: én side med ruter i adresselinjen (#/...).
 *  #/            dagene framover (meld deg på med ett trykk), det som spilles nå, siste vinnere
 *  #/join        skiltet på gata: samme som forsiden
 *  #/t/<id>      én dag: meld deg på, sjekk inn, se når du spiller, meld resultat
 *  #/t/<id>/with/<spiller>  som over, men på lag med den som delte lenken
 *  #/me          My games: profil, dagene du er påmeldt, konto for stamgjester
 *  #/host        Pim: oversikt, ukeplan, dagene framover, ekstra turnering
 *  #/host/<id>   Pim: én dag (kode, hvem som er her, endre, avlys, trekk, trykk vinner)
 *  #/tv/<id>     TV-tavla i baren
 *  #/ladder      Kira Ladder
 */
import './pool.css';
import QRCode from 'qrcode';
import * as D from './db';
import {
  FORMATS, LEVELS, LADDER_MIN, DEFAULT_MAX, DEFAULT_MIN, DEFAULT_TABLES, type Format, type Match, type Schedule,
  playable, sides, standings, leaders, roundName, winnerOf, atTables, waiting, needMore, isPast,
  START_RATING, whenText, friendPairs, samuiDay, startMs, verdict, SOLO_MS, DEFAULT_FEE,
  teamState, startPlan, hardMin, NOT, LAST_CALL_MS, CODE_OPEN_MS, GRACE_MS,
} from './model';

const root = document.getElementById('app')!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const COLORS = ['#f6c81a', '#1f6fd1', '#e23b2e', '#7a3fb0', '#ff6a2b', '#1f9d55', '#8d2b2b', '#15151a'];
const ball = (n: number) => `<span class="ball" style="--c:${COLORS[(n - 1) % 8]}"><b>${n}</b></span>`;
const joinUrl = (id: string) => `${location.origin}/pool/#/t/${id}`;
const streetUrl = () => `${location.origin}/pool/#/join`;
const NAME_KEY = 'kira-pool-name', LEVEL_KEY = 'kira-pool-level';
const savedName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };
const savedLevel = () => { try { return Number(localStorage.getItem(LEVEL_KEY)) || 2; } catch { return 2; } };
const remember = (name: string, level: number) => { try { localStorage.setItem(NAME_KEY, name); localStorage.setItem(LEVEL_KEY, String(level)); } catch { /* ok */ } };
const fmtLine = (t: D.T) => `${FORMATS.find(f => f.id === t.format)?.name ?? ''}${t.teams ? ', teams of two' : ''}`;
const capOf = (t: D.T) => (t.max ?? DEFAULT_MAX) * (t.teams ? 2 : 1);
const levelName = (n?: number) => LEVELS.find(l => l.n === n)?.name ?? LEVELS[1].name;
/** Ventetiden kan settes kortere for testing. */
const graceMs = () => { try { return Number(localStorage.getItem('kira-pool-grace-ms')) || GRACE_MS; } catch { return GRACE_MS; } };
/** Skal kvelden trekkes nå? Se startPlan: venter litt på dem som er på vei, men ikke for alltid. */
const needOf = (t: D.T) => Math.max(hardMin(t), t.min ?? DEFAULT_MIN);
function planOf(t: D.T, entries: D.Entry[], now = Date.now()) {
  return startPlan(now, startMs(t), { signed: entries.length, here: arrived(entries).length, need: needOf(t), min: hardMin(t), cap: capOf(t) }, graceMs());
}
/** Alle som har sjekket inn, i rekkefølgen de kom. */
const arrived = (entries: D.Entry[]) => D.seated({ max: 9999, teams: false }, entries);
const isToday = (t: D.T) => t.day === samuiDay();
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** «Every day at 20:00», «Fri and Sat at 20:00». */
function planText(sc: Schedule): string {
  if (!sc.on || !sc.days.length) return '';
  const order = [1, 2, 3, 4, 5, 6, 0].filter(d => sc.days.includes(d)).map(d => WEEK[d]);
  const days = order.length === 7 ? 'Every day' : order.length === 1 ? `Every ${order[0]}` : `${order.slice(0, -1).join(', ')} and ${order[order.length - 1]}`;
  return `${days} at ${sc.time}`;
}

/** Hvordan det ligger an med en dag: avlyst, spilles nå, eller hvor mange som mangler. */
function dayStatus(t: D.T, entries: D.Entry[]): { cls: string; text: string } {
  if (t.status === 'off') return { cls: 'off', text: 'Cancelled' };
  if (t.status === 'live') return { cls: 'live', text: 'Playing now' };
  if (t.status === 'done') return { cls: 'done', text: 'Played' };
  const n = entries.length, need = needMore(t, n);
  if (!n) return { cls: 'need', text: 'Be the first to sign up' };
  if (isToday(t) && Date.now() >= startMs(t) - CODE_OPEN_MS) {
    const h = arrived(entries).length, p = planOf(t, entries);
    if (p === 'short') return { cls: 'need', text: `Waiting for more players, ${h} ready` };
    if (p !== 'early') return { cls: 'on', text: `Starting soon, ${h} ready` };
    return { cls: h ? 'on' : 'need', text: `${h} ready to play, ${n - h} on the way` };
  }
  return need ? { cls: 'need', text: `${n} signed up, ${need} more needed` } : { cls: 'on', text: `Game on, ${n} signed up` };
}

/**
 * Påminnelse uten konto: kvelden legges i telefonens egen kalender med varsel en time før.
 * iPhone får kalenderfilen (Safari tilbyr å legge den til). Android får Google Kalender først, fordi
 * Google Kalender-appen ikke åpner kalenderfiler; filen ligger der som reserve.
 */
const startUtc = (t: D.T) => { const [h, m] = (t.time ?? '20:00').split(':').map(Number); return Date.parse(t.day + 'T00:00:00Z') + ((h || 20) * 60 + (m || 0)) * 60e3 - 7 * 3600e3; };
const calStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const CAL_PLACE = 'Kira Bar & Restaurant, Bophut, Koh Samui';
function icsText(t: D.T): string {
  const start = startUtc(t), txt = (s: string) => s.replace(/[\\,;]/g, c => '\\' + c);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kira Bar//Pool Nights//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${t.id}@kirabarrestaurant.com`, `DTSTAMP:${calStamp(Date.now())}`, `DTSTART:${calStamp(start)}`, `DTEND:${calStamp(start + 3 * 3600e3)}`,
    `SUMMARY:${txt('Pool at Kira: ' + t.name)}`, `LOCATION:${txt(CAL_PLACE)}`,
    `DESCRIPTION:${txt('Get the player code from Pim at the bar. ' + joinUrl(t.id))}`, `URL:${joinUrl(t.id)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${txt('Pool at Kira in one hour')}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
const googleCal = (t: D.T) => { const st = startUtc(t); return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
  action: 'TEMPLATE', text: 'Pool at Kira: ' + t.name, dates: `${calStamp(st)}/${calStamp(st + 3 * 3600e3)}`,
  details: 'Get the player code from Pim at the bar. ' + joinUrl(t.id), location: CAL_PLACE }).toString(); };
const isAndroid = /Android/i.test(navigator.userAgent);
/** Kveldene knappene gjelder, så klikket finner riktig dag. */
const calDays = new Map<string, D.T>();
/** Stor påminnelsesknapp rett etter påmelding, eller en liten lenke i lister. */
function calLink(t: D.T, cls = 'btn small ghost-dark', big = false): string {
  calDays.set(t.id, t);
  const file = `<button type="button" class="${big && !isAndroid ? 'btn' : cls}" data-cal="${t.id}">${big ? 'Remind me 1 hour before' : 'Add to calendar'}</button>`;
  const google = `<a class="${big && isAndroid ? 'btn' : big ? 'linkish dark' : cls}" href="${esc(googleCal(t))}" target="_blank" rel="noopener">${big && isAndroid ? 'Remind me in Google Calendar' : 'Google Calendar'}</a>`;
  if (!big) return isAndroid ? google : file;
  return `<div class="remind">${isAndroid ? google + `<button type="button" class="linkish dark" data-cal="${t.id}">Other calendar app</button>` : file + google}
    <p class="muted small">Your phone reminds you, even if you never open this page again. No account needed.</p></div>`;
}
/** Lager kalenderfilen ved trykk. En fil fra en ekte adresse (blob) virker bedre enn en data-lenke i Safari og Chrome. */
root.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cal]'); const t = b && calDays.get(b.dataset.cal!); if (!t) return;
  const url = URL.createObjectURL(new Blob([icsText(t)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = `kira-pool-${t.day}.ics`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
});

/** Kort om hvordan kvelden går for seg. */
const HOW = `<details class="how"><summary>How it works</summary><ol>
  <li>Sign up here for a tournament that suits you. It takes a minute.</li>
  <li>Come to Kira before the start. Busy all day? A few minutes before is fine.</li>
  <li>At the bar, order a drink or food, or pay the small price to play. Pim gives you the player code. Type it here and you are in the draw.</li>
  <li>Teams of two: pick a team-mate here, or come alone and we pair you. If your team-mate does not come, you get a new one.</li>
  <li>At the start time the TV waits a few minutes for players on the way, then draws the games. Players at the same level meet first. Kira has two tables, so two games run at once.</li>
  <li>Watch the TV. It calls your game to a table, and this page shows it too.</li>
  <li>8-ball, one frame per match. The final is best of three. A foul gives the other side ball in hand. Call the pocket on the 8 only.</li>
  <li>When the game ends, both sides tap who won. If only one side taps, it counts after three minutes. If you both say you won, Pim decides.</li>
</ol></details>`;

// ---------- lyd og tittel når kampen din er klar ----------
const baseTitle = document.title;
let actx: AudioContext | null = null;
/** Nettlesere slipper ikke gjennom lyd før du har trykket på siden én gang. */
addEventListener('pointerdown', () => {
  try { actx ??= new (window.AudioContext || (window as any).webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch { /* ingen lyd */ }
}, { passive: true });
function ping(times: number) {
  try { navigator.vibrate?.(times > 1 ? [250, 120, 250, 120, 400] : [200]); } catch { /* ok */ }
  if (!actx) return;
  for (let i = 0; i < times; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + i * 0.32;
    o.frequency.value = i % 2 ? 1175 : 880; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
    o.start(at); o.stop(at + 0.28);
  }
}

// ---------- enkel tilstand og tegning ----------
let offs: (() => void)[] = [];
let paint: () => void = () => {};
let ui: Record<string, any> = {};
function stopAll() { offs.forEach(f => f()); offs = []; }
/** Det gjesten har skrevet eller krysset av på denne siden, så det står igjen når siden tegnes på nytt. */
const typed = new Map<string, string | boolean>();
const remember_ = (e: Event) => { const el = e.target as HTMLInputElement; if (el?.id && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) typed.set(el.id, el.type === 'checkbox' ? el.checked : el.value); };
root.addEventListener('input', remember_); root.addEventListener('change', remember_);
/** Glem et felt (etter at det er sendt og skal stå tomt). */
const forget = (...ids: string[]) => ids.forEach(id => typed.delete(id));
/** Tegner på nytt uten å miste det du skriver i et felt. */
function render(html: string) {
  const a = document.activeElement as HTMLInputElement | null;
  const keep = a && a.id ? { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd } : null;
  root.innerHTML = html;
  for (const [id, v] of typed) { const el = document.getElementById(id) as HTMLInputElement | null; if (!el) continue; if (typeof v === 'boolean') el.checked = v; else el.value = v; }
  if (keep) {
    const el = document.getElementById(keep.id) as HTMLInputElement | null;
    if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch { /* ok */ } }
  }
  root.querySelectorAll<HTMLImageElement>('img[data-qr]').forEach(async img => {
    img.src = await QRCode.toDataURL(img.dataset.qr!, { margin: 1, width: 480, color: { dark: '#2a1c14', light: '#ffffff' } });
  });
}
const top = (title: string, back = '#/') => `
  <header class="top"><a class="brand" href="${back}">Kira <i>Pool Nights</i></a>${title ? `<span class="sub">${esc(title)}</span>` : '<a class="sub" href="#/me">My games</a>'}</header>`;
const fail = (e: unknown) => { ui.err = e instanceof Error ? e.message.replace(/^Firebase: /, '') : String(e); paint(); };
const errBox = () => (ui.err ? `<p class="err" role="alert">${esc(ui.err)}</p>` : '');
/** Husker om en sammenleggbar boks er åpen, så den ikke lukker seg når siden tegnes på nytt. */
root.addEventListener('click', e => {
  const s = (e.target as HTMLElement).closest('summary'); const d = s?.parentElement as HTMLDetailsElement | null;
  if (d?.dataset.k) ui[d.dataset.k] = !d.open;
}, true);
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? '';
const checked = (id: string) => !!(document.getElementById(id) as HTMLInputElement | null)?.checked;

/** Følger dagene framover og hvem som er påmeldt hver av dem. */
type Day = { t: D.T; entries: D.Entry[] };
function watchDays(cb: (days: Day[]) => void): () => void {
  let list: D.T[] = []; const ents = new Map<string, D.Entry[]>(), subs = new Map<string, () => void>();
  const emit = () => cb(list.map(t => ({ t, entries: ents.get(t.id) ?? [] })));
  const off = D.watchUpcoming(x => {
    list = x;
    for (const [id, f] of subs) if (!x.some(t => t.id === id)) { f(); subs.delete(id); ents.delete(id); }
    for (const t of x) if (!subs.has(t.id)) subs.set(t.id, D.watchEntries(t.id, e => { ents.set(t.id, e); emit(); }));
    emit();
  });
  return () => { off(); subs.forEach(f => f()); };
}

/** Profilen telefonen husker: fra databasen hvis den finnes, ellers fra forrige påmelding på denne telefonen. */
async function profile(): Promise<{ name: string; level: number }> {
  const p = await D.myPlayer().catch(() => null);
  return { name: p?.name ?? savedName(), level: p?.level ?? savedLevel() };
}

// ---------- ruter ----------
/** Testperiode: bare Pim og eieren (innlogget som vert) ser turneringen. Sett til false når den skal åpnes for alle. */
const PREVIEW = true;
/** Teller som øker for hver sidebytte, så en side som venter på nettet ikke starter etter at du har gått videre. */
let routeGen = 0;
async function route() {
  const gen = ++routeGen;
  stopAll(); ui = {}; typed.clear(); paint = () => {}; root.onclick = null; root.onsubmit = null; root.onchange = null; document.title = baseTitle;
  // Vert som åpner innloggingslenken fra e-posten: fullfør, og gå til vertsiden.
  if (D.isHostLink()) {
    await D.finishHostLink(() => prompt('Type your email again to finish signing in'))
      .catch(e => { ui.err = 'That sign-in link did not work. Ask for a new one.'; console.warn(e); history.replaceState(null, '', location.pathname + '#/host'); });
  }
  const [, page, id, sub, arg] = (location.hash.replace(/^#\/?/, '/') || '/').split('/');
  document.body.className = page === 'tv' ? 'tv' : '';
  if (PREVIEW && page !== 'host' && (!(await D.hasAccountSession()) || !(await D.isHost()))) {
    if (gen !== routeGen) return;
    document.body.className = 'preview';
    return render(`${top('Host', '#/host')}<main class="wrap"><div class="card"><strong>Coming soon</strong>
      <p class="muted">Pool nights at Kira are being set up. Ask Pim at the bar.</p>
      <a class="btn small ghost-dark" href="/">Kira Bar &amp; Restaurant</a></div>
      <a class="btn quiet on-dark" href="#/host">Team sign-in</a></main>`);
  }
  await D.me();
  if (gen !== routeGen) return;
  if (page === 't' && id) return player(id, sub === 'with' ? arg ?? '' : '');
  if (page === 'me') return mePage();
  if (page === 'host' && id) return hostTournament(id);
  if (page === 'host') return hostHome();
  if (page === 'tv' && id) return tv(id);
  if (page === 'ladder') return ladder();
  return home();
}
addEventListener('hashchange', route);

// ---------- forsiden: dagene framover ----------
function home() {
  let loaded = false, days: Day[] = [], recent: D.T[] = [], sc: Schedule | null = null, me = { name: '', level: 2 };
  profile().then(p => { me = p; paint(); });
  paint = () => {
    const myId = D.uid();
    const live = days.filter(d => d.t.status === 'live');
    const upcoming = days.filter(d => d.t.status === 'signup' || d.t.status === 'off');
    const done = recent.filter(t => t.status === 'done').slice(0, 8);
    const row = ({ t, entries }: Day) => {
      const st = dayStatus(t, entries), mine = entries.find(e => e.id === myId);
      const action = t.status === 'off' ? '' : mine ? `<span class="tag in">${mine.in ? 'Ready' : 'You\'re in'}</span>`
        : me.name ? `<button class="btn small" data-act="quick" data-id="${t.id}">Join</button>` : `<a class="btn small" href="#/t/${t.id}">Sign up</a>`;
      return `<li class="day ${st.cls}"><a href="#/t/${t.id}"><strong>${esc(whenText(t))}</strong>
        <span>${esc(t.name)}. ${fmtLine(t)}</span><span class="st">${st.text}</span></a>${action}</li>`;
    };
    render(`${top('')}
      <main class="wrap">
        <h1 class="hero">Pool nights at Kira</h1>
        <p class="lead">Sign up now, come back at the start time, and play someone at your own level on Kira's two tables.</p>
        ${live.map(({ t }) => `<a class="card link big now" href="#/t/${t.id}"><span class="tag live">Playing now</span><strong>${esc(t.name)}</strong><span class="muted">Follow the games and see when you play</span></a>`).join('')}
        ${me.name ? `<p class="on-dark small">Signed up as <b>${esc(me.name)}</b> (${esc(levelName(me.level))}). Tap Join to sign up for a day. <a href="#/me">Change</a></p>` : ''}
        ${errBox()}
        ${!loaded ? '<p class="muted on-dark">Loading the coming days</p>' : upcoming.length ? `<h2>Coming up</h2>${sc && planText(sc) ? `<p class="on-dark small">${esc(planText(sc))}</p>` : ''}<ul class="days">${upcoming.map(row).join('')}</ul>`
          : live.length ? '' : `<div class="card"><strong>No tournament planned right now</strong><p class="muted">Ask Pim at the bar when the next one is, or check back here.</p></div>`}
        ${HOW}
        <div class="two"><a class="btn ghost" href="#/me">My games</a><a class="btn ghost" href="#/ladder">Kira Ladder</a></div>
        ${done.length ? `<h2>Last winners</h2><ul class="plain">${done.map(t => `<li><a href="#/t/${t.id}">${esc(t.name)}${t.day ? `, ${esc(t.day.slice(8))}.${esc(t.day.slice(5, 7))}` : ''}</a><span>${esc(t.entrants.find(e => e.id === t.champion)?.name ?? '')}</span></li>`).join('')}</ul>` : ''}
        <p class="foot"><a href="/">Back to Kira Bar</a> <a href="#/host">Host</a></p>
      </main>`);
  };
  paint();
  offs.push(watchDays(d => { days = d; loaded = true; paint(); }));
  offs.push(D.watchRecent(t => { recent = t; paint(); }));
  offs.push(D.watchSchedule(s => { sc = s; paint(); }));
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'quick') {
      ui.err = ''; b.setAttribute('disabled', '');
      // Til dagen etterpå, så gjesten ser påminnelsesknappen og laget sitt.
      await D.join(b.dataset.id!, me.name, me.level).then(() => { location.hash = `#/t/${b.dataset.id}`; }, fail);
    }
  };
}

// ---------- spiller: én dag ----------
function player(tid: string, withId: string) {
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [], loaded = false, lastCall = '';
  ui.name = savedName(); ui.level = savedLevel(); ui.withId = withId;
  profile().then(p => { if (p.name && !ui.name) ui.name = p.name; if (p.level) ui.level = p.level; paint(); });
  const shareUrl = () => `${joinUrl(tid)}/with/${D.uid()}`;
  /** Lyd, vibrasjon og tittel når kampen din er klar. Siden må være åpen; uten det kan vi ikke nå telefonen. */
  const callOut = () => {
    if (!t || t.status !== 'live') { document.title = baseTitle; return; }
    const me = t.entrants.find(e => e.members.includes(D.uid())); if (!me) return;
    const on = atTables(t).find(m => sides(t!, m).includes(me.id));
    const next = waiting(t)[0], isNext = !!next && sides(t, next).includes(me.id);
    const key = on ? 'now:' + on.id : isNext ? 'next:' + next.id : '';
    document.title = on ? `Table ${on.table}: your match is on` : isNext ? 'You are next' : baseTitle;
    if (key && key !== lastCall) ping(on ? 4 : 1);
    lastCall = key;
  };
  paint = () => {
    if (!loaded) return render(`${top('')}<main class="wrap"><p class="muted on-dark">Loading</p></main>`);
    if (!t) return render(`${top('')}<main class="wrap"><div class="card"><strong>This tournament is gone</strong><p><a href="#/">See what is on</a></p></div></main>`);
    const myId = D.uid();
    const mine = entries.find(e => e.id === myId);
    const when = whenText(t), st = dayStatus(t, entries), today = isToday(t);
    const head = `<h1 class="title">${esc(t.name)}</h1><p class="muted on-dark">${t.status === 'signup' && when ? esc(when) + '. ' : ''}${fmtLine(t)}</p>
      ${t.status === 'signup' ? `<p class="status ${st.cls}">${st.text}</p>` : ''}`;
    let body = '';
    if (t.status === 'off') {
      body = `<div class="card"><strong>${isPast(t) ? 'This day is over' : 'Cancelled'}</strong><p class="muted">${isPast(t) ? 'It was not played.' : 'Pim has cancelled this day.'} <a href="#/">See the other days</a></p></div>`;
    } else if (t.status === 'signup') {
      const cap = capOf(t), here = arrived(entries), at = startMs(t), now = Date.now();
      const nameById = (id?: string) => entries.find(e => e.id === id)?.name ?? '';
      const pairs = friendPairs(entries);
      const time = esc(t.time ?? '');
      const invited = entries.find(e => e.id === ui.withId && e.id !== myId);
      const invitedFree = !!invited && !teamState(entries, invited.id, pairs).sure;
      if (!mine) {
        body = `
        <form class="card" data-act="join">
          <label for="nick" class="label">What should we call you?</label>
          <input id="nick" maxlength="20" autocomplete="nickname" placeholder="Nickname" value="${esc(ui.name)}" required>
          <span class="label" id="lvl-l">How good are you at pool?</span>
          <div class="levels" role="radiogroup" aria-labelledby="lvl-l">${LEVELS.map(l => `<button type="button" role="radio" aria-checked="${ui.level === l.n}" class="lvl ${ui.level === l.n ? 'on' : ''}" data-act="lvl" data-n="${l.n}"><strong>${l.name}</strong><span>${l.note}</span></button>`).join('')}</div>
          <p class="muted small">Be honest, it only decides who you meet first. After a few games your real level shows.</p>
          ${t.teams ? (invited && invitedFree
            ? `<p class="mate">You play on a team with <b>${esc(invited.name)}</b>. <button type="button" class="linkish dark" data-act="solo">Match me with someone else</button></p>`
            : `<p class="muted small">Teams of two. Come alone and we pair you with someone, or pick a team-mate after you sign up.</p>`) : ''}
          <p class="muted small">Signing up is free. ${esc(playRule(t))} Only your nickname shows on the board.</p>
          ${errBox()}<button class="btn" type="submit">Sign me up</button>
        </form>`;
      } else {
        const pos = here.findIndex(e => e.id === myId) + 1;
        const left = Math.max(0, cap - here.length);
        const started = now >= at;
        if (mine.in) {
          body = `
        <div class="card center ok"><span class="small caps">You are in</span>
          <strong class="big-name">${pos <= cap ? `Ready to play, ${esc(mine.name)}` : `Waiting list, number ${pos - cap}`}</strong>
          <p class="muted">${pos <= cap ? '' : 'You play if someone drops out. '}The TV in the bar draws the games${t.time ? ` at ${time}` : ' soon'} and shows your table. This page shows it too.</p></div>`;
        } else {
          const need = needMore(t, entries.length);
          const onLine = today ? '' : need ? `It is on when ${need} more sign up. Check back here or under My games.` : 'Enough players have signed up, so it is on.';
          const codeOpen = ui.openCode ?? (today && now >= at - CODE_OPEN_MS);
          const codeBox = today ? `
          <details class="codebox" data-k="openCode" ${codeOpen ? 'open' : ''}><summary>At Kira now? Type the player code</summary>
            <form data-act="checkin">
              <label class="sr" for="code">Player code</label>
              <div class="row"><input id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="Player code" required><button class="btn small" type="submit">OK</button></div>
              ${left <= 4 ? `<p class="muted small">${left ? `${left} of ${cap} spots left. They go in the order people type the code.` : 'All spots are taken. Type the code anyway and you are first on the waiting list.'}</p>` : ''}
              ${errBox()}</form></details>` : errBox();
          body = `
        <div class="card"><span class="small caps">You are signed up</span>
          <strong class="card-title">${started ? `It starts now, ${esc(mine.name)}` : `See you ${today ? `today at ${time}` : esc(when)}, ${esc(mine.name)}`}</strong>
          <p class="muted">${started
            ? `Get the player code from Pim at the bar in the next few minutes and you are in the draw.`
            : `Come to Kira before ${time}. ${(t.fee ?? DEFAULT_FEE) > 0 ? `When you order a drink or food, or pay ${t.fee ?? DEFAULT_FEE} baht, Pim gives you the player code.` : 'Pim gives you the player code at the bar.'} Busy until then? Come a few minutes before the start, that is fine.`}</p>
          ${onLine ? `<p class="muted small">${onLine}</p>` : ''}
          ${codeBox}
          </div>
          ${today && started ? '' : `<div class="card"><strong class="card-title">Don't forget ${esc(today ? 'tonight' : when)}</strong>${calLink(t, '', true)}</div>`}`;
        }
        if (t.teams) body += teamCard(entries, mine, pairs, shareUrl());
        body += `<button class="btn quiet on-dark" data-act="leave">${mine.in ? 'Leave this day' : 'I cannot come after all'}</button>`;
      }
      body += `<h2>${t.teams ? 'Teams so far' : today ? `${here.length} ready to play` : `${entries.length} signed up`}</h2>
        ${lineup(t, entries)}${HOW}`;
    } else {
      body = myStatus(t, reports, myId, !!mine) + board(t, false);
    }
    render(`${top('')}<main class="wrap">${head}${body}<div class="two"><a class="btn ghost" href="#/">All days</a><a class="btn ghost" href="#/ladder">Kira Ladder</a></div></main>`);
  };
  paint();
  const clock = setInterval(() => paint(), 30e3); offs.push(() => clearInterval(clock));
  offs.push(D.watchTournament(tid, x => { t = x; loaded = true; callOut(); paint(); }));
  offs.push(D.watchEntries(tid, x => { entries = x; paint(); }));
  offs.push(D.watchReports(tid, x => { reports = x; paint(); if (host) autoApply(tid, t, reports); }));
  let host = false; D.isHost().then(h => { host = h; if (h) autoApply(tid, t, reports); });
  const keepNick = () => { const n = document.getElementById('nick') as HTMLInputElement | null; if (n) ui.name = n.value; };
  root.onsubmit = async e => {
    e.preventDefault(); ui.err = '';
    const act = (e.target as HTMLElement).dataset.act;
    if (act === 'join') {
      keepNick(); const name = String(ui.name).trim();
      if (!name) return;
      remember(name, ui.level);
      const mate = t?.teams && entries.some(x => x.id === ui.withId) && !teamState(entries, ui.withId).sure ? ui.withId : '';
      await D.join(tid, name, ui.level, mate).catch(fail);
    }
    if (act === 'checkin') await D.checkIn(tid, val('code')).then(() => ping(1), fail);
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'lvl') { keepNick(); ui.level = Number(b.dataset.n); paint(); }
    if (act === 'solo') { keepNick(); ui.withId = ''; if (entries.some(x => x.id === D.uid())) await D.setMate(tid, '').catch(fail); paint(); }
    if (act === 'mate') { ui.withId = ''; await D.setMate(tid, b.dataset.id ?? '').catch(fail); }
    if (act === 'share') {
      const url = shareUrl();
      try { if (navigator.share) await navigator.share({ title: 'Pool at Kira', text: 'Play on my team at Kira', url }); else { await navigator.clipboard.writeText(url); ui.copied = true; paint(); } } catch { /* avbrutt */ }
    }
    if (act === 'leave' && confirm('Leave this day? Your spot goes to someone else.')) await D.leave(tid).catch(fail);
    if (act === 'report') await D.report(tid, b.dataset.m!, b.dataset.w!).catch(fail);
  };
}

/**
 * Laget ditt: hvem du spiller med, hvem som har spurt deg, og hvem som er ledige.
 * En forespørsel gjelder til den andre sier nei, så ingen står uten lag fordi noen ikke svarte.
 */
function teamCard(entries: D.Entry[], mine: D.Entry, pairs: [string, string][], share: string): string {
  const s = teamState(entries, mine.id, pairs);
  const nm = (id: string) => esc(entries.find(e => e.id === id)?.name ?? '');
  const also = s.mate && s.askedBy.length ? `<p class="muted small">${s.askedBy.map(nm).join(' and ')} also asked you. ${s.askedBy.map(id => `<button class="linkish dark" data-act="mate" data-id="${id}">Team up with ${nm(id)}</button>`).join(' ')}</p>` : '';
  const late = (id: string) => `If ${nm(id)} does not come, you get a new team-mate at the start.`;
  if (s.mate && s.sure) return `
        <div class="card"><span class="small caps">Your team</span><strong class="big-name">${esc(mine.name)} &amp; ${nm(s.mate)}</strong>
          <p class="muted small">${late(s.mate)}</p>${also}
          <button class="btn quiet" data-act="mate" data-id="${NOT + s.mate}">Change team-mate</button></div>`;
  if (s.mate && s.mine) return `
        <div class="card"><span class="small caps">Your team</span><strong class="big-name">${esc(mine.name)} &amp; ${nm(s.mate)}</strong>
          <p class="muted small">You asked ${nm(s.mate)}. You play together unless ${nm(s.mate)} says no. ${late(s.mate)}</p>${also}
          <button class="btn quiet" data-act="mate" data-id="">Pick someone else</button></div>`;
  if (s.mate) return `
        <div class="card"><span class="small caps">Your team</span><strong class="card-title">${nm(s.mate)} wants to team up with you</strong>
          <p class="muted small">If you do nothing, you play together.</p>
          <div class="two"><button class="btn" data-act="mate" data-id="${s.mate}">Yes, team up</button><button class="btn ghost-dark" data-act="mate" data-id="${NOT + s.mate}">No thanks</button></div>${also}</div>`;
  const lost = s.lost === 'gone' ? 'Your team-mate has left this day.' : s.lost === 'other' ? `${nm(s.lostId)} is playing with someone else.` : s.lost === 'no' ? `${nm(s.lostId)} is not on your team any more.` : '';
  const free = entries.filter(e => e.id !== mine.id && !e.id.startsWith('g_') && e.mate !== NOT + mine.id && !pairs.some(p => p.includes(e.id)));
  const asked = (id: string) => s.askedBy.includes(id);
  return `
        <div class="card"><span class="small caps">Your team</span><strong class="card-title">Pick a team-mate, or come alone</strong>
          ${lost ? `<p class="mate">${lost}</p>` : ''}
          <p class="muted small">Alone at the start? We pair you with someone, so the teams are even.</p>
          ${free.length ? `<span class="label">Looking for a team-mate</span><ul class="roster pick">${free.map(e => `<li><span>${esc(e.name)}<small>${levelName(e.level)}${asked(e.id) ? ', asked you' : ''}</small></span><button class="pill" data-act="mate" data-id="${e.id}">${asked(e.id) ? 'Team up' : 'Ask'}</button></li>`).join('')}</ul>` : ''}</div>
        <div class="card qr-card"><img data-qr="${share}" alt="QR code for your team-mate" width="140" height="140">
          <div><strong>Playing with a friend?</strong><p class="muted small">Let your friend scan this and sign up. Then you are on a team together.</p>
          <button class="btn small ghost-dark" data-act="share">${ui.copied ? 'Link copied' : 'Send the link'}</button></div></div>`;
}

/** Hvem som er påmeldt. På lag vises parene sammen og de som er alene for seg. Fylt prikk = har spillerkoden. */
function lineup(t: D.T, entries: D.Entry[], cls = ''): string {
  if (!entries.length) return '<div class="chips"><span class="muted on-dark">No one yet. Be the first.</span></div>';
  if (!t.teams) {
    const here = arrived(entries), away = entries.filter(e => !e.in);
    return `<div class="chips ${cls}">${[...here.map((e, i) => `<span class="chip">${ball(i + 1)}${esc(e.name)}</span>`), ...away.map(e => `<span class="chip away"><span class="dot"></span>${esc(e.name)}</span>`)].join('')}</div>`;
  }
  const byId = new Map(entries.map(e => [e.id, e]));
  const mark = (e: D.Entry) => `<span class="dot ${e.in ? 'in' : ''}"></span>`;
  const pairs = friendPairs(entries), taken = new Set(pairs.flat());
  const pc = pairs.map(([a, b]) => { const A = byId.get(a)!, B = byId.get(b)!; return `<span class="chip pair ${A.in && B.in ? '' : 'away'}">${mark(A)}${esc(A.name)} &amp; ${mark(B)}${esc(B.name)}</span>`; });
  const solo = entries.filter(e => !taken.has(e.id)).map(e => `<span class="chip ${e.in ? '' : 'away'}">${mark(e)}${esc(e.name)}</span>`);
  return `${pc.length ? `<div class="chips ${cls}">${pc.join('')}</div>` : ''}
    ${solo.length ? `<p class="muted on-dark small">${pc.length ? 'Alone so far, paired at the start.' : 'Everyone is alone so far. Teams are made at the start.'}</p><div class="chips ${cls}">${solo.join('')}</div>` : ''}
    <p class="muted on-dark small">A filled dot means they have the player code.</p>`;
}

const nameOf = (t: D.T, id: string) => (id === 'bye' ? 'Free pass' : t.entrants.find(e => e.id === id)?.name ?? '');

/** Spillerens egen boks: spiller du nå (og ved hvilket bord), når er du neste, eller er du ute? */
function myStatus(t: D.T, reports: D.Report[], myId: string, signedUp = false): string {
  const me = t.entrants.find(e => e.members.includes(myId));
  if (t.status === 'done') {
    const champ = nameOf(t, t.champion ?? '');
    return `<div class="card gold center"><span class="small caps">Champion of the night</span><strong class="big-name">${esc(champ)}</strong>${me && me.id === t.champion ? '<p>That is you. Well played!</p>' : ''}</div>`;
  }
  if (!me) return signedUp
    ? `<div class="card"><strong>The games started without you</strong><p class="muted">You had signed up, but did not have the player code when the TV drew the games${t.time ? ` at ${esc(t.time)}` : ''}. Talk to Pim at the bar, and sign up for the next one.</p><a class="btn small ghost-dark" href="#/">See the next days</a></div>`
    : `<div class="card"><strong>Sign-up is closed</strong><p class="muted">Follow the games below.</p></div>`;
  const on = atTables(t).find(m => sides(t, m).includes(me.id));
  if (on) {
    const [a, b] = sides(t, on); const opp = a === me.id ? b : a;
    const mine = reports.find(r => r.match === on.id && r.by === myId);
    return `<div class="card now"><span class="small caps">Your match is on now</span>
      <strong class="table-no">Table ${on.table}</strong>
      <strong class="big-name">${esc(me.name)} v ${esc(nameOf(t, opp))}</strong>
      ${verdict(t, on, reports).kind === 'dispute' ? '<p><b>You both said you won.</b> Pim decides. If it was a draw, you play the game again.</p>' : mine ? `<p>You said ${esc(nameOf(t, mine.winner))} won. Waiting for ${esc(nameOf(t, opp))}. If they do not answer within three minutes, your result counts.</p>` : `
      <p>When the game is over, tap who won.</p>
      <div class="two"><button class="btn" data-act="report" data-m="${on.id}" data-w="${me.id}">${me.members.length > 1 ? 'We won' : 'I won'}</button>
      <button class="btn ghost-dark" data-act="report" data-m="${on.id}" data-w="${opp}">${esc(nameOf(t, opp))} won</button></div>`}
      ${errBox()}</div>`;
  }
  const w = waiting(t), i = w.findIndex(m => sides(t, m).includes(me.id));
  if (i >= 0) return `<div class="card"><span class="small caps">Your next match</span><strong class="big-name">${i === 0 ? 'You are next' : `${i} games before you`}</strong><p class="muted">Against ${esc(nameOf(t, sides(t, w[i]).find(x => x !== me.id) ?? ''))}. Stay close to the tables and watch the TV.</p></div>`;
  if (t.format === 'king') {
    const pos = (t.queue ?? []).indexOf(me.id);
    return `<div class="card"><span class="small caps">King of the table</span><strong class="big-name">${pos >= 0 ? `${pos + 1} in the queue` : 'Waiting'}</strong></div>`;
  }
  if (!playable(t).length) return `<div class="card"><strong>All games are played</strong><p class="muted">Pim is settling the tie at the top.</p></div>`;
  const later = t.matches.some(m => !winnerOf(t, m) && sides(t, m).includes(me.id));
  return later ? `<div class="card"><strong>You play the winner of another game</strong><p class="muted">Keep this page open, it updates by itself.</p></div>`
    : `<div class="card"><strong>Out this time</strong><p class="muted">Stay for the final. Every win still counts on the Kira Ladder.</p></div>`;
}

/** Kampoppsettet: utslag i runder, alle mot alle som tabell, King of the table som kø. */
function board(t: D.T, host: boolean, pending?: { m: string; w: string }, reports: D.Report[] = []): string {
  const live = t.status === 'live';
  const nextId = live ? waiting(t)[0]?.id : undefined;
  const side = (m: Match, id: string, other: string) => {
    const name = nameOf(t, id) || 'Waiting';
    const win = m.winner || winnerOf(t, m);
    const cls = win ? (win === id ? 'won' : 'lost') : '';
    const can = host && !m.winner && id && other && id !== 'bye' && other !== 'bye';
    const claim = reports.filter(r => r.match === m.id && r.winner === id).length;
    return can ? `<button class="side ${cls}" data-act="pick" data-m="${m.id}" data-w="${id}">${esc(name)}${claim ? `<em>${claim === 1 ? 'reported' : 'both agree'}</em>` : ''}</button>`
      : `<span class="side ${cls}">${esc(name)}</span>`;
  };
  const card = (m: Match) => {
    const [a, b] = sides(t, m);
    if (a === 'bye' || b === 'bye') return '';
    const atTable = live && m.table && !m.winner;
    const flag = atTable ? `<span class="flag">Table ${m.table}</span>` : m.id === nextId ? '<span class="flag next">Next</span>' : '';
    const confirm = host && ui.saving === m.id ? '<div class="confirm"><span>Saving</span></div>' : pending && pending.m === m.id ? `<div class="confirm"><span>${esc(nameOf(t, pending.w))} won?</span><button class="btn small" data-act="confirm">Yes</button><button class="btn small quiet" data-act="cancel">Cancel</button></div>` : '';
    return `<div class="match ${atTable ? 'is-now' : ''}">${flag}${side(m, a, b)}${side(m, b, a)}${confirm}</div>`;
  };
  if (t.format === 'roundrobin') {
    const st = standings(t);
    return `<h2>Table</h2><table class="table"><thead><tr><th>#</th><th>Player</th><th>W</th><th>L</th></tr></thead><tbody>
      ${st.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${s.w}</td><td>${s.l}</td></tr>`).join('')}</tbody></table>
      <h2>Games</h2><div class="matches">${t.matches.map(card).join('')}</div>`;
  }
  if (t.format === 'king') {
    const st = standings(t).filter(s => s.w || s.l);
    if (t.status === 'done') return st.length ? `<h2>Wins tonight</h2><table class="table"><tbody>${st.map(s => `<tr><td>${esc(s.name)}</td><td>${s.w}</td></tr>`).join('')}</tbody></table>` : '';
    return `<h2>At the table</h2><div class="matches">${t.matches.filter(m => !m.winner).map(card).join('') || '<p class="muted on-dark">No one waiting</p>'}</div>
      <h2>Queue</h2><div class="chips">${(t.queue ?? []).map((id, i) => `<span class="chip">${ball(i + 1)}${esc(nameOf(t, id))}</span>`).join('') || '<span class="muted on-dark">Empty</span>'}</div>
      ${st.length ? `<h2>Wins tonight</h2><table class="table"><tbody>${st.map(s => `<tr><td>${esc(s.name)}</td><td>${s.w}</td></tr>`).join('')}</tbody></table>` : ''}`;
  }
  const rounds = [...new Set(t.matches.map(m => m.round))];
  return rounds.map(r => {
    const ms = t.matches.filter(m => m.round === r).map(card).join('');
    return ms ? `<h2>${roundName(t, r)}</h2><div class="matches">${ms}</div>` : '';
  }).join('');
}

/**
 * Begge sider har meldt samme vinner: lagre uten at Pim trenger å trykke.
 * Kjører på alle skjermer der verten er innlogget (vertsiden, TV-tavla, spillersiden), siden bare verten får skrive rangering.
 */
const applying = new Set<string>();
/** Hvor lenge én melding står alene før den godtas. Kan settes kortere i testene. */
const soloMs = () => { try { return Number(localStorage.getItem('kira-pool-solo-ms')) || SOLO_MS; } catch { return SOLO_MS; } };
/**
 * Lagrer resultater uten at Pim trenger å trykke: når begge sider melder samme vinner,
 * eller når bare én side har meldt og den andre ikke har sagt imot på tre minutter.
 * Kjører på skjermer der verten er innlogget (TV-tavla og Pims sider), siden bare verten får skrive rangering.
 */
function autoApply(tid: string, t: D.T | null, reports: D.Report[]) {
  if (!t || t.status !== 'live') return;
  for (const m of playable(t)) {
    const key = tid + '/' + m.id;
    if (applying.has(key)) continue;
    const v = verdict(t, m, reports, Date.now(), soloMs());
    if (v.kind === 'agree' || v.kind === 'solo') { applying.add(key); D.decide(tid, m.id, v.winner).catch(e => { applying.delete(key); console.warn(e); }); }
  }
}
/** Kamper der begge sider sier de vant. Pim avgjør. */
const disputes = (t: D.T | null, reports: D.Report[]): Match[] =>
  t && t.status === 'live' ? playable(t).filter(m => verdict(t, m, reports).kind === 'dispute') : [];

/** Pims boks for en uenighet: hvem vant, eller uavgjort og spill på nytt. */
function disputeBox(t: D.T, m: Match): string {
  const [a, b] = sides(t, m);
  return `<div class="card alert" role="alert"><span class="small caps">${m.table ? `Table ${m.table}: ` : ''}both sides say they won</span>
    <strong class="big-name">${esc(nameOf(t, a))} v ${esc(nameOf(t, b))}</strong>
    <p class="muted">Ask them, then tap the winner. A draw means they play the game again.</p>
    <div class="two"><button class="btn" data-act="judge" data-m="${m.id}" data-w="${a}">${esc(nameOf(t, a))} won</button>
    <button class="btn" data-act="judge" data-m="${m.id}" data-w="${b}">${esc(nameOf(t, b))} won</button></div>
    <button class="btn ghost-dark" data-act="replay" data-m="${m.id}">Draw, play again</button></div>`;
}
/** Felles for Pims knapper på en uenighet. */
async function judge(tid: string, b: HTMLElement) {
  if (b.dataset.act === 'judge') { applying.add(tid + '/' + b.dataset.m); await D.decide(tid, b.dataset.m!, b.dataset.w!).catch(fail); }
  if (b.dataset.act === 'replay') await D.replayMatch(tid, b.dataset.m!).catch(fail);
}

/** Avslutning: knapp for å avslutte, og valg av vinner når flere deler førsteplassen. */
function crownBox(t: D.T): string {
  const top = leaders(t), allPlayed = !playable(t).length;
  const label = t.format === 'king' ? 'Finish the night' : 'End early';
  if (!top.length) return `<p class="muted on-dark small">Finish the night shows up after the first result.</p>`;
  if (top.length > 1 && (ui.crown || allPlayed)) return `<div class="card"><strong>Tie at the top</strong>
    <p class="muted">${top.map(s => esc(s.name)).join(', ')} have the same record. Let them play a decider, then tap the winner.</p>
    <div class="chips">${top.map(s => `<button class="btn small" data-act="crown" data-id="${s.id}">${esc(s.name)}</button>`).join('')}</div>
    ${ui.crown && !allPlayed ? '<button class="btn quiet" data-act="nocrown">Keep playing</button>' : ''}</div>`;
  return `<button class="btn ghost" data-act="finish">${label}</button>`;
}

// ---------- My games: profil, påmeldinger, konto ----------
function mePage() {
  let loaded = false, days: Day[] = [], mine: D.Player | null = null;
  ui.tab = 'make';
  D.myPlayer().then(p => { mine = p; ui.name = p?.name ?? savedName(); ui.level = p?.level ?? savedLevel(); paint(); });
  ui.name = savedName(); ui.level = savedLevel();
  paint = () => {
    const myId = D.uid(), email = D.accountEmail();
    const myDays = days.filter(d => d.entries.some(e => e.id === myId) && d.t.status !== 'done');
    const dayRow = ({ t, entries }: Day) => {
      const st = dayStatus(t, entries), me = entries.find(e => e.id === myId)!;
      return `<li class="day ${st.cls}"><a href="#/t/${t.id}"><strong>${esc(whenText(t))}</strong><span>${esc(t.name)}${me.in ? '. Ready to play' : ''}</span><span class="st">${st.text}</span></a>
        ${t.status === 'signup' ? calLink(t, 'btn small ghost-dark cal') : ''}</li>`;
    };
    const acct = email ? `
      <div class="card"><span class="small caps">Your account</span><strong>${esc(email)}</strong>
        <p class="muted small">Sign in with this email and password on any phone and your games and rating come with you.</p>
        <button class="btn quiet" data-act="out">Sign out on this phone</button></div>` : `
      <form class="card" data-act="${ui.tab}"><span class="small caps">Playing here often?</span>
        <strong class="card-title">${ui.tab === 'make' ? 'Keep your games on any phone' : 'Sign in to your account'}</strong>
        <p class="muted small">${ui.tab === 'make' ? 'Make an account with email and a password. Your games and rating so far come with you. We only use your email to sign you in, and it never shows on the board.' : 'Use the email and password you made the account with.'}</p>
        <label class="label" for="aemail">Email</label><input id="aemail" type="email" autocomplete="email" required>
        <label class="label" for="apw">Password</label><input id="apw" type="password" minlength="6" autocomplete="${ui.tab === 'make' ? 'new-password' : 'current-password'}" required>
        ${ui.sentReset ? '<p class="muted small">If there is an account with that email, a link to set a new password is on its way.</p>' : ''}
        ${errBox()}<button class="btn" type="submit">${ui.tab === 'make' ? 'Make my account' : 'Sign in'}</button>
        <div class="row-links"><button type="button" class="linkish dark" data-act="tab">${ui.tab === 'make' ? 'I already have an account' : 'Make a new account'}</button>
        ${ui.tab === 'in' ? '<button type="button" class="linkish dark" data-act="reset">Forgot password</button>' : ''}</div>
      </form>`;
    render(`${top('My games')}<main class="wrap">
      <h1 class="hero">My games</h1>
      <form class="card" data-act="profile"><span class="small caps">On the board as</span>
        <label class="sr" for="nick">Nickname</label><input id="nick" maxlength="20" autocomplete="nickname" placeholder="Nickname" value="${esc(ui.name)}" required>
        <div class="levels" role="radiogroup" aria-label="Your level">${LEVELS.map(l => `<button type="button" role="radio" aria-checked="${ui.level === l.n}" class="lvl ${ui.level === l.n ? 'on' : ''}" data-act="lvl" data-n="${l.n}"><strong>${l.name}</strong><span>${l.note}</span></button>`).join('')}</div>
        <button class="btn small" type="submit">${ui.saved ? 'Saved' : 'Save'}</button></form>
      ${mine && (mine.played ?? 0) > 0 ? `<div class="card"><div class="stats"><span><b>${mine.wins ?? 0}</b>wins</span><span><b>${mine.losses ?? 0}</b>losses</span><span><b>${mine.titles ?? 0}</b>titles</span><span><b>${(mine.played ?? 0) >= LADDER_MIN ? mine.rating ?? START_RATING : '-'}</b>rating</span></div></div>` : ''}
      <h2>Days you signed up for</h2>
      ${!loaded ? '<p class="muted on-dark">Loading</p>' : myDays.length ? `<ul class="days">${myDays.map(dayRow).join('')}</ul><p class="on-dark small">Add a day to your calendar and your phone reminds you an hour before.</p>` : '<p class="on-dark">None yet. <a href="#/">See the coming days</a></p>'}
      ${acct}
      ${mine ? `<p class="foot small"><button class="linkish" data-act="delme">Delete my profile</button></p>` : ''}
    </main>`);
  };
  paint();
  offs.push(watchDays(d => { days = d; loaded = true; paint(); }));
  const keep = () => { ui.name = val('nick') || ui.name; };
  root.onsubmit = async e => {
    e.preventDefault(); ui.err = ''; ui.sentReset = false;
    const act = (e.target as HTMLElement).dataset.act;
    if (act === 'profile') {
      keep(); const name = String(ui.name).trim(); if (!name) return;
      remember(name, ui.level);
      try { await D.saveProfile(name, ui.level); ui.saved = true; paint(); setTimeout(() => { ui.saved = false; paint(); }, 1500); } catch (x) { fail(x); }
    }
    if (act === 'make' || act === 'in') {
      keep();
      try { if (act === 'make') await D.createAccount(val('aemail'), val('apw')); else await D.signInAccount(val('aemail'), val('apw')); } catch (x) { return fail(x); }
      route();
    }
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'lvl') { keep(); ui.level = Number(b.dataset.n); paint(); }
    if (act === 'tab') { keep(); ui.err = ''; ui.tab = ui.tab === 'make' ? 'in' : 'make'; paint(); }
    if (act === 'reset') {
      const m = val('aemail'); if (!m) { ui.err = 'Type your email first.'; return paint(); }
      try { await D.resetPassword(m); ui.err = ''; ui.sentReset = true; paint(); } catch (x) { fail(x); }
    }
    if (act === 'out' && confirm('Sign out on this phone? Sign in again with your email and password to get your games back.')) { await D.hostSignOut(); route(); }
    if (act === 'delme' && confirm('Delete your profile and your name from the ladder?')) { await D.deleteMe().catch(fail); route(); }
  };
}

// ---------- vert: oversikt ----------
const FORM_DAYS = [1, 2, 3, 4, 5, 6, 0];
const byStart = (a: Day, b: Day) => startMs(a.t) - startMs(b.t);
/** Felt for pris i Pims skjemaer. */
const feeField = (id: string, v: number) => `<div><label class="label" for="${id}">Price to play without ordering</label>
  <div class="baht"><input id="${id}" type="number" inputmode="numeric" min="0" max="2000" step="10" value="${v}"><span>baht</span></div></div>`;
const feeOf = (id: string) => Math.min(2000, Math.max(0, Math.round(Number(val(id)) || 0)));
/** Regelen gjestene ser: kjøp noe, eller betal for å spille. */
const playRule = (t: Pick<D.T, 'fee'>) => (t.fee ?? DEFAULT_FEE) > 0
  ? `To play, order a drink or food, or pay ${t.fee ?? DEFAULT_FEE} baht. Pim gives you the player code.`
  : 'Free to play. Get the player code from Pim at the bar.';

/** Stor QR-kode Pim kan vise fram på telefonen når hun snakker med folk på dagtid. */
const qrOverlay = () => ui.showQr ? `<div class="overlay" data-act="closeqr" role="dialog" aria-label="Sign-up QR code">
  <div class="overlay-in"><img data-qr="${streetUrl()}" alt="QR code to sign up" width="300" height="300">
  <strong>Scan to sign up for pool at Kira</strong><span>Pick a day, a nickname and your level. It takes a minute.</span>
  <button class="btn" data-act="closeqr">Close</button></div></div>` : '';

/** Varsel på Pims telefon når noe trenger henne (uenighet om et resultat). Siden må være åpen. */
function alertPim(n: number, last: { n: number }) {
  document.title = n ? `Pim: ${n} result${n > 1 ? 's' : ''} to decide` : baseTitle;
  if (n > last.n) ping(4);
  last.n = n;
}

async function hostHome() {
  const gen = routeGen;
  const isHost = await D.isHost();
  if (gen !== routeGen) return;
  if (!isHost) {
    ui.htab = 'in';
    paint = () => {
      const email = D.hostEmail();
      const body = email && !D.emailVerified() ? `
        <div class="card"><strong>Confirm your email</strong>
          <p class="muted">We sent a link to ${esc(email)}. Open it, then come back here and tap Continue. Check spam if it does not show up.</p>
          ${errBox()}${ui.resent ? '<p class="muted small">Sent again.</p>' : ''}
          <button class="btn" data-act="cont">Continue</button>
          <div class="row-links"><button type="button" class="linkish dark" data-act="resend">Send the link again</button><button type="button" class="linkish dark" data-act="out">Sign out</button></div></div>`
        : email ? `<div class="card"><strong>This account is not a host</strong><p class="muted">Signed in as ${esc(email)}. Only the owner can make an account a host.</p>${errBox()}<button class="btn quiet" data-act="cont">Check again</button><button class="btn quiet" data-act="out">Sign out</button></div>`
        : `<form class="card" data-act="${ui.htab}"><h1 class="card-title">${ui.htab === 'make' ? 'Make your host account' : 'Host sign-in'}</h1>
          <label class="label" for="email">Email</label>
          <input id="email" type="email" autocomplete="email" required placeholder="you@example.com">
          <label class="label" for="hpw">Password</label>
          <input id="hpw" type="password" minlength="6" autocomplete="${ui.htab === 'make' ? 'new-password' : 'current-password'}" required>
          <p class="muted small">${ui.htab === 'make' ? 'First time only. Use the email the owner put on the host list, and a password of at least 6 characters. You get one email to confirm it.' : 'This phone remembers you until you sign out.'}</p>
          ${ui.sentReset ? '<p class="muted small">If there is an account with that email, a link to set the password is on its way. Check spam too.</p>' : ''}
          ${errBox()}<button class="btn" type="submit">${ui.htab === 'make' ? 'Make my account' : 'Sign in'}</button>
          <div class="row-links"><button type="button" class="linkish dark" data-act="htab">${ui.htab === 'make' ? 'I already have an account' : 'First time here? Make your account'}</button>
          ${ui.htab === 'in' ? '<button type="button" class="linkish dark" data-act="reset">Set or forgot password</button>' : ''}</div></form>`;
      render(`${top('Host')}<main class="wrap">${body}</main>`);
    };
    paint();
    root.onsubmit = async e => {
      e.preventDefault(); ui.err = ''; ui.sentReset = false;
      const act = (e.target as HTMLElement).dataset.act, m = val('email').trim(), pw = val('hpw');
      const btn = (e.target as HTMLElement).querySelector<HTMLButtonElement>('button[type=submit]');
      if (btn) { btn.disabled = true; btn.textContent = 'One moment'; }
      try { if (act === 'make') await D.makeHostAccount(m, pw); else await D.signInAccount(m, pw); } catch (x) { return fail(x); }
      route();
    };
    root.onclick = async e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'htab') { ui.err = ''; ui.sentReset = false; ui.htab = ui.htab === 'make' ? 'in' : 'make'; paint(); }
      if (act === 'reset') {
        const m = val('email').trim(); if (!m) { ui.err = 'Type your email first.'; return paint(); }
        try { await D.resetPassword(m); ui.err = ''; ui.sentReset = true; paint(); } catch (x) { fail(x); }
      }
      if (act === 'resend') { try { await D.resendVerify(); ui.err = ''; ui.resent = true; paint(); } catch (x) { fail(x); } }
      if (act === 'cont') {
        try { await D.refreshAccount(); } catch (x) { return fail(x); }
        if (!D.emailVerified()) { ui.err = 'The email is not confirmed yet. Open the link in the email first.'; return paint(); }
        route();
      }
      if (act === 'out') { await D.hostSignOut(); route(); }
    };
    return;
  }
  D.ensureUpcoming().catch(e => console.warn(e));
  let days: Day[] = [], sc: Schedule | null = null, code = '', codeFor = '', offCode: (() => void) | null = null;
  let liveId = '', liveT: D.T | null = null, liveReports: D.Report[] = [], offLive: (() => void)[] = [];
  const last = { n: 0 };
  ui.x = { name: 'Kira pool tournament', day: samuiDay(), time: '20:00', format: 'knockout', teams: true, fee: DEFAULT_FEE };
  ui.openExtra = true;
  offs.push(() => { offCode?.(); offLive.forEach(f => f()); });
  /** Leser skjemaene, så ingenting går tapt når siden tegnes på nytt. */
  const readPlan = () => {
    if (!sc || !document.getElementById('pname')) return;
    sc = { ...sc, on: checked('pon'), name: val('pname') || sc.name, time: val('ptime') || sc.time, teams: checked('pteams'), fee: feeOf('pfee'),
      max: Math.min(32, Math.max(2, Number(val('pmax')) || DEFAULT_MAX)), min: Math.min(32, Math.max(2, Number(val('pmin')) || DEFAULT_MIN)) };
  };
  const readExtra = () => { if (!document.getElementById('xname')) return; ui.x = { ...ui.x, name: val('xname'), day: val('xday'), time: val('xtime'), teams: checked('xteams'), fee: feeOf('xfee') }; };
  /** Følger kvelden som spilles nå, så Pim får varsel om uenighet også fra oversikten. */
  const follow = (id: string) => {
    if (id === liveId) return;
    offLive.forEach(f => f()); offLive = []; liveId = id; liveT = null; liveReports = [];
    if (!id) return;
    offLive.push(D.watchTournament(id, x => { liveT = x; autoApply(id, liveT, liveReports); paint(); }));
    offLive.push(D.watchReports(id, x => { liveReports = x; autoApply(id, liveT, liveReports); paint(); }));
  };
  const tick = setInterval(() => autoApply(liveId, liveT, liveReports), 15000);
  offs.push(() => clearInterval(tick));
  paint = () => {
    const todays = days.filter(d => isToday(d.t) && d.t.status !== 'done').sort(byStart);
    const now = todays.find(d => d.t.status === 'live') ?? todays.find(d => d.t.status === 'signup') ?? todays[0];
    follow(now?.t.status === 'live' ? now.t.id : '');
    if (now && now.t.id !== codeFor) { offCode?.(); codeFor = now.t.id; code = ''; offCode = D.watchCode(now.t.id, c => { code = c; paint(); }); }
    const coming = days.filter(d => d !== now).sort((a, b) => (a.t.day ?? '').localeCompare(b.t.day ?? '') || byStart(a, b));
    const dis = disputes(liveT, liveReports);
    alertPim(dis.length, last);
    const row = ({ t, entries }: Day) => {
      const st = dayStatus(t, entries);
      return `<li class="day ${st.cls}"><a href="#/host/${t.id}"><strong>${esc(whenText(t))}</strong><span>${esc(t.name)}. ${fmtLine(t)}</span><span class="st">${st.text}</span></a></li>`;
    };
    const p = sc;
    render(`${top('Host')}<main class="wrap">
      <h1 class="hero">Pool admin</h1>
      ${liveT ? dis.map(m => disputeBox(liveT!, m)).join('') : ''}
      ${now ? `<a class="card link today ${now.t.status}" href="#/host/${now.t.id}">
        <span class="small caps">${now.t.status === 'live' ? 'Playing now' : `Today, ${esc(now.t.time ?? '')}`}</span><strong class="card-title">${esc(now.t.name)}</strong>
        ${now.t.status === 'signup' ? `<span class="code-line">Player code <b>${esc(code) || '...'}</b></span>
        <span class="muted">Give this code to players when they order${(now.t.fee ?? DEFAULT_FEE) > 0 ? ` or pay ${now.t.fee ?? DEFAULT_FEE} baht` : ''}.</span>
        <span class="muted">${now.entries.length} signed up, ${arrived(now.entries).length} have the code. ${dayStatus(now.t, now.entries).text}.</span>`
        : `<span class="muted">${now.t.status === 'live' ? 'The TV board runs the games. You only need to act if a result is disputed.' : dayStatus(now.t, now.entries).text}</span>`}
        <span class="btn">Open</span></a>`
        : `<div class="card"><strong>Nothing today</strong><p class="muted">Post a tournament below when you think there will be players.</p></div>`}
      <button class="btn ghost" data-act="showqr">Show the sign-up QR code</button>
      <p class="on-dark small">Talking to someone who walks past? Let them scan your screen. It takes a minute.</p>
      <details class="card plan" data-k="openExtra" ${ui.openExtra ? 'open' : ''}><summary class="card-title">Post a tournament</summary>
        <form data-act="extra" class="stack">
          <div class="two"><div><label class="label" for="xday">Date</label><input id="xday" type="date" min="${samuiDay()}" value="${esc(ui.x.day)}" required></div>
            <div><label class="label" for="xtime">Start</label><input id="xtime" type="time" value="${esc(ui.x.time)}" required></div></div>
          <label class="label" for="xname">Name</label><input id="xname" maxlength="40" value="${esc(ui.x.name)}" required>
          <div class="formats">${FORMATS.map(f => `<button type="button" class="fmt ${ui.x.format === f.id ? 'on' : ''}" data-act="xfmt" data-f="${f.id}" aria-pressed="${ui.x.format === f.id}"><strong>${f.name}</strong><span>${f.note}</span></button>`).join('')}</div>
          <label class="check"><input type="checkbox" id="xteams" ${ui.x.teams ? 'checked' : ''}> Teams of two</label>
          ${feeField('xfee', ui.x.fee)}
          <p class="muted small">Players who order a drink or food play for free. The TV board starts the games at the start time when enough players have the code.</p>
          ${ui.where === 'extra' ? errBox() : ''}<button class="btn" type="submit">Post it</button>
        </form></details>
      <h2>Coming up</h2>
      <ul class="days">${coming.map(row).join('') || '<li class="day"><span class="muted">Nothing posted yet.</span></li>'}</ul>
      ${p ? `<details class="card plan" data-k="openPlan" ${ui.openPlan ? 'open' : ''}><summary class="card-title">Repeat every week</summary>
        <form data-act="plan" class="stack">
          <p class="muted small">${p.on && p.days.length ? `${esc(planText(p))}. These days are posted two weeks ahead by themselves.` : 'Off. You post each tournament yourself.'} Changes also apply to coming days from this plan.</p>
          <label class="check"><input type="checkbox" id="pon" ${p.on ? 'checked' : ''}> Repeat on these days</label>
          <div class="weekdays">${FORM_DAYS.map(d => `<button type="button" class="wd ${p.days.includes(d) ? 'on' : ''}" data-act="wd" data-d="${d}" aria-pressed="${p.days.includes(d)}">${WEEK[d]}</button>`).join('')}</div>
          <label class="label" for="pname">Name</label><input id="pname" maxlength="40" value="${esc(p.name)}">
          <div class="formats">${FORMATS.map(f => `<button type="button" class="fmt ${p.format === f.id ? 'on' : ''}" data-act="pfmt" data-f="${f.id}" aria-pressed="${p.format === f.id}"><strong>${f.name}</strong><span>${f.note}</span></button>`).join('')}</div>
          <label class="check"><input type="checkbox" id="pteams" ${p.teams ? 'checked' : ''}> Teams of two</label>
          <div class="weekdays two-only">${[1, 2].map(n => `<button type="button" class="wd ${p.tables === n ? 'on' : ''}" data-act="ptab" data-n="${n}" aria-pressed="${p.tables === n}">${n === 1 ? 'One table' : 'Two tables'}</button>`).join('')}</div>
          <div class="three"><div><label class="label" for="ptime">Start</label><input id="ptime" type="time" value="${esc(p.time)}"></div>
            <div><label class="label" for="pmax">Most ${p.teams ? 'teams' : 'players'}</label><input id="pmax" type="number" inputmode="numeric" min="2" max="32" value="${p.max}"></div>
            <div><label class="label" for="pmin">On from</label><input id="pmin" type="number" inputmode="numeric" min="2" max="32" value="${p.min}"></div></div>
          ${feeField('pfee', p.fee ?? DEFAULT_FEE)}
          ${ui.where === 'plan' ? errBox() : ''}<button class="btn" type="submit">${ui.saving === 'plan' ? 'Saving' : ui.saved === 'plan' ? 'Saved' : 'Save'}</button>
        </form></details>` : ''}
      <h2>The sign on the street</h2>
      <div class="card qr-card"><img data-qr="${streetUrl()}" alt="QR code for the street sign" width="140" height="140">
        <div><strong>One code for every day</strong><p class="muted small">Print this once. It always shows what is coming up.</p><p class="small">${esc(streetUrl().replace(/^https?:\/\//, ''))}</p></div></div>
      <p class="foot"><a href="#/">Guest view</a> <a href="#/ladder">Kira Ladder</a> <button class="linkish" data-act="out">Sign out</button></p></main>${qrOverlay()}`);
  };
  paint();
  offs.push(watchDays(d => { readPlan(); readExtra(); days = d; paint(); }));
  offs.push(D.watchSchedule(s => { if (!sc || !document.getElementById('pname')) sc = s; paint(); }));
  root.onsubmit = async e => {
    e.preventDefault(); ui.err = '';
    const act = (e.target as HTMLElement).dataset.act;
    if (act === 'plan' && sc) {
      readPlan(); ui.where = 'plan'; ui.saving = 'plan'; paint();
      try { await D.saveSchedule(sc); ui.saving = ''; ui.saved = 'plan'; paint(); setTimeout(() => { ui.saved = ''; paint(); }, 1800); } catch (x) { ui.saving = ''; fail(x); }
    }
    if (act === 'extra') {
      readExtra(); ui.where = 'extra';
      if (!ui.x.day || ui.x.day < samuiDay()) { ui.err = 'Pick today or a later date.'; return paint(); }
      if (startMs({ day: ui.x.day, time: ui.x.time }) < Date.now() - 60e3) { ui.err = 'That time has passed. Pick a later time.'; return paint(); }
      try {
        const id = await D.createTournament(ui.x.name, ui.x.format as Format, ui.x.teams, { day: ui.x.day, time: ui.x.time, fee: ui.x.fee, tables: sc?.tables ?? DEFAULT_TABLES, max: sc?.max, min: sc?.min });
        forget('xname', 'xday', 'xtime', 'xfee', 'xteams'); location.hash = `#/host/${id}`;
      } catch (x) { fail(x); }
    }
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'showqr') { readPlan(); readExtra(); ui.showQr = true; paint(); }
    if (act === 'closeqr') { ui.showQr = false; paint(); }
    if (act === 'wd' && sc) { readPlan(); const d = Number(b.dataset.d); sc = { ...sc, days: sc.days.includes(d) ? sc.days.filter(x => x !== d) : [...sc.days, d] }; paint(); }
    if (act === 'pfmt' && sc) { readPlan(); sc = { ...sc, format: b.dataset.f as Format }; paint(); }
    if (act === 'ptab' && sc) { readPlan(); sc = { ...sc, tables: Number(b.dataset.n) }; paint(); }
    if (act === 'xfmt') { readExtra(); ui.x.format = b.dataset.f; paint(); }
    if ((act === 'judge' || act === 'replay') && liveId) await judge(liveId, b);
    if (act === 'out') { await D.hostSignOut(); route(); }
  };
}

// ---------- vert: én dag ----------
async function hostTournament(tid: string) {
  const gen = routeGen;
  const ok = await D.isHost();
  if (gen !== routeGen) return;
  if (!ok) { location.hash = '#/host'; return; }
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [], code = '';
  const last = { n: 0 };
  const tick = setInterval(() => autoApply(tid, t, reports), 15000);
  offs.push(() => clearInterval(tick));
  const readEdit = () => {
    if (!t || !document.getElementById('ename')) return;
    ui.e = { ...ui.e, name: val('ename'), time: val('etime'), teams: checked('eteams'), fee: feeOf('efee'),
      max: Math.min(32, Math.max(2, Number(val('emax')) || DEFAULT_MAX)), min: Math.min(32, Math.max(2, Number(val('emin')) || DEFAULT_MIN)) };
  };
  const editBox = (x: D.T) => {
    const e = ui.e ??= { name: x.name, time: x.time ?? '20:00', format: x.format, teams: x.teams, max: x.max ?? DEFAULT_MAX, min: x.min ?? DEFAULT_MIN, tables: x.tables ?? DEFAULT_TABLES, fee: x.fee ?? DEFAULT_FEE };
    return `<details class="card plan" data-k="openEdit" ${ui.openEdit ? 'open' : ''}><summary class="card-title">Change</summary>
      <form data-act="edit" class="stack">
        <label class="label" for="ename">Name</label><input id="ename" maxlength="40" value="${esc(e.name)}">
        <div class="formats">${FORMATS.map(f => `<button type="button" class="fmt ${e.format === f.id ? 'on' : ''}" data-act="efmt" data-f="${f.id}" aria-pressed="${e.format === f.id}"><strong>${f.name}</strong><span>${f.note}</span></button>`).join('')}</div>
        <label class="check"><input type="checkbox" id="eteams" ${e.teams ? 'checked' : ''}> Teams of two</label>
        <div class="weekdays two-only">${[1, 2].map(n => `<button type="button" class="wd ${e.tables === n ? 'on' : ''}" data-act="etab" data-n="${n}" aria-pressed="${e.tables === n}">${n === 1 ? 'One table' : 'Two tables'}</button>`).join('')}</div>
        <div class="three"><div><label class="label" for="etime">Start</label><input id="etime" type="time" value="${esc(e.time)}"></div>
          <div><label class="label" for="emax">Most ${e.teams ? 'teams' : 'players'}</label><input id="emax" type="number" min="2" max="32" value="${e.max}"></div>
          <div><label class="label" for="emin">On from</label><input id="emin" type="number" min="2" max="32" value="${e.min}"></div></div>
        ${feeField('efee', e.fee)}
        <button class="btn small" type="submit">${ui.savedEdit ? 'Saved' : 'Save changes'}</button>
      </form>
      <button class="btn quiet" data-act="cancelday">Cancel this tournament</button></details>`;
  };
  paint = () => {
    if (!t) return render(`${top('Host', '#/host')}<main class="wrap"><p class="muted on-dark">Loading</p></main>`);
    let body = '';
    const today = isToday(t);
    const dis = disputes(t, reports);
    alertPim(dis.length, last);
    if (t.status === 'off') {
      body = `<div class="card"><strong>${isPast(t) ? 'This day is over' : 'Cancelled'}</strong><p class="muted">${entries.length} had signed up. They see that it is cancelled.</p>
        ${isPast(t) ? '' : '<button class="btn" data-act="reopen">Open sign-up again</button>'}</div>
        <button class="btn quiet on-dark" data-act="del">Delete for good</button>`;
    } else if (t.status === 'signup') {
      const cap = capOf(t), here = arrived(entries), playing = D.seated(t, entries);
      const n = t.teams ? Math.ceil(playing.length / 2) : playing.length;
      const pairs = friendPairs(entries);
      const mateId = (id: string) => { const p = pairs.find(x => x.includes(id)); return p ? (p[0] === id ? p[1] : p[0]) : ''; };
      /** Pim kan sette hvem som helst på lag med hvem som helst, også gjester uten telefon. */
      const pick = (e: D.Entry) => { const m = mateId(e.id); return `<select class="pill team" data-act="pair" data-id="${e.id}" aria-label="Team-mate for ${esc(e.name)}">
          <option value="" ${m ? '' : 'selected'}>${m ? 'Make alone' : 'Paired at start'}</option>${entries.filter(x => x.id !== e.id).map(x => `<option value="${x.id}" ${x.id === m ? 'selected' : ''}>With ${esc(x.name)}</option>`).join('')}</select>`; };
      const row = (e: D.Entry) => {
        const pos = here.findIndex(x => x.id === e.id) + 1;
        return `<li class="${e.in ? 'here' : ''}">${pos ? ball(pos) : '<span class="dot"></span>'}
          <span>${esc(e.name)}<small>${e.id.startsWith('g_') ? 'added by you' : ''}${pos > cap ? ' waiting list' : ''}</small></span>
          ${t!.teams ? pick(e) : ''}
          <button class="pill" data-act="lvl" data-id="${e.id}" data-n="${e.level ?? 2}" aria-label="Level ${e.level ?? 2} for ${esc(e.name)}. Tap to change.">Level ${e.level ?? 2}</button>
          <button class="pill ${e.in ? 'on' : ''}" data-act="arr" data-id="${e.id}" aria-pressed="${!!e.in}">${e.in ? 'Has code' : 'No code'}</button>
          <button class="x" data-act="rm" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">Remove</button></li>`;
      };
      const away = entries.filter(e => !e.in), st = dayStatus(t, entries);
      body = `<p class="muted on-dark">${esc(whenText(t))}. ${fmtLine(t)}. ${t.tables === 1 ? 'One table' : 'Two tables'}. Room for ${cap} players.</p>
        <p class="status ${st.cls}">${st.text}</p>
        <div class="card center"><span class="small caps">Player code${today ? '' : ` for ${esc(whenText(t))}`}</span><strong class="code">${esc(code) || 'None'}</strong>
          <p class="muted small">Give it to players when they order${(t.fee ?? DEFAULT_FEE) > 0 ? ` or pay ${t.fee ?? DEFAULT_FEE} baht` : ''}. They type it on their phone and they are in the draw. Players can come right before the start.</p>
          <button class="btn quiet" data-act="newcode">New code</button></div>
        <div class="card"><strong>The TV board runs it</strong><p class="muted small">From ${esc(t.time ?? '')} the TV board waits up to ${GRACE_MS / 60e3} minutes for players on the way, then draws the games with everyone who has the code. Players whose team-mate did not come get a new one. It calls each game to a table. You only get an alert if both sides say they won.</p>
          <a class="btn small ghost-dark" href="#/tv/${t.id}" target="_blank" rel="noopener">Open the TV board</a></div>
        ${editBox(t)}
        <h2>${entries.length} signed up, ${here.length} with the code</h2>
        <ul class="roster">${[...here, ...away].map(row).join('') || '<li><span class="muted">No one yet</span></li>'}</ul>
        <form class="row" data-act="guest"><label class="sr" for="gname">Add someone without a phone</label><input id="gname" maxlength="20" placeholder="Add someone without a phone"><button class="btn small" type="submit">Add</button></form>
        ${errBox()}<button class="btn ghost" data-act="start" ${n < 2 ? 'disabled' : ''}>Start now with ${playing.length}</button>
        <a class="btn quiet on-dark" href="#/t/${t.id}">Guest view</a>`;
    } else if (t.status === 'live') {
      body = `${dis.map(m => disputeBox(t!, m)).join('')}
        <p class="muted on-dark">The TV board calls the games and saves results when players agree, or after three minutes if only one side reports. You can also tap a winner here.</p>
        ${errBox()}${board(t, true, ui.pending, reports)}
        ${crownBox(t)}
        <a class="btn quiet on-dark" href="#/tv/${t.id}" target="_blank" rel="noopener">Open the TV board</a>`;
    } else {
      body = `<div class="card gold center"><span class="small caps">Champion</span><strong class="big-name">${esc(nameOf(t, t.champion ?? ''))}</strong><p>Saved to the Kira Ladder.</p></div>${board(t, false)}`;
    }
    render(`${top('Host', '#/host')}<main class="wrap"><a class="back" href="#/host">All tournaments</a><h1 class="title">${esc(t.name)}</h1>${body}</main>`);
  };
  paint();
  offs.push(D.watchTournament(tid, x => { readEdit(); t = x; if (!x) location.hash = '#/host'; paint(); autoApply(tid, t, reports); }));
  offs.push(D.watchEntries(tid, x => { readEdit(); entries = x; paint(); }));
  offs.push(D.watchReports(tid, x => { reports = x; paint(); autoApply(tid, t, reports); }));
  offs.push(D.watchCode(tid, x => { readEdit(); code = x; paint(); }));
  root.onsubmit = async e => {
    e.preventDefault(); ui.err = '';
    const act = (e.target as HTMLElement).dataset.act;
    if (act === 'guest') { const i = document.getElementById('gname') as HTMLInputElement; const v = i.value; i.value = ''; forget('gname'); await D.addGuest(tid, v).catch(fail); }
    if (act === 'edit') {
      readEdit(); const x = ui.e;
      try { await D.editDay(tid, { name: x.name.trim().slice(0, 40) || t!.name, time: x.time || '20:00', format: x.format, teams: x.teams, max: x.max, min: x.min, tables: x.tables, fee: x.fee }); ui.savedEdit = true; paint(); setTimeout(() => { ui.savedEdit = false; paint(); }, 1500); } catch (y) { fail(y); }
    }
  };
  root.onchange = async e => {
    const el = e.target as HTMLSelectElement;
    if (el.dataset.act === 'pair') await D.pairUp(tid, el.dataset.id!, el.value).catch(fail);
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act; ui.err = '';
    if (b.tagName === 'SELECT') return;
    if (act === 'efmt') { readEdit(); ui.e.format = b.dataset.f; paint(); }
    if (act === 'etab') { readEdit(); ui.e.tables = Number(b.dataset.n); paint(); }
    if (act === 'cancelday' && confirm(`Cancel ${whenText(t!)}? The ${entries.length} who signed up see that it is cancelled.`)) await D.setCancelled(tid, true).catch(fail);
    if (act === 'reopen') await D.setCancelled(tid, false).catch(fail);
    if (act === 'rm' && confirm('Remove this player?')) await D.removeEntry(tid, b.dataset.id!).catch(fail);
    if (act === 'arr') await D.setArrived(tid, b.dataset.id!, b.getAttribute('aria-pressed') !== 'true').catch(fail);
    if (act === 'lvl') await D.setLevel(tid, b.dataset.id!, (Number(b.dataset.n) % LEVELS.length) + 1).catch(fail);
    if (act === 'newcode' && confirm('Make a new code? The old one stops working.')) await D.newCheckInCode(tid).catch(fail);
    if (act === 'start') {
      const out = entries.length - D.seated(t!, entries).length;
      if (out && !confirm(`${out} signed up but ${out === 1 ? 'does' : 'do'} not have the code (or ${out === 1 ? 'is' : 'are'} past the limit). Start without them?`)) return;
      b.setAttribute('disabled', ''); await D.start(tid).catch(fail);
    }
    if (act === 'judge' || act === 'replay') await judge(tid, b);
    if (act === 'pick') { ui.pending = { m: b.dataset.m, w: b.dataset.w }; paint(); }
    if (act === 'cancel') { ui.pending = null; paint(); }
    if (act === 'confirm' && ui.pending) { const p = ui.pending; ui.pending = null; ui.saving = p.m; applying.add(tid + '/' + p.m); paint(); await D.decide(tid, p.m, p.w).catch(fail); ui.saving = null; paint(); }
    if (act === 'finish') { const top = leaders(t!); if (top.length === 1) { if (confirm(`Finish now? ${top[0].name} takes the title.`)) await D.finishNight(tid, top[0].id).catch(fail); } else { ui.crown = true; paint(); } }
    if (act === 'crown' && confirm(`Crown ${nameOf(t!, b.dataset.id!)} champion?`)) { ui.crown = false; await D.finishNight(tid, b.dataset.id!).catch(fail); }
    if (act === 'nocrown') { ui.crown = false; paint(); }
    if (act === 'del' && confirm('Delete this tournament and everyone signed up for it?')) { await D.deleteTournament(tid).catch(fail); location.hash = '#/host'; }
  };
}

// ---------- TV-tavla: styrer kvelden ----------
/**
 * TV-en i baren kjører turneringen når Pim er innlogget på den:
 * trekker kampene ved starttid, kaller hver kamp til et bord med lyd, lagrer resultater og viser når Pim må avgjøre noe.
 */
function tv(tid: string) {
  let t: D.T | null = null, entries: D.Entry[] = [], ladder: D.Player[] = [], reports: D.Report[] = [], host = false, starting = false, called = '';
  ui.armed = false;
  D.isHost().then(h => { host = h; if (h) { autoApply(tid, t, reports); D.ensureUpcoming().catch(e => console.warn(e)); } paint(); });
  /** Starter kvelden ved starttid. Venter noen minutter på dem som er på vei, så starter den med dem som har koden. */
  const autoStart = () => {
    if (!host || !t || t.status !== 'signup' || starting) return;
    if (planOf(t, entries) !== 'start') return;
    starting = true; D.start(tid).catch(e => console.warn(e)).finally(() => { starting = false; });
  };
  /** Lyd når en ny kamp kalles til et bord. */
  const callOut = () => {
    if (!t || t.status !== 'live') return;
    const key = atTables(t).map(m => m.id).join(',');
    if (called && key && key !== called) ping(3);
    called = key;
  };
  const tick = setInterval(() => { autoStart(); if (host) autoApply(tid, t, reports); paint(); }, 10000);
  offs.push(() => clearInterval(tick));
  paint = () => {
    if (!t) return render('<main class="tvwrap"><p>Loading</p></main>');
    const on = atTables(t), next = waiting(t)[0], dis = disputes(t, reports);
    const vs = (m?: Match) => (m ? sides(t!, m).map(x => esc(nameOf(t!, x))).join(' v ') : '');
    const at = startMs(t), now = Date.now(), mins = Math.ceil((at - now) / 60e3), have = arrived(entries).length, plan = planOf(t, entries);
    const graceLeft = Math.max(1, Math.ceil((at + graceMs() - now) / 60e3)), missing = Math.max(0, hardMin(t) - have);
    const lastCall = plan === 'early' && at - now <= LAST_CALL_MS;
    const countdown = plan === 'early' ? (mins > 90 ? `Starts ${esc(whenText(t))}` : `Starts in ${mins} min`)
      : plan === 'wait' ? `Starts in ${graceLeft} min`
      : plan === 'short' ? `Starts when ${missing} more ${missing === 1 ? 'player has' : 'players have'} the code` : 'Drawing the games';
    const sub = lastCall || plan === 'wait' ? `<span class="tvnote">Last call. Get your player code at the bar${plan === 'wait' ? ', we wait a few minutes for players on the way' : ''}.</span>` : '';
    const right = t.status === 'signup' ? `
      <div class="tvcard now ${sub ? 'lastcall' : ''}"><span class="caps">${esc(t.time ?? '')}</span><strong class="tvmid">${countdown}</strong>${sub}</div>
      <div class="tvcard qr"><img data-qr="${joinUrl(t.id)}" alt="" width="260" height="260"><strong>Scan to sign up</strong><span>${esc(playRule(t))}</span></div>`
      : t.status === 'done' ? `<div class="tvcard gold"><span class="caps">Champion</span><strong class="tvbig">${esc(nameOf(t, t.champion ?? ''))}</strong></div>`
      : `${on.map(m => `<div class="tvcard now ${dis.includes(m) ? 'dispute' : ''}"><span class="caps">Table ${m.table}</span><strong class="tvmid">${vs(m)}</strong>${dis.includes(m) ? '<span class="tvnote">Both sides say they won. Pim decides.</span>' : ''}</div>`).join('') || `<div class="tvcard now"><strong class="tvmid">${t.format === 'roundrobin' ? 'Deciding the champion' : 'Waiting'}</strong></div>`}
         ${next ? `<div class="tvcard"><span class="caps">Next up</span><strong class="tvmid">${vs(next)}</strong></div>` : ''}
         <div class="tvcard follow"><img data-qr="${joinUrl(t.id)}" alt="" width="120" height="120"><span>When your game ends, both sides tap who won on the phone. Scan to follow.</span></div>`;
    const left = t.status === 'signup'
      ? `<h2>${have} ready to play${entries.length > have ? `, ${entries.length - have} on the way` : ''}</h2>${lineup(t, entries, 'tvchips')}`
      : board(t, false);
    const arm = host && !ui.armed ? `<div class="overlay" data-act="arm"><div class="overlay-in"><strong>Start the TV board</strong><span>Tap once so the board can play a sound when a game is called. Then leave it on.</span><button class="btn" data-act="arm">Start</button></div></div>` : '';
    const warn = !host ? '<p class="tvwarn">This screen only shows the board. Sign in as host on it so it can run the tournament by itself.</p>' : '';
    render(`<main class="tvwrap">
      <header class="tvhead"><div><span class="caps gold-t">Kira pool</span><h1>${esc(t.name)}</h1></div>
        <p>Follow on your phone<br><b>kirabarrestaurant.com/pool</b></p></header>
      ${warn}
      <div class="tvgrid"><section class="tvleft">${left}</section>
      <aside class="tvright">${right}
        <div class="tvcard cream"><strong class="card-title">Kira Ladder</strong>
          <ol class="mini">${ladder.filter(p => (p.played ?? 0) >= LADDER_MIN).slice(0, 5).map(p => `<li><span>${esc(p.name)}</span><b>${p.rating ?? START_RATING}</b></li>`).join('') || '<li>First games tonight</li>'}</ol></div>
      </aside></div></main>${arm}`);
  };
  paint();
  offs.push(D.watchTournament(tid, x => { t = x; callOut(); paint(); autoStart(); if (host) autoApply(tid, t, reports); }));
  offs.push(D.watchEntries(tid, x => { entries = x; paint(); autoStart(); }));
  offs.push(D.watchReports(tid, x => { reports = x; paint(); if (host) autoApply(tid, t, reports); }));
  offs.push(D.watchLadder(x => { ladder = x; paint(); }));
  root.onclick = e => {
    if ((e.target as HTMLElement).closest('[data-act="arm"]')) {
      try { actx ??= new (window.AudioContext || (window as any).webkitAudioContext)(); actx.resume(); } catch { /* ingen lyd */ }
      ui.armed = true; ping(1); paint();
      document.documentElement.requestFullscreen?.().catch(() => null);
    }
  };
}

// ---------- Kira Ladder ----------
function ladder() {
  let all: D.Player[] = [], month: D.MonthRow[] = [], recent: D.T[] = [], mine: D.Player | null = null;
  ui.tab = 'month';
  D.myPlayer().then(p => { mine = p; paint(); });
  paint = () => {
    const myId = D.uid();
    const rows = ui.tab === 'month'
      ? month.map((p, i) => `<li class="${p.id === myId ? 'me' : ''}">${ball(i + 1)}<span>${esc(p.name)}</span><span class="muted small">${p.wins}-${p.losses}</span></li>`)
      : all.filter(p => (p.played ?? 0) >= LADDER_MIN).map((p, i) => `<li class="${p.id === myId ? 'me' : ''}">${ball(i + 1)}<span>${esc(p.name)}</span><span class="muted small">${p.wins ?? 0}-${p.losses ?? 0}</span><b>${p.rating}</b></li>`);
    const champs = recent.filter(t => t.status === 'done' && t.champion).slice(0, 10);
    const d = new Date().toLocaleString('en', { month: 'long' });
    render(`${top('Ladder')}<main class="wrap">
      <h1 class="hero">Kira Ladder</h1>
      <p class="lead">Beat someone above you and you climb more. You show up here after ${LADDER_MIN} games.</p>
      ${mine && (mine.played ?? 0) > 0 ? `<div class="card"><strong class="card-title">${esc(mine.name)}</strong>
        <div class="stats"><span><b>${mine.wins ?? 0}</b>wins</span><span><b>${mine.losses ?? 0}</b>losses</span><span><b>${mine.titles ?? 0}</b>titles</span><span><b>${mine.rating ?? START_RATING}</b>rating</span></div></div>` : ''}
      <div class="tabs" role="tablist"><button role="tab" aria-selected="${ui.tab === 'month'}" data-act="tab" data-t="month">${d}</button><button role="tab" aria-selected="${ui.tab === 'all'}" data-act="tab" data-t="all">All time</button></div>
      <ol class="ladder">${rows.join('') || '<li class="muted">No games yet</li>'}</ol>
      ${champs.length ? `<h2>Hall of fame</h2><ul class="plain">${champs.map(t => `<li><span>${esc(t.name)}</span><span>${esc(t.entrants.find(e => e.id === t.champion)?.name ?? '')}</span></li>`).join('')}</ul>` : ''}
      ${mine ? `<p class="foot small">Only nicknames are shown. <a href="#/me">My games</a></p>` : ''}
    </main>`);
  };
  paint();
  offs.push(D.watchLadder(x => { all = x; paint(); }));
  offs.push(D.watchMonth(x => { month = x; paint(); }));
  offs.push(D.watchRecent(x => { recent = x; paint(); }));
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'tab') { ui.tab = b.dataset.t; paint(); }
  };
}

route();
