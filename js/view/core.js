// Shared view utilities: sun, uniforms, aerial perspective, textures, geometry building, noise.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, mergeGeometries };

export const SUN_AZ = -62 * Math.PI / 180, SUN_EL = 19 * Math.PI / 180;
export const sunDir = new THREE.Vector3(Math.cos(SUN_EL) * Math.cos(SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL) * Math.sin(SUN_AZ));
export const U = {                       // uniforms shared by every patched material
  uTime: { value: 0 }, uFill: { value: 0 }, uGlare: { value: 1 }, uFade: { value: 0 }, uSun: { value: sunDir }, uSunCol: { value: new THREE.Color(1, .70, .40) },
  uCheer: { value: new THREE.Vector4(.1, .1, .1, .1) }, uWind: { value: new THREE.Vector3(1, 0, .35).normalize() },
};
export const QUALITY = {
  low:    { pr: 1,    samples: 0, shadow: 1024, bake: 2048, bloom: 3, rays: false, crowd: 1700, grass: 0,     refl: 0,   trees: .35, motes: 0,   aniso: 2 },
  medium: { pr: 1.25, samples: 2, shadow: 1536, bake: 3072, bloom: 4, rays: true,  crowd: 2800, grass: 0,     refl: 0,   trees: .65, motes: 120, aniso: 4 },
  high:   { pr: 1.5,  samples: 4, shadow: 2048, bake: 4096, bloom: 5, rays: true,  crowd: 4000, grass: 14000, refl: 384, trees: 1,   motes: 260, aniso: 8 },
  // ultra: 1.85 px ratio with 2x MSAA measured 11.0 ms vs 14.2 ms for 2.0 / 4x at 2880x1800 on an M4 (fragment bound); looks the same on Retina
  ultra:  { pr: 1.85, samples: 2, shadow: 4096, bake: 8192, bloom: 5, rays: true,  crowd: 5600, grass: 26000, refl: 720, trees: 1,   motes: 420, aniso: 16 },
};

const f = n => Number(n).toFixed(4);
export const glv = v => `vec3(${f(v.x)},${f(v.y)},${f(v.z)})`;

// Aerial perspective. One formula for every material and for the sky's horizon, so they always meet.
export const HAZE_GLSL = `
vec3 hazeColor(vec3 d){
  float s=max(dot(d,${glv(sunDir)}),0.0);
  vec3 cool=vec3(0.37,0.46,0.66), warm=vec3(1.20,0.69,0.45);
  float w=0.10+0.24*pow(s,3.0)+0.54*pow(s,14.0);
  return mix(cool,warm,w)*(0.80+0.42*pow(s,8.0));
}
float hazeAmount(vec3 w,float camY){
  float d=length(w); float b=1.0/420.0; float k=w.y*b;
  float t=0.00022*d*exp(-max(camY,0.0)*b)*(abs(k)>0.0005?(1.0-exp(-k))/k:1.0);
  return 1.0-exp(-max(t-0.016,0.0));
}`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif`;
C.fog_vertex = `#ifdef USE_FOG\nvFogW = mvPosition.xyz * mat3(viewMatrix);\n#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogW;\n${HAZE_GLSL}\n#endif`;
C.fog_fragment = `#ifdef USE_FOG\n{ vec3 hd=normalize(vFogW); gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeColor(hd),hazeAmount(vFogW,cameraPosition.y)); }\n#endif`;
// Two shadow maps for one sun: light 0 carries the moving riders, light 1 the baked stadium.
C.lights_fragment_begin = C.lights_fragment_begin
  .replace('DirectionalLight directionalLight;', 'DirectionalLight directionalLight; float qShadow = 1.0;')
  .replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', 'qShadow *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]')
  .replace('vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif\n\t\tRE_Direct( directLight, geometryPosition', 'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= qShadow;\n\t\t#endif\n\t\tRE_Direct( directLight, geometryPosition');

// Compose shader patches. p = {uniforms, vPars, vBegin (after begin_vertex), vNormal, fPars, fColor (after color_fragment), fRough, fNormal, fLight (after lights_fragment_end), fEmis}
let patchId = 0;
export function patch(mat, p) {
  const id = 'q' + (patchId++);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    const V = (a, b) => { if (b) s.vertexShader = s.vertexShader.replace(`#include <${a}>`, `#include <${a}>\n${b}`); };
    const F = (a, b) => { if (b) s.fragmentShader = s.fragmentShader.replace(`#include <${a}>`, `#include <${a}>\n${b}`); };
    V('common', 'uniform float uTime; uniform vec3 uSun; uniform vec4 uCheer; uniform vec3 uWind;\n' + (p.vPars || ''));
    if (p.vNormal) V('beginnormal_vertex', p.vNormal);
    V('begin_vertex', p.vBegin); V('worldpos_vertex', p.vWorld); V('fog_vertex', p.vEnd);
    F('common', 'uniform float uTime; uniform vec3 uSun; uniform vec3 uSunCol;\n' + (p.fPars || ''));
    if (p.fMap) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', p.fMap);
    F('color_fragment', p.fColor); F('roughnessmap_fragment', p.fRough); F('normal_fragment_maps', p.fNormal);
    F('lights_fragment_end', p.fLight); F('emissivemap_fragment', p.fEmis);
  };
  mat.customProgramCacheKey = () => id;
  return mat;
}
// Light glowing through thin cloth when the sun is behind it.
export const CLOTH_LIGHT = `{ vec3 sv=normalize((viewMatrix*vec4(uSun,0.0)).xyz); float bl=max(dot(-normal,sv),0.0);
 reflectedLight.directDiffuse += diffuseColor.rgb*uSunCol*(0.95*bl);
 float rim=pow(1.0-abs(dot(normal,normalize(vViewPosition))),3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb*rim*0.30; }`;

const loader = new THREE.TextureLoader(); const cache = {}; const pending = [];
const base = new URL('../../assets/', import.meta.url).href;
export const assetURL = p => base + p;
export function tex(name, rep = 1, srgb = name.endsWith('diffuse')) {
  const k = name + rep; if (cache[k]) return cache[k];
  let t; pending.push(new Promise(r => { t = loader.load(base + 'tex/' + name + '.jpg', r, undefined, r); }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return cache[k] = t;
}
export const texturesReady = cb => { let n = 0; pending.forEach(p => p.then(() => cb?.(++n / pending.length))); return Promise.all(pending); };
export const setAniso = n => Object.values(cache).forEach(t => { if (t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } });

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash2 = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y); let a = x - xi, b = y - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const p = hash2(xi, yi), q = hash2(xi + 1, yi), r = hash2(xi, yi + 1), s = hash2(xi + 1, yi + 1); return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b; }
export function fbm(x, y, o = 5) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 17.3; y += 5.1; a *= .5; } return s / n; }
export function ridged(x, y, o = 5) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { const v = 1 - Math.abs(vnoise(x, y) * 2 - 1); s += a * v * v; n += a; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t + 31.7; y += 9.2; a *= .5; } return s / n; }
export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// Collects primitives into one merged geometry with vertex colours and metre-scaled UVs.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
export class Builder {
  constructor(tile = 1) { this.parts = []; this.tile = tile; this.base = new THREE.Matrix4(); }
  raw(g, color = '#ffffff', { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, m = null, shade = null, boxuv = false, extra = null } = {}) {
    if (boxuv) { const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv; for (let i = 0; i < P.count; i++) { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); const a = nx > .7 ? P.getZ(i) : P.getX(i), b = ny > .7 ? P.getZ(i) : P.getY(i); T.setXY(i, a / this.tile + x * .13, b / this.tile + z * .17); } }
    if (m) g.applyMatrix4(m); else { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)); g.applyMatrix4(_m); }
    g.applyMatrix4(this.base);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color);
    for (let i = 0; i < n; i++) { const k = shade ? shade(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)) : 1; col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (extra) for (const [k, fn] of Object.entries(extra)) { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i, g); g.setAttribute(k, new THREE.BufferAttribute(a, 1)); }
    this.parts.push(g); return g;
  }
  box(w, h, d, color, o = {}) { return this.raw(new THREE.BoxGeometry(w, h, d), color, { boxuv: true, ...o }); }
  cyl(rt, rb, h, seg, color, o = {}) { const g = new THREE.CylinderGeometry(rt, rb, h, seg, o.hs || 1, o.open ?? false); const T = g.attributes.uv; const c = Math.PI * 2 * Math.max(rt, rb) / this.tile; const cc = Math.max(1, Math.round(c)); for (let i = 0; i < T.count; i++) T.setXY(i, T.getX(i) * cc, T.getY(i) * h / this.tile); return this.raw(g, color, o); }
  // a beam between two points
  beam(a, b, w, d, color, o = {}) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); const y = B.clone().sub(A).normalize(); let z = Math.abs(y.y) > .99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); const x = y.clone().cross(z).normalize(); z = x.clone().cross(y); const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(.5)); return this.raw(new THREE.BoxGeometry(w, L, d), color, { boxuv: true, m, ...o }); }
  build() { const g = mergeGeometries(this.parts.map(p => p.index ? p : indexed(p))); this.parts = []; return g; }
}
export function indexed(g) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); return g; }

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
