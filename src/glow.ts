import * as THREE from 'three';

/** Alt som lyser av seg selv (neon, lyspærer, lyslister) ligger også i dette laget, og får glød rundt seg. */
export const GLOW_LAYER = 1;
export const glows = <T extends THREE.Object3D>(o: T) => { o.layers.enable(GLOW_LAYER); return o; };

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const BLUR = `
uniform sampler2D tMap; uniform vec2 uStep; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.227;
  c += (texture2D(tMap, vUv + uStep * 1.385).rgb + texture2D(tMap, vUv - uStep * 1.385).rgb) * 0.316;
  c += (texture2D(tMap, vUv + uStep * 3.231).rgb + texture2D(tMap, vUv - uStep * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;
const MIX = `
uniform sampler2D tNear; uniform sampler2D tFar; uniform float uNear; uniform float uFar; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tNear, vUv).rgb * uNear + texture2D(tFar, vUv).rgb * uFar;
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
}`;

/**
 * Glød som et eget lag oppå det ferdige bildet. Selve bildet tegnes som før, så sida ser lik ut med og uten.
 * Det som lyser tegnes en gang til i lav oppløsning (resten svart, så ting foran skygger for lyset),
 * gjøres uskarpt i to trinn og legges oppå.
 */
export function buildGlow(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const type = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rt = (depth: boolean) => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: depth, type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const src = rt(true), a1 = rt(false), b1 = rt(false), a2 = rt(false), b2 = rt(false);
  const black = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blur = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
  const mixM = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: MIX, uniforms: { tNear: { value: b1.texture }, tFar: { value: b2.texture }, uNear: { value: 0 }, uFar: { value: 0 } },
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const size = new THREE.Vector2(), old = new THREE.Color();
  let w = 0, h = 0, tick = 0;
  /** Gjennomsiktige ting (glass, lysflekker, damp) og streker skal ikke skygge for lyset. */
  let skip: THREE.Object3D[] = [];
  const collect = () => {
    skip = [];
    scene.traverse(o => {
      if ((o as THREE.Light).isLight) { o.layers.enable(GLOW_LAYER); return; } // samme lys i begge runder, ellers må alle materialer settes opp på nytt
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m)) return;
      if (m.transparent || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) skip.push(o);
    });
  };
  const pass = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, dx: number, dy: number) => {
    blur.uniforms.tMap.value = from.texture;
    blur.uniforms.uStep.value.set(dx / to.width, dy / to.height);
    renderer.setRenderTarget(to);
    renderer.render(quad, quadCam);
  };

  return {
    /** Tegner gløden oppå bildet som nettopp er tegnet. k = styrke (0–1). */
    render(k: number) {
      if (k <= 0.01) return;
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) {
        w = size.x; h = size.y;
        src.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        for (const t of [a1, b1]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
        for (const t of [a2, b2]) t.setSize(Math.ceil(w / 8), Math.ceil(h / 8));
      }
      if (tick++ % 90 === 0) collect();
      const bg = scene.background, fog = scene.fog as THREE.Fog | null, near = fog?.near ?? 0, far = fog?.far ?? 0;
      const auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, mask = camera.layers.mask, alpha = renderer.getClearAlpha();
      renderer.getClearColor(old);
      scene.background = null;
      if (fog) { fog.near = 1e5; fog.far = 2e5; }
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 1);
      // 1) alt i svart, så dybden er på plass
      const shown = skip.filter(o => o.visible);
      shown.forEach(o => (o.visible = false));
      scene.overrideMaterial = black;
      renderer.setRenderTarget(src);
      renderer.autoClear = true;
      renderer.render(scene, camera);
      shown.forEach(o => (o.visible = true));
      // 2) bare det som lyser, i ekte farger
      scene.overrideMaterial = null;
      camera.layers.set(GLOW_LAYER);
      renderer.autoClear = false;
      renderer.render(scene, camera);
      camera.layers.mask = mask;
      renderer.autoClear = true;
      // 3) uskarpt i to trinn
      quad.material = blur;
      pass(src, a1, 1, 0); pass(a1, b1, 0, 1);
      pass(b1, a2, 1, 0); pass(a2, b2, 0, 1);
      // 4) oppå bildet
      scene.background = bg;
      if (fog) { fog.near = near; fog.far = far; }
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setClearColor(old, alpha);
      renderer.setRenderTarget(null);
      mixM.uniforms.uNear.value = 0.5 * k; mixM.uniforms.uFar.value = 0.62 * k;
      quad.material = mixM;
      renderer.autoClear = false;
      renderer.render(quad, quadCam);
      renderer.autoClear = auto;
    },
  };
}
