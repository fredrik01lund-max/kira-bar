// Ukesrapport for Kira på Google: visninger, klikk, anrop, veibeskrivelser, søkeord og nye anmeldelser,
// sendt som e-post fra Kiras Gmail-konto (den samme kontoen som eier Google-profilen).
// Kjøres av .github/workflows/ukesrapport.yml hver mandag.
//   node scripts/ukesrapport.mjs --send            henter tallene og sender e-posten (trenger GBP_*-hemmelighetene)
//   node scripts/ukesrapport.mjs --dry [--ut fil]  henter tallene og skriver e-posten til fil i stedet for å sende
//   node scripts/ukesrapport.mjs --eksempel --ut fil  lager en forhåndsvisning med oppdiktede tall, uten Google
// Trenger ingen pakker, bare Node 22.
import fs from 'node:fs';

const env = process.env;
const args = process.argv.slice(2);
const mode = args.includes('--send') ? 'send' : args.includes('--eksempel') ? 'eksempel' : 'dry';
const outArg = args.includes('--ut') ? args[args.indexOf('--ut') + 1] : 'ukesrapport.html';
const DAY = 864e5;
const summaryFile = env.GITHUB_STEP_SUMMARY;
const say = (s) => { console.log(s); if (summaryFile) fs.appendFileSync(summaryFile, s + '\n'); };

// Googles tall kommer 2–5 dager etter. Uka i rapporten slutter derfor fire dager før den sendes.
const LAG = 4;
const METRICS = {
  views: ['BUSINESS_IMPRESSIONS_MOBILE_SEARCH', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH', 'BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_MAPS'],
  search: ['BUSINESS_IMPRESSIONS_MOBILE_SEARCH', 'BUSINESS_IMPRESSIONS_DESKTOP_SEARCH'],
  maps: ['BUSINESS_IMPRESSIONS_MOBILE_MAPS', 'BUSINESS_IMPRESSIONS_DESKTOP_MAPS'],
  directions: ['BUSINESS_DIRECTION_REQUESTS'],
  calls: ['CALL_CLICKS'],
  website: ['WEBSITE_CLICKS'],
  menu: ['BUSINESS_FOOD_MENU_CLICKS'],
};
const ALL = [...new Set(Object.values(METRICS).flat())];

const ymd = (t) => { const d = new Date(t); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }; };
const key = (o) => `${o.year}-${String(o.month).padStart(2, '0')}-${String(o.day).padStart(2, '0')}`;
const nice = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Samui-dato i dag, uten klokkeslett.
const today = Math.floor((Date.now() + 7 * 3600e3) / DAY) * DAY;
const end = today - LAG * DAY;            // siste dag i uka (med)
const start = end - 6 * DAY;              // første dag i uka
const prevStart = start - 7 * DAY;        // uka før, til sammenligning

async function token() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GBP_CLIENT_ID, client_secret: env.GBP_CLIENT_SECRET, refresh_token: env.GBP_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google godtok ikke innloggingen (${j.error}). Kjør scripts/gbp-oppsett.mjs på nytt.`);
  return j.access_token;
}

async function get(url, tok) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${url.split('?')[0]}: ${r.status} ${j.error?.message ?? ''}`);
  return j;
}

/** Daglige tall per metrikk, fra prevStart til end. Google utelater dager med 0. */
async function daily(tok, loc) {
  const p = new URLSearchParams();
  for (const m of ALL) p.append('dailyMetrics', m);
  const a = ymd(prevStart), b = ymd(end);
  p.set('dailyRange.start_date.year', a.year); p.set('dailyRange.start_date.month', a.month); p.set('dailyRange.start_date.day', a.day);
  p.set('dailyRange.end_date.year', b.year); p.set('dailyRange.end_date.month', b.month); p.set('dailyRange.end_date.day', b.day);
  const j = await get(`https://businessprofileperformance.googleapis.com/v1/${loc}:fetchMultiDailyMetricsTimeSeries?${p}`, tok);
  const out = {};
  for (const multi of j.multiDailyMetricTimeSeries ?? []) {
    for (const s of multi.dailyMetricTimeSeries ?? []) {
      const m = (out[s.dailyMetric] ??= {});
      for (const v of s.timeSeries?.datedValues ?? []) m[key(v.date)] = Number(v.value ?? 0);
    }
  }
  return out;
}

/** Søkeord fra siste hele måned (Google gir dem bare per måned). */
async function keywords(tok, loc) {
  const d = new Date(today);
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  const p = new URLSearchParams({
    'monthlyRange.start_month.year': m.getUTCFullYear(), 'monthlyRange.start_month.month': m.getUTCMonth() + 1,
    'monthlyRange.end_month.year': m.getUTCFullYear(), 'monthlyRange.end_month.month': m.getUTCMonth() + 1,
  });
  const out = [];
  let pageToken = '';
  do {
    if (pageToken) p.set('pageToken', pageToken);
    const j = await get(`https://businessprofileperformance.googleapis.com/v1/${loc}/searchkeywords/impressions/monthly?${p}`, tok);
    for (const k of j.searchKeywordsCounts ?? []) {
      const v = k.insightsValue ?? {};
      out.push({ word: k.searchKeyword, n: v.value != null ? Number(v.value) : null, under: v.threshold != null ? Number(v.threshold) : null });
    }
    pageToken = j.nextPageToken ?? '';
  } while (pageToken && out.length < 100);
  out.sort((x, y) => (y.n ?? y.under ?? 0) - (x.n ?? x.under ?? 0));
  return { month: m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), list: out.slice(0, 10) };
}

/** Anmeldelser som kom inn de siste sju dagene (fram til i dag, ikke forsinket). */
async function reviews(tok, accountLoc) {
  const j = await get(`https://mybusiness.googleapis.com/v4/${accountLoc}/reviews?pageSize=50&orderBy=updateTime%20desc`, tok);
  const since = today - 7 * DAY - 7 * 3600e3;
  const stars = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  return {
    average: j.averageRating ?? null,
    total: j.totalReviewCount ?? null,
    fresh: (j.reviews ?? []).filter((r) => Date.parse(r.createTime) >= since).map((r) => ({
      name: r.reviewer?.displayName ?? 'Guest', stars: stars[r.starRating] ?? 0,
      text: (r.comment ?? '').replace(/\(Translated by Google\)[\s\S]*$/, '').trim(), replied: !!r.reviewReply,
    })),
  };
}

/** Innlegg Kira la ut på profilen de siste sju dagene. */
async function posts(tok, accountLoc) {
  const j = await get(`https://mybusiness.googleapis.com/v4/${accountLoc}/localPosts?pageSize=20`, tok);
  const since = today - 7 * DAY - 7 * 3600e3;
  return (j.localPosts ?? []).filter((p) => Date.parse(p.createTime) >= since).map((p) => ({ title: p.event?.title ?? p.summary?.split('\n')[0] ?? 'Post', state: p.state }));
}

function sums(data) {
  const sumRange = (metrics, a, b) => {
    let n = 0;
    for (const m of metrics) for (let t = a; t <= b; t += DAY) n += data[m]?.[key(ymd(t))] ?? 0;
    return n;
  };
  const out = {};
  for (const [k, metrics] of Object.entries(METRICS)) out[k] = { now: sumRange(metrics, start, end), before: sumRange(metrics, prevStart, start - DAY) };
  out.days = [];
  for (let t = start; t <= end; t += DAY) out.days.push({ t, views: sumRange(METRICS.views, t, t), actions: sumRange([...METRICS.directions, ...METRICS.calls, ...METRICS.website], t, t) });
  return out;
}

function change(now, before) {
  if (!before && !now) return '<span style="color:#7a8a99">same</span>';
  if (!before) return '<span style="color:#1d7a46">new</span>';
  const p = Math.round(((now - before) / before) * 100);
  if (p === 0) return '<span style="color:#7a8a99">same</span>';
  return p > 0 ? `<span style="color:#1d7a46">+${p}%</span>` : `<span style="color:#b3261e">${p}%</span>`;
}

function html({ s, kw, rv, ps, example }) {
  const row = (label, k, help) => `<tr><td style="padding:10px 12px;border-top:1px solid #e3e8ee"><b>${label}</b><br><span style="color:#5b6b7b;font-size:13px">${help}</span></td>`
    + `<td style="padding:10px 12px;border-top:1px solid #e3e8ee;text-align:right;font-size:20px;font-weight:700">${s[k].now}</td>`
    + `<td style="padding:10px 12px;border-top:1px solid #e3e8ee;text-align:right;font-size:14px">${change(s[k].now, s[k].before)}<br><span style="color:#7a8a99;font-size:12px">was ${s[k].before}</span></td></tr>`;
  const max = Math.max(1, ...s.days.map((d) => d.views));
  const bars = s.days.map((d) => `<td style="vertical-align:bottom;text-align:center;padding:0 3px"><div style="font-size:11px;color:#5b6b7b">${d.views}</div>`
    + `<div style="height:${Math.max(2, Math.round((d.views / max) * 70))}px;background:#1c4467;border-radius:3px 3px 0 0"></div>`
    + `<div style="font-size:11px;color:#5b6b7b;padding-top:3px">${new Date(d.t).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</div></td>`).join('');
  const kwRows = kw.list.length
    ? kw.list.map((k) => `<tr><td style="padding:5px 12px;border-top:1px solid #eef1f4">${esc(k.word)}</td><td style="padding:5px 12px;border-top:1px solid #eef1f4;text-align:right">${k.n ?? `under ${k.under}`}</td></tr>`).join('')
    : '<tr><td style="padding:8px 12px;color:#5b6b7b">Google has no search words for this month yet.</td></tr>';
  const rvHtml = rv.fresh.length
    ? rv.fresh.map((r) => `<div style="padding:10px 12px;border-top:1px solid #eef1f4"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b> ${esc(r.name)}${r.replied ? '' : ' <span style="color:#b3261e;font-size:13px">(not answered yet)</span>'}`
      + (r.text ? `<div style="color:#33414f;margin-top:4px">${esc(r.text.slice(0, 400))}</div>` : '') + '</div>').join('')
    : '<div style="padding:8px 12px;color:#5b6b7b">No new reviews this week.</div>';
  const psHtml = ps.length ? ps.map((p) => `<li>${esc(p.title)}${p.state === 'LIVE' ? '' : ` <span style="color:#7a8a99">(${esc(p.state.toLowerCase().replace(/_/g, ' '))})</span>`}</li>`).join('') : '<li style="color:#5b6b7b">No posts this week.</li>';
  const actions = s.directions.now + s.calls.now + s.website.now;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#14202b">
<div style="max-width:600px;margin:0 auto;padding:18px 12px">
${example ? '<div style="background:#fff3cd;border:1px solid #e0c36a;padding:10px 12px;border-radius:8px;margin-bottom:12px"><b>EXAMPLE.</b> These numbers are made up, to show the layout.</div>' : ''}
<div style="background:#1c4467;color:#fff;border-radius:12px 12px 0 0;padding:18px 18px 14px">
<div style="font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#ffd98a">Kira on Google</div>
<div style="font-size:22px;font-weight:700;margin-top:4px">${nice(start)} to ${nice(end)}</div>
<div style="font-size:14px;margin-top:6px;color:#dfe7ef">${s.views.now} people saw Kira on Google. ${actions} of them called, asked for directions or opened the website.</div>
</div>
<div style="background:#fff;border-radius:0 0 12px 12px;padding:4px 0 12px">
<table style="width:100%;border-collapse:collapse;font-size:15px">
${row('Seen on Google', 'views', `Search ${s.search.now}, Maps ${s.maps.now}`)}
${row('Directions', 'directions', 'Asked Google for the way to Kira')}
${row('Calls', 'calls', 'Pressed the call button')}
${row('Website', 'website', 'Opened kirabarrestaurant.com')}
${row('Menu', 'menu', 'Opened the menu on Google')}
</table>
<div style="padding:14px 12px 4px;font-weight:700">Seen per day</div>
<table style="width:100%;border-collapse:collapse;table-layout:fixed"><tr style="height:96px">${bars}</tr></table>
</div>

<div style="background:#fff;border-radius:12px;margin-top:12px;padding:12px 0">
<div style="padding:0 12px 6px;font-weight:700">What people searched for (${esc(kw.month)})</div>
<table style="width:100%;border-collapse:collapse;font-size:14px">${kwRows}</table>
</div>

<div style="background:#fff;border-radius:12px;margin-top:12px;padding:12px 0">
<div style="padding:0 12px 6px;font-weight:700">New reviews, last 7 days</div>
${rvHtml}
${rv.average ? `<div style="padding:8px 12px 0;color:#5b6b7b;font-size:13px">All reviews: ${Number(rv.average).toFixed(1)} stars from ${rv.total}.</div>` : ''}
</div>

<div style="background:#fff;border-radius:12px;margin-top:12px;padding:12px 12px 4px">
<div style="font-weight:700">Posts on Google, last 7 days</div>
<ul style="padding-left:20px;margin:8px 0">${psHtml}</ul>
</div>

<p style="color:#7a8a99;font-size:12px;line-height:1.5;padding:4px 4px 0">Google's numbers arrive a few days late, so this week ends ${nice(end)}. "Was" is the 7 days before. Sent automatically every Monday.</p>
</div></body></html>`;
}

function exampleData() {
  const data = {};
  const rnd = (n, i, j) => Math.round(n * (0.6 + ((i * 37 + j * 11) % 9) / 10));
  ALL.forEach((m, j) => {
    data[m] = {};
    const base = { BUSINESS_IMPRESSIONS_MOBILE_SEARCH: 40, BUSINESS_IMPRESSIONS_MOBILE_MAPS: 55, BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: 6, BUSINESS_IMPRESSIONS_DESKTOP_MAPS: 4, BUSINESS_DIRECTION_REQUESTS: 3, CALL_CLICKS: 1, WEBSITE_CLICKS: 1, BUSINESS_FOOD_MENU_CLICKS: 2 }[m] ?? 1;
    for (let t = prevStart, i = 0; t <= end; t += DAY, i++) data[m][key(ymd(t))] = rnd(base, i, j);
  });
  return {
    s: sums(data),
    kw: { month: 'November 2026', list: [{ word: 'bar near me', n: 120 }, { word: 'kira bar', n: 64 }, { word: 'karaoke bophut', n: 31 }, { word: 'pool bar samui', n: 22 }, { word: 'sports bar bophut', n: null, under: 15 }] },
    rv: { average: 4.8, total: 150, fresh: [{ name: 'Example guest', stars: 5, text: 'Great cocktails and a fun pool table.', replied: false }] },
    ps: [{ title: 'Liverpool v Spurs on TV at Kira', state: 'LIVE' }],
    example: true,
  };
}

/** E-post som MIME, sendt med Gmail fra kontoen som er logget inn (Kiras). */
async function send(tok, to, subject, body) {
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
  const mime = [
    `To: ${to}`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(body).replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' },
    body: JSON.stringify({ raw: Buffer.from(mime, 'utf8').toString('base64url') }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Gmail sendte ikke e-posten: ${r.status} ${j.error?.message ?? ''}${r.status === 403 ? ' (kjør scripts/gbp-oppsett.mjs på nytt så nøkkelen får lov til å sende e-post)' : ''}`);
}

async function main() {
  let report;
  if (mode === 'eksempel') report = exampleData();
  else {
    for (const k of ['GBP_CLIENT_ID', 'GBP_CLIENT_SECRET', 'GBP_REFRESH_TOKEN', 'GBP_LOCATION']) if (!env[k]) throw new Error(`mangler ${k} (kjør scripts/gbp-oppsett.mjs)`);
    const tok = await token();
    const loc = env.GBP_LOCATION.replace(/^accounts\/[^/]+\//, '');
    const [data, kw, rv, ps] = await Promise.all([
      daily(tok, loc),
      keywords(tok, loc).catch((e) => { say(`Søkeord: ${e.message}`); return { month: '', list: [] }; }),
      reviews(tok, env.GBP_LOCATION).catch((e) => { say(`Anmeldelser: ${e.message}`); return { average: null, total: null, fresh: [] }; }),
      posts(tok, env.GBP_LOCATION).catch((e) => { say(`Innlegg: ${e.message}`); return []; }),
    ]);
    report = { s: sums(data), kw, rv, ps, example: false };
    if (mode === 'send') {
      if (!env.GBP_REPORT_TO) throw new Error('mangler GBP_REPORT_TO (kjør scripts/gbp-oppsett.mjs)');
      const subject = `Kira on Google: ${nice(start)} to ${nice(end)}`;
      await send(tok, env.GBP_REPORT_TO, subject, html(report));
      say(`Sendte «${subject}»: sett ${report.s.views.now}, veibeskrivelser ${report.s.directions.now}, anrop ${report.s.calls.now}, nettside ${report.s.website.now}, nye anmeldelser ${report.rv.fresh.length}.`);
      return;
    }
  }
  fs.writeFileSync(outArg, html(report));
  say(`Skrev ${outArg} (${nice(start)}–${nice(end)}, sett ${report.s.views.now})`);
}

await main();
