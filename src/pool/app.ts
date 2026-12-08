/**
 * Kira Pool Nights: én side med ruter i adresselinjen (#/...).
 *  #/            kveldens turnering og siste resultater
 *  #/join        skiltet på gata: går rett til påmeldingen som er åpen
 *  #/t/<id>      spiller: meld deg på, sjekk inn, se når du spiller, meld resultat
 *  #/t/<id>/with/<spiller>  som over, men på lag med den som delte lenken
 *  #/host        Pim: logg inn, lag turnering
 *  #/host/<id>   Pim: påmelding med QR, trekk, trykk vinner
 *  #/tv/<id>     TV-tavla i baren
 *  #/ladder      Kira Ladder
 */
import './pool.css';
import QRCode from 'qrcode';
import * as D from './db';
import {
  FORMATS, LEVELS, LADDER_MIN, DEFAULT_MAX, type Format, type Match, playable, sides, standings, leaders, roundName, winnerOf,
  START_RATING, whenText, friendPairs,
} from './model';

const root = document.getElementById('app')!;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const COLORS = ['#f6c81a', '#1f6fd1', '#e23b2e', '#7a3fb0', '#ff6a2b', '#1f9d55', '#8d2b2b', '#15151a'];
const ball = (n: number) => `<span class="ball" style="--c:${COLORS[(n - 1) % 8]}"><b>${n}</b></span>`;
const joinUrl = (id: string) => `${location.origin}/pool/#/t/${id}`;
const streetUrl = () => `${location.origin}/pool/#/join`;
const NAME_KEY = 'kira-pool-name', LEVEL_KEY = 'kira-pool-level';
const savedLevel = () => { try { return Number(localStorage.getItem(LEVEL_KEY)) || 2; } catch { return 2; } };
const fmtLine = (t: D.T) => `${FORMATS.find(f => f.id === t.format)?.name ?? ''}${t.teams ? ', teams of two' : ''}`;
const capOf = (t: D.T) => (t.max ?? DEFAULT_MAX) * (t.teams ? 2 : 1);
/** Alle som har sjekket inn, i rekkefølgen de kom. */
const arrived = (entries: D.Entry[]) => D.seated({ max: 9999, teams: false }, entries);

/** Kort om hvordan kvelden går for seg. */
const HOW = `<details class="how"><summary>How it works</summary><ol>
  <li>Sign up here. It is free.</li>
  <li>Come to the bar and check in with the code from Pim. Your spot is safe once you are checked in.</li>
  <li>Pim draws the games at the start time. Players at the same level meet first.</li>
  <li>8-ball, one frame per match. The final is best of three.</li>
  <li>A foul gives the other side ball in hand. Call the pocket on the 8 only.</li>
  <li>Not at the table five minutes after your match is called: the other side wins.</li>
  <li>Both sides tap who won. Your level moves after every game, so the next one is more even.</li>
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
  stopAll(); ui = {}; paint = () => {}; root.onclick = null; root.onsubmit = null; document.title = baseTitle;
  // Vert som åpner innloggingslenken fra e-posten: fullfør, og gå til vertsiden.
  if (D.isHostLink()) {
    await D.finishHostLink(() => prompt('Type your email again to finish signing in'))
      .catch(e => { ui.err = 'That sign-in link did not work. Ask for a new one.'; console.warn(e); history.replaceState(null, '', location.pathname + '#/host'); });
  }
  const [, page, id, sub, arg] = (location.hash.replace(/^#\/?/, '/') || '/').split('/');
  document.body.className = page === 'tv' ? 'tv' : '';
  await D.me();
  if (gen !== routeGen) return;
  if (page === 'join') {
    const list = await D.recent().catch(() => [] as D.T[]);
    if (gen !== routeGen) return;
    const open = list.filter(t => t.status === 'signup');
    const pick = open.filter(t => t.daily && t.day).sort((a, b) => a.day!.localeCompare(b.day!))[0] ?? open[0];
    if (!pick) return home();
    history.replaceState(null, '', `#/t/${pick.id}`);
    return player(pick.id, '');
  }
  if (page === 't' && id) return player(id, sub === 'with' ? arg ?? '' : '');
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
        <p class="lead">Free to join. Sign up with a nickname, check in at the bar, and play someone at your own level.</p>
        ${open.length ? open.map(t => `
          <a class="card link big" href="#/t/${t.id}">
            <span class="tag ${t.status}">${t.status === 'signup' ? 'Sign-up open' : 'Playing now'}</span>
            <strong>${esc(t.name)}</strong>
            ${t.status === 'signup' && whenText(t) ? `<span class="when">${esc(whenText(t))}</span>` : ''}
            <span class="muted">${fmtLine(t)}</span>
          </a>`).join('') : `<div class="card"><strong>No tournament right now</strong><p class="muted">Pim opens sign-up on the night. Ask her when the next one is.</p></div>`}
        ${HOW}
        <a class="btn ghost" href="#/ladder">Kira Ladder</a>
        ${done.length ? `<h2>Last winners</h2><ul class="plain">${done.map(t => `<li><a href="#/t/${t.id}">${esc(t.name)}</a><span>${esc(t.entrants.find(e => e.id === t.champion)?.name ?? '')}</span></li>`).join('')}</ul>` : ''}
        <p class="foot"><a href="/">Back to Kira Bar</a> <a href="#/host">Host</a></p>
      </main>`);
  };
  paint();
  offs.push(D.watchRecent(t => { list = t; paint(); }));
}

// ---------- spiller ----------
function player(tid: string, withId: string) {
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [], loaded = false, lastCall = '';
  ui.name = savedName(); ui.level = savedLevel(); ui.withId = withId;
  D.myPlayer().then(p => { if (p?.name && !ui.name) { ui.name = p.name; paint(); } });
  const shareUrl = () => `${joinUrl(tid)}/with/${D.uid()}`;
  /** Lyd, vibrasjon og tittel når kampen din er klar. Siden må være åpen; uten det kan vi ikke nå telefonen. */
  const callOut = () => {
    if (!t || t.status !== 'live') { document.title = baseTitle; return; }
    const me = t.entrants.find(e => e.members.includes(D.uid())); if (!me) return;
    const q = playable(t), i = q.findIndex(m => sides(t!, m).includes(me.id));
    const key = i === 0 ? 'now:' + q[0].id : i === 1 ? 'next:' + q[1].id : '';
    document.title = i === 0 ? 'Your match is on now' : i === 1 ? 'You are next' : baseTitle;
    if (key && key !== lastCall) ping(i === 0 ? 4 : 1);
    lastCall = key;
  };
  paint = () => {
    if (!loaded) return render(`${top('')}<main class="wrap"><p class="muted">Loading</p></main>`);
    if (!t) return render(`${top('')}<main class="wrap"><div class="card"><strong>This tournament is gone</strong><p><a href="#/">See what is on</a></p></div></main>`);
    const myId = D.uid();
    const mine = entries.find(e => e.id === myId);
    const when = whenText(t);
    const head = `<h1 class="title">${esc(t.name)}</h1><p class="muted on-dark">${t.status === 'signup' && when ? esc(when) + '. ' : ''}${fmtLine(t)}</p>`;
    let body = '';
    if (t.status === 'signup') {
      const cap = capOf(t), here = arrived(entries), unit = t.teams ? 'players' : 'spots';
      const nameById = (id?: string) => entries.find(e => e.id === id)?.name ?? '';
      const pairs = friendPairs(entries);
      const partnerOf = (id: string) => { const p = pairs.find(x => x.includes(id)); return p ? (p[0] === id ? p[1] : p[0]) : ''; };
      const invited = entries.find(e => e.id === ui.withId && e.id !== myId);
      if (!mine) {
        body = `
        <form class="card" data-act="join">
          <label for="nick" class="label">What should we call you?</label>
          <input id="nick" maxlength="20" autocomplete="nickname" placeholder="Nickname" value="${esc(ui.name)}" required>
          <span class="label" id="lvl-l">How good are you at pool?</span>
          <div class="levels" role="radiogroup" aria-labelledby="lvl-l">${LEVELS.map(l => `<button type="button" role="radio" aria-checked="${ui.level === l.n}" class="lvl ${ui.level === l.n ? 'on' : ''}" data-act="lvl" data-n="${l.n}"><strong>${l.name}</strong><span>${l.note}</span></button>`).join('')}</div>
          <p class="muted small">Be honest, it only decides who you meet first. After a few games your real level shows.</p>
          ${t.teams ? (invited && !partnerOf(invited.id)
            ? `<p class="mate">You play on a team with <b>${esc(invited.name)}</b>. <button type="button" class="linkish dark" data-act="solo">Match me with someone else</button></p>`
            : `<p class="muted small">Teams of two. Alone? We pair you with someone so the teams are even. With a friend? Sign up first, then let your friend scan your screen.</p>`) : ''}
          <p class="muted small">Only your nickname shows on the board. No email, no password. This phone remembers you.</p>
          ${errBox()}<button class="btn" type="submit">Sign me up</button>
        </form>`;
      } else {
        const pos = here.findIndex(e => e.id === myId) + 1;
        const left = Math.max(0, cap - here.length);
        body = mine.in ? `
        <div class="card center ok"><span class="small caps">Checked in</span>
          <strong class="big-name">${pos <= cap ? `Your spot is safe, ${esc(mine.name)}` : `Waiting list, number ${pos - cap}`}</strong>
          <p class="muted">${pos <= cap ? `You are number ${pos} of ${cap}.` : 'You play if someone drops out.'} Pim draws the games${t.time ? ` at ${esc(t.time)}` : ' soon'}. Keep this page open with the sound on. It rings when your match is on.</p></div>` : `
        <form class="card" data-act="checkin"><span class="small caps">Signed up as ${esc(mine.name)}</span>
          <strong class="card-title">Check in at the bar</strong>
          <p class="muted">Your spot is safe once you are checked in. Ask Pim for tonight's code when you arrive. ${left ? `${left} of ${cap} ${unit} left.` : 'All spots are taken, but you can check in for the waiting list.'}</p>
          <label class="sr" for="code">Code from Pim</label>
          <div class="row"><input id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="Code from Pim" required><button class="btn small" type="submit">Check in</button></div>
          ${errBox()}</form>`;
        if (t.teams) {
          const partner = partnerOf(myId);
          body += partner ? `
        <div class="card"><span class="small caps">Your team</span><strong class="big-name">${esc(mine.name)} &amp; ${esc(nameById(partner))}</strong>
          ${mine.mate ? '<button class="btn quiet" data-act="solo">Match me with someone else</button>' : '<p class="muted small">Not right? Tell Pim at the bar.</p>'}</div>`
            : invited && !partnerOf(invited.id) ? `
        <div class="card"><strong>Play on a team with ${esc(invited.name)}?</strong><button class="btn" data-act="mate" data-id="${invited.id}">Yes, team up</button></div>` : `
        <div class="card qr-card"><img data-qr="${shareUrl()}" alt="QR code for your team-mate" width="140" height="140">
          <div><strong>Playing with a friend?</strong><p class="muted small">Let your friend scan this and sign up. If not, we pair you with someone so the teams are even.</p>
          <button class="btn small ghost-dark" data-act="share">${ui.copied ? 'Link copied' : 'Send the link'}</button></div></div>`;
        }
        body += `<button class="btn quiet on-dark" data-act="leave">Leave the tournament</button>`;
      }
      const chip = (e: D.Entry, i: number) => `<span class="chip ${e.in ? '' : 'away'}">${e.in ? ball(i + 1) : '<span class="dot"></span>'}${esc(e.name)}</span>`;
      const away = entries.filter(e => !e.in);
      body += `<h2>${here.length} checked in${away.length ? `, ${away.length} on the way` : ''}</h2>
        <div class="chips">${[...here.map(chip), ...away.map(chip)].join('') || '<span class="muted on-dark">No one yet. Be the first.</span>'}</div>${HOW}`;
    } else {
      body = myStatus(t, reports, myId) + board(t, false);
    }
    render(`${top('')}<main class="wrap">${head}${body}<a class="btn ghost" href="#/ladder">Kira Ladder</a></main>`);
  };
  paint();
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
      try { localStorage.setItem(NAME_KEY, name); localStorage.setItem(LEVEL_KEY, String(ui.level)); } catch { /* ok */ }
      const mate = t?.teams && entries.some(x => x.id === ui.withId) ? ui.withId : '';
      await D.join(tid, name, ui.level, mate).catch(fail);
    }
    if (act === 'checkin') {
      const i = document.getElementById('code') as HTMLInputElement;
      await D.checkIn(tid, i.value).then(() => ping(1), fail);
    }
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'lvl') { keepNick(); ui.level = Number(b.dataset.n); paint(); }
    if (act === 'solo') { keepNick(); ui.withId = ''; if (entries.some(x => x.id === D.uid())) await D.setMate(tid, '').catch(fail); paint(); }
    if (act === 'mate') await D.setMate(tid, b.dataset.id!).catch(fail);
    if (act === 'share') {
      const url = shareUrl();
      try { if (navigator.share) await navigator.share({ title: 'Pool at Kira', text: 'Play on my team at Kira tonight', url }); else { await navigator.clipboard.writeText(url); ui.copied = true; paint(); } } catch { /* avbrutt */ }
    }
    if (act === 'leave' && confirm('Leave the tournament? Your spot goes to someone else.')) await D.leave(tid).catch(fail);
    if (act === 'report') await D.report(tid, b.dataset.m!, b.dataset.w!).catch(fail);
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
  ui.format = 'knockout'; ui.teams = true; ui.daily = true; ui.time = '20:00'; ui.max = DEFAULT_MAX; ui.tname = 'Kira daily pool';
  const keep = () => {
    const v = (id: string) => document.getElementById(id) as HTMLInputElement | null;
    if (!v('tname')) return;
    ui.tname = v('tname')!.value; ui.teams = v('teams')!.checked; ui.daily = v('daily')!.checked; ui.time = v('ttime')!.value || '20:00';
    ui.max = Math.min(32, Math.max(2, Number(v('tmax')!.value) || DEFAULT_MAX));
  };
  paint = () => render(`${top('Host')}<main class="wrap">
    <form class="card" data-act="create"><h1 class="card-title">New tournament</h1>
      <label class="label" for="tname">Name</label>
      <input id="tname" maxlength="40" value="${esc(ui.tname)}" required>
      <span class="label">Format</span>
      <div class="formats">${FORMATS.map(f => `<button type="button" class="fmt ${ui.format === f.id ? 'on' : ''}" data-act="fmt" data-f="${f.id}" aria-pressed="${ui.format === f.id}"><strong>${f.name}</strong><span>${f.note}</span></button>`).join('')}</div>
      <label class="check"><input type="checkbox" id="teams" ${ui.teams ? 'checked' : ''}> Teams of two (friends stay together, the rest are paired evenly)</label>
      <label class="check"><input type="checkbox" id="daily" ${ui.daily ? 'checked' : ''}> Every day (tomorrow's sign-up opens by itself when you draw)</label>
      <div class="two"><div><label class="label" for="ttime">Start time</label><input id="ttime" type="time" value="${esc(ui.time)}"></div>
        <div><label class="label" for="tmax">Most teams or players</label><input id="tmax" type="number" inputmode="numeric" min="2" max="32" value="${ui.max}"></div></div>
      ${errBox()}<button class="btn" type="submit">Open sign-up</button></form>
    <h2>Your tournaments</h2>
    <ul class="plain">${list.map(t => `<li><a href="#/host/${t.id}">${esc(t.name)}${t.day ? `, ${esc(t.day.slice(5))}` : ''}</a><span>${t.status === 'signup' ? 'Sign-up' : t.status === 'live' ? 'Live' : 'Done'}</span></li>`).join('') || '<li class="muted">None yet</li>'}</ul>
    <h2>The sign on the street</h2>
    <div class="card qr-card"><img data-qr="${streetUrl()}" alt="QR code for the street sign" width="140" height="140">
      <div><strong>One code for every day</strong><p class="muted small">Print this once. It always opens the sign-up that is open right now.</p><p class="small">${esc(streetUrl().replace(/^https?:\/\//, ''))}</p></div></div>
    <p class="foot"><a href="#/ladder">Kira Ladder</a> <button class="linkish" data-act="out">Sign out</button></p></main>`);
  paint();
  offs.push(D.watchRecent(t => { list = t; keep(); paint(); }));
  root.onsubmit = async e => {
    e.preventDefault(); keep(); ui.err = '';
    try { const id = await D.createTournament(ui.tname, ui.format as Format, ui.teams, { daily: ui.daily, time: ui.time, max: ui.max }); location.hash = `#/host/${id}`; } catch (x) { fail(x); }
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    if (b.dataset.act === 'fmt') { keep(); ui.format = b.dataset.f; paint(); }
    if (b.dataset.act === 'out') { await D.hostSignOut(); route(); }
  };
}

async function hostTournament(tid: string) {
  const gen = routeGen;
  const ok = await D.isHost();
  if (gen !== routeGen) return;
  if (!ok) { location.hash = '#/host'; return; }
  let t: D.T | null = null, entries: D.Entry[] = [], reports: D.Report[] = [], code = '';
  paint = () => {
    if (!t) return render(`${top('Host', '#/host')}<main class="wrap"><p class="muted on-dark">Loading</p></main>`);
    let body = '';
    if (t.status === 'signup') {
      const cap = capOf(t), here = arrived(entries), playing = D.seated(t, entries);
      const n = t.teams ? Math.ceil(playing.length / 2) : playing.length;
      const pairs = friendPairs(entries);
      const mateOf = (id: string) => { const p = pairs.find(x => x.includes(id)); const o = p ? (p[0] === id ? p[1] : p[0]) : ''; return entries.find(e => e.id === o)?.name ?? ''; };
      const row = (e: D.Entry) => {
        const pos = here.findIndex(x => x.id === e.id) + 1, mate = t!.teams ? mateOf(e.id) : '';
        return `<li class="${e.in ? 'here' : ''}">${pos ? ball(pos) : '<span class="dot"></span>'}
          <span>${esc(e.name)}<small>${mate ? `with ${esc(mate)}` : e.id.startsWith('g_') ? 'added by you' : ''}${pos > cap ? ' waiting list' : ''}</small></span>
          <button class="pill" data-act="lvl" data-id="${e.id}" data-n="${e.level ?? 2}" aria-label="Level ${e.level ?? 2} for ${esc(e.name)}. Tap to change.">Level ${e.level ?? 2}</button>
          <button class="pill ${e.in ? 'on' : ''}" data-act="arr" data-id="${e.id}" aria-pressed="${!!e.in}">${e.in ? 'Here' : 'Not here'}</button>
          <button class="x" data-act="rm" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">Remove</button></li>`;
      };
      const away = entries.filter(e => !e.in);
      body = `<p class="muted on-dark">${esc(whenText(t))}${whenText(t) ? '. ' : ''}${fmtLine(t)}. Room for ${cap} players.</p>
        <div class="card center"><span class="small caps">Check-in code tonight</span><strong class="code">${esc(code) || 'None'}</strong>
          <p class="muted small">Tell guests this code when they come to the bar. They type it on their phone and their spot is safe.</p>
          <button class="btn quiet" data-act="newcode">New code</button></div>
        <div class="card qr-card"><img data-qr="${joinUrl(t.id)}" alt="QR code to sign up for ${esc(t.name)}" width="140" height="140">
          <div><strong>Sign-up is open</strong><p class="muted small">Guests scan this, or the sign on the street, and pick a nickname and a level.</p>
          <a class="small" href="#/tv/${t.id}" target="_blank" rel="noopener">Open the TV board</a></div></div>
        <h2>${here.length} here, ${away.length} not here yet</h2>
        <ul class="roster">${[...here, ...away].map(row).join('')}</ul>
        ${away.length ? '<button class="btn quiet on-dark" data-act="arrall">Mark everyone as here</button>' : ''}
        <form class="row" data-act="guest"><label class="sr" for="gname">Add someone without a phone</label><input id="gname" maxlength="20" placeholder="Add someone without a phone"><button class="btn small" type="submit">Add</button></form>
        ${errBox()}<button class="btn" data-act="start" ${n < 2 ? 'disabled' : ''}>Draw and start with ${playing.length}</button>
        <p class="muted on-dark small">Only guests marked as here are drawn. ${t.teams ? 'Teams are made even from the levels.' : 'Players at the same level meet first.'}${t.daily ? ' Tomorrow\'s sign-up opens when you draw.' : ''}</p>
        <button class="btn quiet on-dark" data-act="del">Delete this tournament</button>`;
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
  offs.push(D.watchCode(tid, x => { code = x; paint(); }));
  root.onsubmit = async e => {
    e.preventDefault();
    const i = document.getElementById('gname') as HTMLInputElement; const v = i.value; i.value = '';
    await D.addGuest(tid, v).catch(fail);
  };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b) return;
    const act = b.dataset.act; ui.err = '';
    if (act === 'rm' && confirm('Remove this player?')) await D.removeEntry(tid, b.dataset.id!).catch(fail);
    if (act === 'arr') await D.setArrived(tid, b.dataset.id!, b.getAttribute('aria-pressed') !== 'true').catch(fail);
    if (act === 'arrall') await D.arriveAll(tid, entries.filter(x => !x.in).map(x => x.id)).catch(fail);
    if (act === 'lvl') await D.setLevel(tid, b.dataset.id!, (Number(b.dataset.n) % LEVELS.length) + 1).catch(fail);
    if (act === 'newcode' && confirm('Make a new code? The old one stops working.')) await D.newCheckInCode(tid).catch(fail);
    if (act === 'start') {
      const out = entries.length - D.seated(t!, entries).length;
      if (out && !confirm(`${out} signed up but ${out === 1 ? 'is' : 'are'} not in the draw (not here, or past the limit). Start without them?`)) return;
      b.setAttribute('disabled', ''); await D.start(tid).catch(fail);
    }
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
      <div class="tvcard qr"><img data-qr="${joinUrl(t.id)}" alt="" width="260" height="260"><strong>Scan to sign up</strong><span>${esc(whenText(t))}${whenText(t) ? '. ' : ''}Free to join</span></div>`
      : t.status === 'done' ? `<div class="tvcard gold"><span class="caps">Champion of the night</span><strong class="tvbig">${esc(nameOf(t, t.champion ?? ''))}</strong></div>`
      : `<div class="tvcard now"><span class="caps">Playing now</span><strong class="tvbig">${vs(now) || (t.format === 'roundrobin' ? 'Deciding the champion' : 'Waiting')}</strong></div>
         ${next ? `<div class="tvcard"><span class="caps">Next up</span><strong class="tvmid">${vs(next)}</strong></div>` : ''}
         <div class="tvcard follow"><img data-qr="${joinUrl(t.id)}" alt="" width="120" height="120"><span>Scan to follow the games and see when you play</span></div>`;
    const left = t.status === 'signup'
      ? `<h2>${arrived(entries).length} checked in, ${entries.filter(e => !e.in).length} on the way</h2><div class="chips tvchips">${[...arrived(entries), ...entries.filter(e => !e.in)].map((e, i) => `<span class="chip ${e.in ? '' : 'away'}">${e.in ? ball(i + 1) : '<span class="dot"></span>'}${esc(e.name)}</span>`).join('')}</div>`
      : board(t, false);
    render(`<main class="tvwrap">
      <header class="tvhead"><div><span class="caps gold-t">Kira pool night</span><h1>${esc(t.name)}</h1></div>
        <p>Follow on your phone<br><b>kirabarrestaurant.com/pool</b></p></header>
      <div class="tvgrid"><section class="tvleft">${left}</section>
      <aside class="tvright">${right}
        <div class="tvcard cream"><strong class="card-title">Kira Ladder</strong>
          <ol class="mini">${ladder.filter(p => (p.played ?? 0) >= LADDER_MIN).slice(0, 5).map(p => `<li><span>${esc(p.name)}</span><b>${p.rating ?? START_RATING}</b></li>`).join('') || '<li>First games tonight</li>'}</ol></div>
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
