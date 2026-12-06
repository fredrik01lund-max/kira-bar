/**
 * Kira Pool Nights: én side med ruter i adresselinjen (#/...).
 *  #/            kveldens turnering og siste resultater
 *  #/t/<id>      spiller: meld deg på, se når du spiller, meld resultat
 *  #/host        Pim: logg inn, lag turnering
 *  #/host/<id>   Pim: påmelding med QR, trekk, trykk vinner
 *  #/tv/<id>     TV-tavla i baren
 *  #/ladder      Kira Ladder
 */
import './pool.css';
import QRCode from 'qrcode';
import * as D from './db';
import { FORMATS, type Format, type Match, playable, sides, standings, leaders, roundName, winnerOf, START_RATING } from './model';

const root = document.getElementById('app')!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const COLORS = ['#f6c81a', '#1f6fd1', '#e23b2e', '#7a3fb0', '#ff6a2b', '#1f9d55', '#8d2b2b', '#15151a'];
const ball = (n: number) => `<span class="ball" style="--c:${COLORS[(n - 1) % 8]}"><b>${n}</b></span>`;
const joinUrl = (id: string) => `${location.origin}/pool/#/t/${id}`;
const NAME_KEY = 'kira-pool-name';
const savedName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

// ---------- enkel tilstand og tegning ----------
let offs: (() => void)[] = [];
let paint: () => void = () => {};
let ui: Record<string, any> = {};
function stopAll() { offs.forEach(f => f()); offs = []; }
/** Tegner på nytt uten å miste det du skriver i et felt. */
function render(html: string) {
  const a = document.activeElement as HTMLInputElement | null;
  const keep = a && a.id ? { id: a.id, v: a.value, s: a.selectionStart, e: a.selectionEnd } : null;
  root.innerHTML = html;
  if (keep) {
    const el = document.getElementById(keep.id) as HTMLInputElement | null;
    if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch { /* ok */ } }
  }
  root.querySelectorAll<HTMLImageElement>('img[data-qr]').forEach(async img => {
    img.src = await QRCode.toDataURL(img.dataset.qr!, { margin: 1, width: 480, color: { dark: '#2a1c14', light: '#ffffff' } });
  });
}
const top = (title: string, back = '#/') => `
  <header class="top"><a class="brand" href="${back}">Kira <i>Pool Nights</i></a>${title ? `<span class="sub">${esc(title)}</span>` : ''}</header>`;
const fail = (e: unknown) => { ui.err = e instanceof Error ? e.message.replace(/^Firebase: /, '') : String(e); paint(); };
const errBox = () => (ui.err ? `<p class="err" role="alert">${esc(ui.err)}</p>` : '');

// ---------- ruter ----------
/** Teller som øker for hver sidebytte, så en side som venter på nettet ikke starter etter at du har gått videre. */
let routeGen = 0;
async function route() {
  const gen = ++routeGen;
  stopAll(); ui = {}; paint = () => {}; root.onclick = null; root.onsubmit = null;
  // Vert som åpner innloggingslenken fra e-posten: fullfør, og gå til vertsiden.
  if (D.isHostLink()) {
    await D.finishHostLink(() => prompt('Type your email again to finish signing in'))
      .catch(e => { ui.err = 'That sign-in link did not work. Ask for a new one.'; console.warn(e); history.replaceState(null, '', location.pathname + '#/host'); });
  }
  const [, page, id] = (location.hash.replace(/^#\/?/, '/') || '/').split('/');
  document.body.className = page === 'tv' ? 'tv' : '';
  await D.me();
  if (gen !== routeGen) return;
  if (page === 't' && id) return player(id);
  if (page === 'host' && id) return hostTournament(id);
  if (page === 'host') return hostHome();
  if (page === 'tv' && id) return tv(id);
  if (page === 'ladder') return ladder();
  return home();
}
addEventListener('hashchange', route);

// ---------- forsiden ----------
function home() {
  let list: D.T[] = [];
  paint = () => {
    const open = list.filter(t => t.status !== 'done'), done = list.filter(t => t.status === 'done').slice(0, 8);
    render(`${top('')}
      <main class="wrap">
        <h1 class="hero">Pool nights at Kira</h1>
        <p class="lead">Sign up with a nickname, follow the bracket on your phone and climb the Kira Ladder.</p>
        ${open.length ? open.map(t => `
          <a class="card link big" href="#/t/${t.id}">
            <span class="tag ${t.status}">${t.status === 'signup' ? 'Sign-up open' : 'Playing now'}</span>
            <strong>${esc(t.name)}</strong>
            <span class="muted">${FORMATS.find(f => f.id === t.format)?.name ?? ''}${t.teams ? ', teams of two' : ''}</span>
          </a>`).join('') : `<div class="card"><strong>No tournament right now</strong><p class="muted">Pim opens sign-up on the night. Ask her when the next one is.</p></div>`}
        <a class="btn ghost" href="#/ladder">Kira Ladder</a>
        ${done.length ? `<h2>Last winners</h2><ul class="plain">${done.map(t => `<li><a href="#/t/${t.id}">${esc(t.name)}</a><span>${esc(t.entrants.find(e => e.id === t.champion)?.name ?? '')}</span></li>`).join('')}</ul>` : ''}
        <p class="foot"><a href="/">Back to Kira Bar</a> <a href="#/host">Host</a></p>
      </main>`);
  };
  paint();
  offs.push(D.watchRecent(t => { list = t; paint(); }));
}

// ---------- spiller ----------
function player(tid: string) {
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [], loaded = false;
  ui.name = savedName();
  D.myPlayer().then(p => { if (p?.name && !ui.name) { ui.name = p.name; paint(); } });
  paint = () => {
    if (!loaded) return render(`${top('')}<main class="wrap"><p class="muted">Loading</p></main>`);
    if (!t) return render(`${top('')}<main class="wrap"><div class="card"><strong>This tournament is gone</strong><p><a href="#/">See what is on</a></p></div></main>`);
    const myId = D.uid();
    const mine = entries.find(e => e.id === myId);
    const head = `<h1 class="title">${esc(t.name)}</h1><p class="muted on-dark">${FORMATS.find(f => f.id === t!.format)?.name}${t.teams ? ', teams of two' : ''}</p>`;
    let body = '';
    if (t.status === 'signup') {
      body = mine ? `
        <div class="card center"><strong class="big-name">You're in, ${esc(mine.name)}</strong>
          <p class="muted">${entries.length} signed up. Pim starts the games soon${t.teams ? ' and draws the teams' : ''}. Keep this page open.</p>
          <button class="btn quiet" data-act="leave">Leave</button></div>` : `
        <form class="card" data-act="join">
          <label for="nick" class="label">What should we call you?</label>
          <input id="nick" maxlength="20" autocomplete="nickname" placeholder="Nickname" value="${esc(ui.name)}" required>
          <p class="muted small">Only your nickname shows on the board. No email, no password. This phone remembers you.</p>
          ${errBox()}<button class="btn" type="submit">I'm in</button>
        </form>`;
      body += `<h2>Signed up</h2><div class="chips">${entries.map((e, i) => `<span class="chip">${ball(i + 1)}${esc(e.name)}</span>`).join('') || '<span class="muted on-dark">No one yet</span>'}</div>`;
    } else {
      body = myStatus(t, reports, myId) + board(t, false);
    }
    render(`${top('')}<main class="wrap">${head}${body}<a class="btn ghost" href="#/ladder">Kira Ladder</a></main>`);
  };
  paint();
  offs.push(D.watchTournament(tid, x => { t = x; loaded = true; paint(); }));
  offs.push(D.watchEntries(tid, x => { entries = x; paint(); }));
  offs.push(D.watchReports(tid, x => { reports = x; paint(); if (host) autoApply(tid, t, reports); }));
  let host = false; D.isHost().then(h => { host = h; if (h) autoApply(tid, t, reports); });
  root.onsubmit = async e => {
    e.preventDefault();
    const name = (document.getElementById('nick') as HTMLInputElement).value.trim();
    if (!name) return;
    ui.name = name;
    try { localStorage.setItem(NAME_KEY, name); } catch { /* ok */ }
    ui.err = ''; await D.join(tid, name).catch(fail);
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'leave') await D.leave(tid).catch(fail);
    if (b.dataset.act === 'report') await D.report(tid, b.dataset.m!, b.dataset.w!).catch(fail);
  };
}

const nameOf = (t: D.T, id: string) => (id === 'bye' ? 'Free pass' : t.entrants.find(e => e.id === id)?.name ?? '');

/** Spillerens egen boks: spiller du nå, når er du neste, eller er du ute? */
function myStatus(t: D.T, reports: D.Report[], myId: string): string {
  const me = t.entrants.find(e => e.members.includes(myId));
  if (t.status === 'done') {
    const champ = nameOf(t, t.champion ?? '');
    return `<div class="card gold center"><span class="small caps">Champion of the night</span><strong class="big-name">${esc(champ)}</strong>${me && me.id === t.champion ? '<p>That is you. Well played!</p>' : ''}</div>`;
  }
  if (!me) return `<div class="card"><strong>Sign-up is closed</strong><p class="muted">Follow the games below.</p></div>`;
  const queue = playable(t);
  const i = queue.findIndex(m => sides(t, m).includes(me.id));
  if (i === 0) {
    const m = queue[0]; const [a, b] = sides(t, m); const opp = a === me.id ? b : a;
    const mine = reports.find(r => r.match === m.id && r.by === myId);
    return `<div class="card now"><span class="small caps">Your match is on now</span>
      <strong class="big-name">${esc(me.name)} v ${esc(nameOf(t, opp))}</strong>
      ${mine ? `<p>You said ${esc(nameOf(t, mine.winner))} won. Waiting for ${esc(nameOf(t, opp))} or Pim to confirm.</p>` : `
      <p>When the game is over, tap who won.</p>
      <div class="two"><button class="btn" data-act="report" data-m="${m.id}" data-w="${me.id}">${me.members.length > 1 ? 'We won' : 'I won'}</button>
      <button class="btn ghost-dark" data-act="report" data-m="${m.id}" data-w="${opp}">${esc(nameOf(t, opp))} won</button></div>`}
      ${errBox()}</div>`;
  }
  if (i > 0) return `<div class="card"><span class="small caps">Your next match</span><strong class="big-name">${i === 1 ? 'You are next' : `${i} games before you`}</strong><p class="muted">Against ${esc(nameOf(t, sides(t, queue[i]).find(x => x !== me.id) ?? ''))}. Stay close to the table.</p></div>`;
  if (t.format === 'king') {
    const pos = (t.queue ?? []).indexOf(me.id);
    return `<div class="card"><span class="small caps">King of the table</span><strong class="big-name">${pos >= 0 ? `${pos + 1} in the queue` : 'Waiting'}</strong></div>`;
  }
  if (!queue.length) return `<div class="card"><strong>All games are played</strong><p class="muted">Pim is settling the tie at the top.</p></div>`;
  const waiting = t.matches.some(m => !winnerOf(t, m) && sides(t, m).includes(me.id));
  return waiting ? `<div class="card"><strong>You play the winner of another game</strong><p class="muted">Keep this page open, it updates by itself.</p></div>`
    : `<div class="card"><strong>Out this time</strong><p class="muted">Stay for the final. Every win still counts on the Kira Ladder.</p></div>`;
}

/** Kampoppsettet: utslag i runder, alle mot alle som tabell, King of the table som kø. */
function board(t: D.T, host: boolean, pending?: { m: string; w: string }, reports: D.Report[] = []): string {
  const q = t.status === 'live' ? playable(t) : [];
  const nowId = q[0]?.id, nextId = q[1]?.id;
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
    const flag = m.id === nowId ? '<span class="flag">Now</span>' : m.id === nextId ? '<span class="flag next">Next</span>' : '';
    const confirm = host && ui.saving === m.id ? '<div class="confirm"><span>Saving</span></div>' : pending && pending.m === m.id ? `<div class="confirm"><span>${esc(nameOf(t, pending.w))} won?</span><button class="btn small" data-act="confirm">Yes</button><button class="btn small quiet" data-act="cancel">Cancel</button></div>` : '';
    return `<div class="match ${m.id === nowId ? 'is-now' : ''}">${flag}${side(m, a, b)}${side(m, b, a)}${confirm}</div>`;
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
function autoApply(tid: string, t: D.T | null, reports: D.Report[]) {
  if (!t || t.status !== 'live') return;
  for (const m of playable(t)) {
    const key = tid + '/' + m.id;
    if (applying.has(key)) continue;
    const [a, b] = sides(t, m);
    const memA = t.entrants.find(e => e.id === a)?.members ?? [], memB = t.entrants.find(e => e.id === b)?.members ?? [];
    const rs = reports.filter(r => r.match === m.id);
    const fromA = rs.find(r => memA.includes(r.by)), fromB = rs.find(r => memB.includes(r.by));
    if (fromA && fromB && fromA.winner === fromB.winner) { applying.add(key); D.decide(tid, m.id, fromA.winner).catch(e => { applying.delete(key); console.warn(e); }); }
  }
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

// ---------- vert ----------
async function hostHome() {
  const gen = routeGen;
  const isHost = await D.isHost();
  if (gen !== routeGen) return;
  if (!isHost) {
    paint = () => render(`${top('Host')}<main class="wrap">
      ${D.hostEmail() ? `<div class="card"><strong>Signed in, but not a host yet</strong><p class="muted">Ask the owner to make this account a host. Account: ${esc(D.hostEmail())}</p><button class="btn quiet" data-act="out">Sign out</button></div>` : ui.sent ? `
        <div class="card"><strong>Check your email</strong><p class="muted">We sent a sign-in link to ${esc(ui.sent)}. Open it on this phone.</p></div>` : `
        <form class="card" data-act="link"><h1 class="card-title">Host sign-in</h1>
          <label class="label" for="email">Email</label>
          <input id="email" type="email" autocomplete="email" required placeholder="you@example.com">
          <p class="muted small">You get a link by email. No password.</p>${errBox()}
          <button class="btn" type="submit">Send link</button></form>`}
      </main>`);
    paint();
    root.onsubmit = async e => { e.preventDefault(); const v = (document.getElementById('email') as HTMLInputElement).value.trim(); ui.err = ''; try { await D.sendHostLink(v); ui.sent = v; } catch (x) { return fail(x); } paint(); };
    root.onclick = async e => { if ((e.target as HTMLElement).closest('[data-act="out"]')) { await D.hostSignOut(); route(); } };
    return;
  }
  let list: D.T[] = [];
  ui.format = 'knockout'; ui.teams = false;
  paint = () => render(`${top('Host')}<main class="wrap">
    <form class="card" data-act="create"><h1 class="card-title">New tournament</h1>
      <label class="label" for="tname">Name of the night</label>
      <input id="tname" maxlength="40" placeholder="Friday 8-ball" required>
      <span class="label">Format</span>
      <div class="formats">${FORMATS.map(f => `<button type="button" class="fmt ${ui.format === f.id ? 'on' : ''}" data-act="fmt" data-f="${f.id}" aria-pressed="${ui.format === f.id}"><strong>${f.name}</strong><span>${f.note}</span></button>`).join('')}</div>
      <label class="check"><input type="checkbox" id="teams" ${ui.teams ? 'checked' : ''}> Teams of two (drawn at random)</label>
      ${errBox()}<button class="btn" type="submit">Open sign-up</button></form>
    <h2>Your tournaments</h2>
    <ul class="plain">${list.map(t => `<li><a href="#/host/${t.id}">${esc(t.name)}</a><span>${t.status === 'signup' ? 'Sign-up' : t.status === 'live' ? 'Live' : 'Done'}</span></li>`).join('') || '<li class="muted">None yet</li>'}</ul>
    <p class="foot"><a href="#/ladder">Kira Ladder</a> <button class="linkish" data-act="out">Sign out</button></p></main>`);
  paint();
  offs.push(D.watchRecent(t => { list = t; paint(); }));
  root.onsubmit = async e => {
    e.preventDefault();
    const name = (document.getElementById('tname') as HTMLInputElement).value;
    ui.teams = (document.getElementById('teams') as HTMLInputElement).checked;
    try { const id = await D.createTournament(name, ui.format as Format, ui.teams); location.hash = `#/host/${id}`; } catch (x) { fail(x); }
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'fmt') { ui.teams = (document.getElementById('teams') as HTMLInputElement).checked; ui.format = b.dataset.f; paint(); }
    if (b.dataset.act === 'out') { await D.hostSignOut(); route(); }
  };
}

async function hostTournament(tid: string) {
  const gen = routeGen;
  const ok = await D.isHost();
  if (gen !== routeGen) return;
  if (!ok) { location.hash = '#/host'; return; }
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [];
  paint = () => {
    if (!t) return render(`${top('Host', '#/host')}<main class="wrap"><p class="muted on-dark">Loading</p></main>`);
    let body = '';
    if (t.status === 'signup') {
      const n = t.teams ? Math.ceil(entries.length / 2) : entries.length;
      body = `<div class="card qr-card"><img data-qr="${joinUrl(t.id)}" alt="QR code to sign up for ${esc(t.name)}" width="180" height="180">
          <div><strong>Sign-up is open</strong><p class="muted small">Guests scan this, or the QR on the table, and type a nickname.</p>
          <a class="small" href="#/tv/${t.id}" target="_blank" rel="noopener">Open the TV board</a></div></div>
        <h2>${entries.length} signed up${t.teams ? `, ${n} teams` : ''}</h2>
        <ul class="roster">${entries.map((e, i) => `<li>${ball(i + 1)}<span>${esc(e.name)}</span><span class="muted small">${e.id.startsWith('g_') ? 'added by you' : 'phone'}</span><button class="x" data-act="rm" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">Remove</button></li>`).join('')}</ul>
        <form class="row" data-act="guest"><label class="sr" for="gname">Add someone without a phone</label><input id="gname" maxlength="20" placeholder="Add someone without a phone"><button class="btn small" type="submit">Add</button></form>
        ${errBox()}<button class="btn" data-act="start" ${n < 2 ? 'disabled' : ''}>Draw and start</button>
        <button class="btn quiet" data-act="del">Delete this tournament</button>`;
    } else if (t.status === 'live') {
      body = `<p class="muted on-dark">Tap the winner when a game ends. When both players report the same result on their phones, it is saved by itself while this page or the TV board is open on a device where you are signed in.</p>
        ${errBox()}${board(t, true, ui.pending, reports)}
        ${crownBox(t)}
        <a class="btn quiet" href="#/tv/${t.id}" target="_blank" rel="noopener">Open the TV board</a>`;
    } else {
      body = `<div class="card gold center"><span class="small caps">Champion of the night</span><strong class="big-name">${esc(nameOf(t, t.champion ?? ''))}</strong><p>Saved to the Kira Ladder.</p></div>${board(t, false)}`;
    }
    render(`${top('Host', '#/host')}<main class="wrap"><h1 class="title">${esc(t.name)}</h1>${body}</main>`);
  };
  paint();
  offs.push(D.watchTournament(tid, x => { t = x; if (!x) location.hash = '#/host'; paint(); autoApply(tid, t, reports); }));
  offs.push(D.watchEntries(tid, x => { entries = x; paint(); }));
  offs.push(D.watchReports(tid, x => { reports = x; paint(); autoApply(tid, t, reports); }));
  root.onsubmit = async e => {
    e.preventDefault();
    const i = document.getElementById('gname') as HTMLInputElement; const v = i.value; i.value = '';
    await D.addGuest(tid, v).catch(fail);
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act; ui.err = '';
    if (act === 'rm') await D.removeEntry(tid, b.dataset.id!).catch(fail);
    if (act === 'start') { b.setAttribute('disabled', ''); await D.start(tid).catch(fail); }
    if (act === 'pick') { ui.pending = { m: b.dataset.m, w: b.dataset.w }; paint(); }
    if (act === 'cancel') { ui.pending = null; paint(); }
    if (act === 'confirm' && ui.pending) { const p = ui.pending; ui.pending = null; ui.saving = p.m; applying.add(tid + '/' + p.m); paint(); await D.decide(tid, p.m, p.w).catch(fail); ui.saving = null; paint(); }
    if (act === 'finish') { const top = leaders(t!); if (top.length === 1) { if (confirm(`Finish now? ${top[0].name} takes the title.`)) await D.finishNight(tid, top[0].id).catch(fail); } else { ui.crown = true; paint(); } }
    if (act === 'crown' && confirm(`Crown ${nameOf(t!, b.dataset.id!)} champion of the night?`)) { ui.crown = false; await D.finishNight(tid, b.dataset.id!).catch(fail); }
    if (act === 'nocrown') { ui.crown = false; paint(); }
    if (act === 'del' && confirm('Delete this tournament?')) { await D.deleteTournament(tid).catch(fail); location.hash = '#/host'; }
  };
}

// ---------- TV-tavla ----------
function tv(tid: string) {
  let t: D.T | null = null, entries: D.Entry[] = [], ladder: D.Player[] = [], reports: D.Report[] = [], host = false;
  D.isHost().then(h => { host = h; if (h) autoApply(tid, t, reports); });
  paint = () => {
    if (!t) return render('<main class="tvwrap"><p>Loading</p></main>');
    const q = playable(t), now = q[0], next = q[1];
    const vs = (m?: Match) => (m ? sides(t!, m).map(x => esc(nameOf(t!, x))).join(' v ') : '');
    const right = t.status === 'signup' ? `
      <div class="tvcard qr"><img data-qr="${joinUrl(t.id)}" alt="" width="260" height="260"><strong>Scan to sign up</strong></div>`
      : t.status === 'done' ? `<div class="tvcard gold"><span class="caps">Champion of the night</span><strong class="tvbig">${esc(nameOf(t, t.champion ?? ''))}</strong></div>`
      : `<div class="tvcard now"><span class="caps">Playing now</span><strong class="tvbig">${vs(now) || (t.format === 'roundrobin' ? 'Deciding the champion' : 'Waiting')}</strong></div>
         ${next ? `<div class="tvcard"><span class="caps">Next up</span><strong class="tvmid">${vs(next)}</strong></div>` : ''}
         <div class="tvcard follow"><img data-qr="${joinUrl(t.id)}" alt="" width="120" height="120"><span>Scan to follow the games and see when you play</span></div>`;
    const left = t.status === 'signup'
      ? `<h2>${entries.length} signed up</h2><div class="chips tvchips">${entries.map((e, i) => `<span class="chip">${ball(i + 1)}${esc(e.name)}</span>`).join('')}</div>`
      : board(t, false);
    render(`<main class="tvwrap">
      <header class="tvhead"><div><span class="caps gold-t">Kira pool night</span><h1>${esc(t.name)}</h1></div>
        <p>Follow on your phone<br><b>kirabarrestaurant.com/pool</b></p></header>
      <div class="tvgrid"><section class="tvleft">${left}</section>
      <aside class="tvright">${right}
        <div class="tvcard cream"><strong class="card-title">Kira Ladder</strong>
          <ol class="mini">${ladder.slice(0, 5).map(p => `<li><span>${esc(p.name)}</span><b>${p.rating ?? START_RATING}</b></li>`).join('') || '<li>First games tonight</li>'}</ol></div>
      </aside></div></main>`);
  };
  paint();
  offs.push(D.watchTournament(tid, x => { t = x; paint(); if (host) autoApply(tid, t, reports); }));
  offs.push(D.watchEntries(tid, x => { entries = x; paint(); }));
  offs.push(D.watchReports(tid, x => { reports = x; if (host) autoApply(tid, t, reports); }));
  offs.push(D.watchLadder(x => { ladder = x; paint(); }));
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
      : all.map((p, i) => `<li class="${p.id === myId ? 'me' : ''}">${ball(i + 1)}<span>${esc(p.name)}</span><span class="muted small">${p.wins ?? 0}-${p.losses ?? 0}</span><b>${p.rating}</b></li>`);
    const champs = recent.filter(t => t.status === 'done' && t.champion).slice(0, 10);
    const d = new Date().toLocaleString('en', { month: 'long' });
    render(`${top('Ladder')}<main class="wrap">
      <h1 class="hero">Kira Ladder</h1>
      <p class="lead">Beat someone above you and you climb more.</p>
      ${mine && (mine.played ?? 0) > 0 ? `<div class="card"><strong class="card-title">${esc(mine.name)}</strong>
        <div class="stats"><span><b>${mine.wins ?? 0}</b>wins</span><span><b>${mine.losses ?? 0}</b>losses</span><span><b>${mine.titles ?? 0}</b>titles</span><span><b>${mine.rating ?? START_RATING}</b>rating</span></div></div>` : ''}
      <div class="tabs" role="tablist"><button role="tab" aria-selected="${ui.tab === 'month'}" data-act="tab" data-t="month">${d}</button><button role="tab" aria-selected="${ui.tab === 'all'}" data-act="tab" data-t="all">All time</button></div>
      <ol class="ladder">${rows.join('') || '<li class="muted">No games yet</li>'}</ol>
      ${champs.length ? `<h2>Hall of fame</h2><ul class="plain">${champs.map(t => `<li><span>${esc(t.name)}</span><span>${esc(t.entrants.find(e => e.id === t.champion)?.name ?? '')}</span></li>`).join('')}</ul>` : ''}
      ${mine ? `<p class="foot small">Only nicknames are shown. <button class="linkish" data-act="delme">Delete my profile</button></p>` : ''}
    </main>`);
  };
  paint();
  offs.push(D.watchLadder(x => { all = x; paint(); }));
  offs.push(D.watchMonth(x => { month = x; paint(); }));
  offs.push(D.watchRecent(x => { recent = x; paint(); }));
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'tab') { ui.tab = b.dataset.t; paint(); }
    if (b.dataset.act === 'delme' && confirm('Delete your profile and your name from the ladder?')) { await D.deleteMe().catch(fail); mine = null; paint(); }
  };
}

route();
