// Legger kveldens storkamp ut som innlegg på Kiras Google-bedriftsprofil.
// Kjøres av .github/workflows/google-post.yml i to steg:
//   --forslag   leser post.json fra nettsiden og viser bilde + tekst i GitHub (venter på godkjenning)
//   --publiser  kjøres først når Fredrik har godkjent; poster til Google
// Lokalt: node scripts/gbp-post.mjs --dry [--fil dist/football/post.json]  viser nøyaktig hva som ville blitt sendt.
// Trenger ingen pakker, bare Node 22.
import fs from 'node:fs';

const SITE = 'https://kirabarrestaurant.com';
const args = process.argv.slice(2);
const mode = args.includes('--publiser') ? 'publiser' : args.includes('--forslag') ? 'forslag' : 'dry';
const fileArg = args.includes('--fil') ? args[args.indexOf('--fil') + 1] : null;
const env = process.env;
const summaryFile = env.GITHUB_STEP_SUMMARY;
const outFile = env.GITHUB_OUTPUT;
const say = (s) => { console.log(s); if (summaryFile) fs.appendFileSync(summaryFile, s + '\n'); };
const output = (k, v) => { if (outFile) fs.appendFileSync(outFile, `${k}=${v}\n`); };

async function loadPost() {
  if (fileArg) return JSON.parse(fs.readFileSync(fileArg, 'utf8'));
  const r = await fetch(`${SITE}/football/post.json?v=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`fant ikke post.json på nettsiden (${r.status})`);
  return r.json();
}

/** Samui-tid (UTC+7) som dato- og klokkeslett-objekter, slik Google vil ha dem. */
function local(t) {
  const d = new Date(t + 7 * 3600e3);
  return {
    date: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() },
    time: { hours: d.getUTCHours(), minutes: d.getUTCMinutes(), seconds: 0, nanos: 0 },
  };
}

function body(p) {
  const s = local(p.start), e = local(p.end);
  return {
    languageCode: 'en',
    topicType: 'EVENT',
    summary: p.summary,
    event: { title: p.title, schedule: { startDate: s.date, startTime: s.time, endDate: e.date, endTime: e.time } },
    media: [{ mediaFormat: 'PHOTO', sourceUrl: p.image }],
    callToAction: { actionType: 'LEARN_MORE', url: p.url },
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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

/** Sjekker at godkjenningen faktisk er slått på, så ingenting kan gå ut uten at Fredrik har sagt ja. */
async function guardReview() {
  const repo = env.GITHUB_REPOSITORY;
  if (!repo) return true;
  const r = await fetch(`https://api.github.com/repos/${repo}/environments/google-post`, {
    headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${env.GITHUB_TOKEN}` },
  });
  const j = r.ok ? await r.json() : {};
  const ok = (j.protection_rules ?? []).some((x) => x.type === 'required_reviewers' && x.reviewers?.length);
  return ok;
}

/** Morgenbyggingen kjører flere ganger om dagen. Har en tidligere kjøring i dag allerede lagt fram et forslag, kommer det ikke et til. */
async function alreadyProposed() {
  const repo = env.GITHUB_REPOSITORY;
  if (!repo) return false;
  const h = { accept: 'application/vnd.github+json', authorization: `Bearer ${env.GITHUB_TOKEN}` };
  const since = new Date(Date.now() - 20 * 3600e3).toISOString();
  const runs = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/google-post.yml/runs?per_page=20&created=>=${since}`, { headers: h }).then((r) => r.json());
  for (const run of runs.workflow_runs ?? []) {
    if (String(run.id) === String(env.GITHUB_RUN_ID)) continue;
    if (run.status === 'waiting') return true;
    const jobs = await fetch(run.jobs_url, { headers: h }).then((r) => r.json());
    if ((jobs.jobs ?? []).some((j) => j.name === 'publiser' && j.conclusion !== 'skipped')) return true;
  }
  return false;
}

async function main() {
  const p = await loadPost();
  if (p.none) { say(`Ingen storkamp i kveld (${p.night}). Ingenting å legge ut.`); output('post', 'no'); return; }
  if ((p.kickoff ?? p.start) <= Date.now()) { say(`Kampen har allerede startet (${p.title}). Legger ikke ut.`); output('post', 'no'); return; }
  const b = body(p);

  if (mode === 'forslag') {
    if (await alreadyProposed()) { say(`Forslaget for kvelden (${p.night}) er allerede lagt fram i en tidligere kjøring i dag.`); output('post', 'no'); return; }
    if (!(await guardReview())) { say('Miljøet google-post har ingen godkjenner ennå. Legger ikke fram noe forslag, så ingenting kan gå ut uten ja.'); output('post', 'no'); return; }
    say(`## Forslag til Google-innlegg\n\n![bilde](${p.image})\n\n**${p.title}**\n\n\`\`\`\n${p.summary}\n\`\`\`\n\nKnapp: Learn more → ${p.url}\n\nGodkjenn med «Review deployments» → google-post → Approve. Avvis hvis det ikke skal ut.`);
    output('post', 'yes');
    return;
  }
  if (mode === 'dry') { console.log(JSON.stringify(b, null, 2)); return; }

  // publiser
  if (!env.GBP_CLIENT_ID || !env.GBP_CLIENT_SECRET || !env.GBP_REFRESH_TOKEN || !env.GBP_LOCATION) {
    say('Google-innlegg er ikke satt opp ennå (mangler nøkler i miljøet google-post). Ingenting lagt ut.');
    return;
  }
  const img = await fetch(p.image, { method: 'HEAD' });
  if (!img.ok) throw new Error(`bildet ligger ikke ute ennå: ${p.image}`);
  const auth = { authorization: `Bearer ${await token()}` };
  const base = `https://mybusiness.googleapis.com/v4/${env.GBP_LOCATION}/localPosts`;
  const list = await fetch(`${base}?pageSize=20`, { headers: auth }).then((r) => r.json());
  if ((list.localPosts ?? []).some((x) => x.event?.title === b.event.title && same(x.event?.schedule?.startDate, b.event.schedule.startDate))) {
    say(`Allerede lagt ut: ${p.title}. Hopper over.`);
    return;
  }
  const r = await fetch(base, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google sa nei (${r.status}): ${JSON.stringify(j.error ?? j)}`);
  say(`Lagt ut på Google: ${p.title}${j.searchUrl ? `\n${j.searchUrl}` : ''}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
