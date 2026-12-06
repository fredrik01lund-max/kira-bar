import { renderPlain } from './plain';
import { refreshInstall } from './install';

// Velger utgave: 3D når nettleseren klarer det, ellers (eller med ?plain) den enkle siden.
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

const wantsPlain = new URLSearchParams(location.search).has('plain') || location.pathname.startsWith('/all');
let webgl = false;
try { webgl = !!document.createElement('canvas').getContext('webgl2'); } catch { /* ingen WebGL */ }

if (wantsPlain || !webgl) {
  renderPlain(webgl);
  refreshInstall();
} else {
  import('./main').then(refreshInstall, err => {
    console.error(err);
    renderPlain(false);
  });
}
