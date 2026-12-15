import { renderPlain } from './plain';
import { refreshInstall } from './install';
import { websiteFirst } from './entrance';

// ?debug skriver feil rett på skjermen, så et skjermbilde fra telefonen viser hva som gikk galt. Ingenting sendes noe sted.
if (new URLSearchParams(location.search).has('debug')) {
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;margin:0;padding:8px;max-height:45%;overflow:auto;background:rgba(0,0,0,.85);color:#fff;font:12px/1.35 monospace;white-space:pre-wrap;pointer-events:none';
  const put = (m: unknown) => { if (!box.isConnected) document.body.append(box); box.textContent += String((m as Error)?.stack || (m as Error)?.message || m) + '\n'; };
  (window as any).__kiraFeil = put;
  addEventListener('error', e => put(e.error || e.message));
  addEventListener('unhandledrejection', e => put(e.reason));
  put(navigator.userAgent);
}

const wantsPlain = new URLSearchParams(location.search).has('plain') || location.pathname.startsWith('/all')
  || (websiteFirst && !location.pathname.startsWith('/experience'));

/** Den vanlige siden. Kommer ikke innholdet fram (dårlig nett), sendes besøket til /all/, som har alt ferdig i HTML-en. */
const plain = (can3D: boolean) => renderPlain(can3D).then(refreshInstall).catch(err => {
  console.error(err);
  if (!location.pathname.startsWith('/all')) location.replace('/all/');
});

// Vent med å starte GPU-en til gjesten har valgt 3D.
if (wantsPlain) plain('WebGL2RenderingContext' in window);
else {
  let webgl = false;
  try { webgl = !!document.createElement('canvas').getContext('webgl2'); } catch { /* ingen WebGL */ }
  if (!webgl) plain(false);
  else import('./main').then(refreshInstall, err => { console.error(err); plain(false); });
}

// Lagrer siden på telefonen (public/sw.js), så den åpner også når nettet er tregt eller borte. Ingenting sendes noe sted.
// På egen maskin bare med ?sw, så andre prosjekter på samme port ikke får et gammelt lager i veien.
const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' ? !local : local && new URLSearchParams(location.search).has('sw'))) {
  // Første besøk: siden er allerede hentet når lageret starter, så den ber lageret ta vare på det som nettopp ble lastet.
  const first = !navigator.serviceWorker.controller;
  addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
      if (first) reg.active?.postMessage({ keep: [location.pathname, ...performance.getEntriesByType('resource').map(e => e.name)] });
    }).catch(() => { /* uten lager virker siden som før */ });
  });
}
