// Engangsoppsett av Firebase-prosjektet kira-pool-samui (slår på API-er og innlogging).
// Bruker innloggingen fra «firebase login» via firebase-tools; ingen nøkler eller passord her.
// Kjøres fra en mappe der firebase-tools er installert: node scripts/firebase-oppsett.cjs <steg>
const path = require('path');
const ft = path.join(process.env.FIREBASE_TOOLS_DIR || process.cwd(), 'node_modules/firebase-tools/lib/');
const { Client } = require(ft + 'apiv2');
const { requireAuth } = require(ft + 'requireAuth');
const { getGlobalDefaultAccount, setActiveAccount } = require(ft + 'auth');
const P = 'kira-pool-samui';
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const opts = { project: P }; setActiveAccount(opts, getGlobalDefaultAccount()); await requireAuth(opts);
  const step = process.argv[2];
  if (step === 'apis') {
    const su = new Client({ urlPrefix: 'https://serviceusage.googleapis.com', apiVersion: 'v1' });
    for (const s of ['firestore.googleapis.com', 'identitytoolkit.googleapis.com']) {
      const r = await su.post(`projects/${P}/services/${s}:enable`, {});
      console.log(s, r.body.done ? 'på' : 'starter');
    }
    await wait(20000);
  }
  if (step === 'auth') {
    const it = new Client({ urlPrefix: 'https://identitytoolkit.googleapis.com', apiVersion: 'admin/v2' });
    try { await new Client({ urlPrefix: 'https://identitytoolkit.googleapis.com', apiVersion: 'v2' }).post(`projects/${P}/identityPlatform:initializeAuth`, {}); console.log('auth startet'); } catch (e) { console.log('initializeAuth:', e.message.slice(0, 400)); }
    const cfg = await it.get(`projects/${P}/config`);
    const domains = new Set([...(cfg.body.authorizedDomains || []), 'kirabarrestaurant.com', 'localhost']);
    const r = await it.patch(`projects/${P}/config`, {
      signIn: { anonymous: { enabled: true }, email: { enabled: true, passwordRequired: false } },
      authorizedDomains: [...domains],
    }, { queryParams: { updateMask: 'signIn.anonymous.enabled,signIn.email.enabled,signIn.email.passwordRequired,authorizedDomains' } });
    console.log('anonym:', r.body.signIn.anonymous.enabled, 'e-postlenke:', r.body.signIn.email.enabled, 'domener:', r.body.authorizedDomains.join(', '));
  }
  const it1 = new Client({ urlPrefix: 'https://identitytoolkit.googleapis.com', apiVersion: 'v1' });
  const fs = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1' });
  const DOCS = `projects/${P}/databases/(default)/documents`;
  // vert <e-post>: gjør en konto som har logget inn med lenke til vert (admins/{uid}). E-posten lagres ikke i databasen.
  if (step === 'vert') {
    const r = await it1.post(`projects/${P}/accounts:lookup`, { email: [process.argv[3]] });
    const u = (r.body.users || [])[0];
    if (!u) throw new Error('Fant ingen konto med den e-posten. Logg inn med lenken på /pool/#/host først.');
    await fs.patch(`${DOCS}/admins/${u.localId}`, { fields: { since: { integerValue: String(Date.now()) } } });
    console.log('vert:', u.localId);
  }
  // verter <e-post> [e-post ...]: hvem som kan bli vert ved å logge inn med lenke. Lagres i /private/hosts, som appen ikke kan lese.
  if (step === 'verter') {
    const emails = process.argv.slice(3).map(e => e.trim().toLowerCase()).filter(Boolean);
    await fs.patch(`${DOCS}/private/hosts`, { fields: { emails: { arrayValue: { values: emails.map(e => ({ stringValue: e })) } } } });
    console.log('verter satt:', emails.length);
  }
  // fjern-vert <uid>
  if (step === 'fjern-vert') { await fs.delete(`${DOCS}/admins/${process.argv[3]}`); console.log('fjernet', process.argv[3]); }
  // testlenke <e-post> <adresse>: lager en innloggingslenke uten å sende e-post (bare til testing).
  if (step === 'testlenke') {
    const r = await it1.post(`projects/${P}/accounts:sendOobCode`, { requestType: 'EMAIL_SIGNIN', email: process.argv[3], continueUrl: process.argv[4], returnOobLink: true });
    console.log(r.body.oobLink);
  }
  // slett-bruker <uid>
  if (step === 'slett-bruker') { await it1.post(`projects/${P}/accounts:delete`, { localId: process.argv[3] }); console.log('slettet bruker', process.argv[3]); }
  // tom-data: sletter alle turneringer, spillere og månedstabeller (bare før lansering, etter testing).
  if (step === 'tom-data') {
    const list = async p => ((await fs.get(`${DOCS}/${p}`, { queryParams: { pageSize: 300 } })).body.documents || []).map(d => d.name.split('/documents/')[1]);
    const del = async p => fs.delete(`${DOCS}/${p}`);
    let n = 0;
    for (const t of await list('tournaments')) {
      for (const sub of ['entries', 'reports', 'secret', 'checkins']) for (const d of await list(`${t}/${sub}`)) { await del(d); n++; }
      await del(t); n++;
    }
    for (const p of await list('players')) { await del(p); n++; }
    for (const d of await list(`months/${new Date().toISOString().slice(0, 7)}/players`)) { await del(d); n++; }
    console.log('slettet', n, 'dokumenter');
  }
})().catch(e => { console.error('FEIL', e.message.slice(0, 300)); process.exit(1); });
