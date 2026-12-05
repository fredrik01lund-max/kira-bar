import { renderPlain } from './plain';

// Velger utgave: 3D når nettleseren klarer det, ellers (eller med ?plain) den enkle siden.
const wantsPlain = new URLSearchParams(location.search).has('plain') || location.pathname.startsWith('/all');
let webgl = false;
try { webgl = !!document.createElement('canvas').getContext('webgl2'); } catch { /* ingen WebGL */ }

if (wantsPlain || !webgl) {
  renderPlain(webgl);
} else {
  import('./main').catch(err => {
    console.error(err);
    renderPlain(false);
  });
}
