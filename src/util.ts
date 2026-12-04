import * as THREE from 'three';

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

export function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutBack = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

export const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });

/** Klokka på Koh Samui som desimaltall (15.5 = 15:30). ?time=23 overstyrer, for testing. */
export function samuiHour(): number {
  const o = new URLSearchParams(location.search).get('time');
  if (o !== null && o !== '' && !isNaN(+o)) return +o;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const h = +parts.find(p => p.type === 'hour')!.value % 24;
  const m = +parts.find(p => p.type === 'minute')!.value;
  return h + m / 60;
}

/** Åpent 14:00–02:00 hver dag (går over midnatt). */
export const isOpen = (h: number) => h >= 14 || h < 2;
