import { renderPlain } from './plain';
import { refreshInstall } from './install';

// Velger utgave: 3D når nettleseren klarer det, ellers (eller med ?plain) den enkle siden.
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
