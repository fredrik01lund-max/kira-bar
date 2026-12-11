// Engangsoppsett for Google-innleggene. Kjøres av Fredrik selv, på egen PC, når Google har godkjent API-tilgangen:
//   node scripts/gbp-oppsett.mjs
// Spør etter klient-ID og klienthemmelighet (fra Google Cloud), åpner Googles innlogging i nettleseren,
// finner Kiras profil og lagrer nøklene rett i GitHub-miljøet google-post med gh. Ingenting skrives til disk.
import http from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';

const SCOPE = 'https://www.googleapis.com/auth/business.manage';
const REPO = 'fredrik01lund-max/kira-bar';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const clientId = (await rl.question('Klient-ID (OAuth-klient av typen Desktop app): ')).trim();
const clientSecret = (await rl.question('Klienthemmelighet: ')).trim();
rl.close();

// Google sender koden tilbake til en midlertidig adresse på denne PC-en.
const code = await new Promise((resolve, reject) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    const c = u.searchParams.get('code');
    res.end(c ? 'Ferdig. Du kan lukke denne fanen.' : 'Ingen kode. Prøv igjen.');
    srv.close();
    c ? resolve(c) : reject(new Error(u.searchParams.get('error') ?? 'ingen kode'));
  }).listen(0, '127.0.0.1', () => {
    const redirect = `http://127.0.0.1:${srv.address().port}`;
    srv.redirect = redirect;
    const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent',
    });
    console.log('\nÅpner Googles innlogging. Velg kontoen som administrerer Kira på Google.\n' + url + '\n');
    spawnSync('cmd', ['/c', 'start', '', url.replace(/&/g, '^&')], { shell: false });
  });
  globalThis.__srv = srv;
});

const redirect = globalThis.__srv.redirect;
const tok = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code' }),
}).then((r) => r.json());
if (!tok.refresh_token) throw new Error('Fikk ingen varig nøkkel fra Google: ' + JSON.stringify(tok.error ?? tok));
const auth = { authorization: `Bearer ${tok.access_token}` };

const accounts = await fetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts', { headers: auth }).then((r) => r.json());
if (!accounts.accounts) throw new Error('Kunne ikke lese kontoene. Er API-tilgangen godkjent? ' + JSON.stringify(accounts.error ?? accounts));
let location = null;
for (const a of accounts.accounts) {
  const l = await fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title&pageSize=100`, { headers: auth }).then((r) => r.json());
  const hit = (l.locations ?? []).find((x) => /kira/i.test(x.title ?? ''));
  if (hit) { location = `${a.name}/${hit.name}`; console.log(`Fant ${hit.title}: ${location}`); break; }
}
if (!location) throw new Error('Fant ikke Kira blant profilene denne kontoen administrerer.');

const secrets = { GBP_CLIENT_ID: clientId, GBP_CLIENT_SECRET: clientSecret, GBP_REFRESH_TOKEN: tok.refresh_token, GBP_LOCATION: location };
const hasGh = spawnSync('gh', ['--version']).status === 0;
if (hasGh) {
  for (const [name, value] of Object.entries(secrets)) execFileSync('gh', ['secret', 'set', name, '--env', 'google-post', '--repo', REPO], { input: value, stdio: ['pipe', 'inherit', 'inherit'] });
  console.log('\nFerdig: nøklene ligger i GitHub-miljøet google-post. Neste storkamp kommer som forespørsel til godkjenning.');
} else {
  // Uten GitHub CLI: Fredrik limer inn de fire verdiene selv. De vises bare her i hans eget vindu.
  console.log(`\nLegg inn disse fire i GitHub: ${'https://github.com/' + REPO}/settings/environments → google-post → Add environment secret.\n`);
  for (const [name, value] of Object.entries(secrets)) console.log(`${name}\n${value}\n`);
}
