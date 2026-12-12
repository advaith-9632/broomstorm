// Pitch, hoops, stands, house towers, banners, crowd.
import { THREE, U, patch, tex, Builder, rng, lerp, sstep, clamp, CLOTH_LIGHT, fbm, mergeGeometries } from './core.js';
import { PITCH, HOOPS, HOOP_X, HOOP_R, SCORING_AREA_R, TEAMS } from '../config.js';
import { HOUSES, clothAtlas } from './heraldry.js';
import { height } from './terrain.js';

// arc-length table round the pitch edge; ringAt(t, o) = point o metres outside it
const N = 1440, tab = []; { let L = 0, px, pz; for (let i = 0; i <= N; i++) { const a = i / N * 6.2831853, x = PITCH.halfLength * Math.cos(a), z = PITCH.halfWidth * Math.sin(a); if (i) L += Math.hypot(x - px, z - pz); tab.push([L, a]); px = x; pz = z; } }
export const RING_LEN = tab[N][0];
export function ringAt(t, o) { t -= Math.floor(t); const s = t * RING_LEN; let a = 0, b = N; while (b - a > 1) { const m = a + b >> 1; tab[m][0] <= s ? a = m : b = m; } const k = (s - tab[a][0]) / (tab[b][0] - tab[a][0] || 1), an = lerp(tab[a][1], tab[b][1], k); let nx = Math.cos(an) / PITCH.halfLength, nz = Math.sin(an) / PITCH.halfWidth; const l = Math.hypot(nx, nz); nx /= l; nz /= l; return { x: PITCH.halfLength * Math.cos(an) + nx * o, z: PITCH.halfWidth * Math.sin(an) + nz * o, nx, nz }; }
export const houseAt = t => Math.floor(((t + .125) % 1) * 4);
const TOWERS = 22;

export function buildStadium(scene) {
  const g = new THREE.Group(); scene.add(g); const statics = []; const add = (m, cast = true) => { m.receiveShadow = true; if (cast) statics.push(m); g.add(m); return m; };
  buildPitch(add); const tuft = buildGrass(g); buildHoops(add);
  const planks = { map: tex('dark_wooden_planks_diffuse'), normalMap: tex('dark_wooden_planks_nor_gl'), roughness: .82, vertexColors: true };
  const wood = new THREE.MeshStandardMaterial({ ...planks }); wood.color.setRGB(3.6, 3.3, 3.0);
  const atlas = clothAtlas();
  const clothMat = (flag = 1) => patch(new THREE.MeshStandardMaterial({ map: atlas, side: THREE.DoubleSide, roughness: .86 }), {
    vPars: 'attribute float aHouse; attribute float aWave;',
    vBegin: `vMapUv=vec2((uv.x*.97+.015+aHouse)*.25,uv.y); { vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
      #ifdef USE_INSTANCING
      wp=(instanceMatrix*vec4(transformed,1.)).xyz;
      #endif
      float ph=dot(wp,vec3(.55,.25,.48)); float gust=.65+.35*sin(uTime*.5+wp.x*.02);
      transformed+=objectNormal*aWave*gust*(sin(uTime*2.1-ph*1.1)*.16+sin(uTime*3.7-ph*2.3)*.06); }`,
    vNormal: `objectNormal=normalize(objectNormal+vec3(0.,1.,0.)*0.0);`,
    fLight: CLOTH_LIGHT });
  const cloth = clothMat();

  // ---- lower stands: a swept timber profile
  { const prof = [[7, -.6, 0], [7, 3.3, 0], [8.2, 3.3, 1]]; let o = 8.2, y = 3.3; for (let r = 0; r < 6; r++) { prof.push([o, y += .72, 2], [o += 1.15, y, 1]); } prof.push([o, 9.4, 3], [o + .35, 9.4, 1], [o + .35, 5.4, 3], [o + 1.1, -2, 4]);
    const SEG = 300, tone = ['#b59a7a', '#c4a987', '#8f7a61', '#a98f70', '#8a755c'], pos = [], uv = [], col = [], idx = []; const c = new THREE.Color();
    for (let k = 0; k < prof.length - 1; k++) { const [o1, y1] = prof[k], [o2, y2, f] = prof[k + 1]; const L = Math.hypot(o2 - o1, y2 - y1), b = pos.length / 3;
      for (let i = 0; i <= SEG; i++) { const t = i / SEG, s = t * RING_LEN / 3.2; c.set(tone[f]).multiplyScalar(.88 + .24 * ((i * 7919) % 13) / 13); for (const [oo, yy, v] of [[o1, y1, 0], [o2, y2, L / 3.2]]) { const p = ringAt(t, oo); pos.push(p.x, yy, p.z); uv.push(s, v); col.push(c.r, c.g, c.b); } if (i < SEG) { const q = b + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ ...planks, side: THREE.DoubleSide }); m.color.setRGB(3.6, 3.3, 3.0); add(new THREE.Mesh(geo, m)); }
  { const b = new Builder(2.4), W = '#9c8465'; const n = 132; for (let i = 0; i < n; i++) { const t = i / n, t2 = (i + 1) / n, P = (tt, o, y) => { const p = ringAt(tt, o); return [p.x, y, p.z]; };
      b.beam(P(t, 16.6, -2), P(t, 15.6, 9.5), .34, .34, W); b.beam(P(t, 16.5, .2), P(t2, 15.8, 8.2), .2, .16, W); b.beam(P(t2, 16.5, .2), P(t, 15.8, 8.2), .2, .16, W); b.beam(P(t, 6.95, 4.45), P(t2, 6.95, 4.45), .22, .14, '#8a745a'); b.beam(P(t, 15.3, 9.5), P(t2, 15.3, 9.5), .3, .16, '#8a745a'); b.beam(P(t, 6.95, 3.2), P(t, 6.95, 4.5), .16, .16, W); }
    add(new THREE.Mesh(b.build(), wood)); }

  // ---- cloth along the front rail, pennants and bunting share one mesh
  const R = rng(5); const CB = { pos: [], uv: [], house: [], wave: [], idx: [] };
  const grid = (nu, nv, f) => { const b = CB.pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); CB.pos.push(...q.p); CB.uv.push(...q.uv); CB.house.push(q.h); CB.wave.push(q.w); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; CB.idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } };
  const PAN = 176; for (let i = 0; i < PAN; i++) { const t0 = (i + .03) / PAN, t1 = (i + .97) / PAN, h = houseAt((i + .5) / PAN), alt = i % 2; grid(5, 3, (u, v) => { const p = ringAt(lerp(t0, t1, u), 6.75 - .12 * Math.sin(u * 9.42) * v); const len = alt ? 2.5 + .9 * (1 - Math.abs(u * 2 - 1)) : 2.1; return { p: [p.x, 4.5 - v * len, p.z], uv: alt ? [.12 + u * .76, .23 - v * .16 - .02] : [.0 + u * .24 + .13 * (i % 4 > 1), .48 - v * .2], h, w: v * .9 }; }); }
  // pennants on the parapet
  const poles = new Builder(1); const FL = 66; for (let i = 0; i < FL; i++) { const t = (i + .5) / FL, p = ringAt(t, 15.3), h = houseAt(t), H = 14.2; poles.cyl(.05, .08, 5.2, 5, '#6d5a3e', { x: p.x, y: 11.8, z: p.z }); poles.raw(new THREE.SphereGeometry(.14, 6, 5), '#d8b25a', { x: p.x, y: 14.5, z: p.z }); const w = [.92, 0, .39], len = 3.4, ht = 1.5; grid(7, 2, (u, v) => ({ p: [p.x + w[0] * len * u, H - ht * (.5 + (v - .5) * (1 - u * .96)) - u * u * .5, p.z + w[2] * len * u], uv: [u * .96 + .02, .24 - v * .22], h, w: u * 2.6 })); }

  // ---- towers
  const towers = []; for (let i = 0; i < TOWERS; i++) { const t = (i + .5) / TOWERS, p = ringAt(t, 21); towers.push({ t, x: p.x, z: p.z, ry: Math.atan2(-p.nx, -p.nz), h: houseAt(t), tall: i % 2 === 0 }); }
  const HT = [20.5, 27];
  const mkTower = H => { const b = new Builder(3), w1 = '#b0977a', w2 = '#8d775c', hw = 3.7, bw = 4.6; const X = y => lerp(bw, hw, clamp(y / H)); const yb = -4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.beam([sx * X(yb), yb, sz * X(yb)], [sx * hw, H + 5.6, sz * hw], .46, .46, w1); }
    const step = H / Math.round(H / 4.6); for (let y = 0; y < H - .1; y += step) { const a = X(y), c = X(y + step); for (const s of [-1, 1]) { b.beam([-a, y, s * a], [a, y, s * a], .3, .24, w2); b.beam([s * a, y, -a], [s * a, y, a], .24, .3, w2); b.beam([-a, y, s * a], [c, y + step, s * c], .24, .18, w2); b.beam([a, y, s * a], [-c, y + step, s * c], .24, .18, w2); b.beam([s * a, y, -a], [s * c, y + step, c], .18, .24, w2); b.beam([s * a, y, a], [s * c, y + step, -c], .18, .24, w2); } }
    b.box(3.2, H + 2, 3.2, '#6b5a47', { y: H / 2 - 1 });                                  // stair core
    b.box(8.6, .5, 8.6, w1, { y: H }); b.box(8.9, .3, 8.9, w2, { y: H - .5 }); for (let i = -1; i <= 1; i += 1) for (const s of [-1, 1]) { b.beam([i * 3.2, H - 3.2, s * 3.5], [i * 3.2, H - .4, s * 4.4], .22, .22, w2); b.beam([s * 3.5, H - 3.2, i * 3.2], [s * 4.4, H - .4, i * 3.2], .22, .22, w2); }
    for (const s of [-1, 1]) { b.box(.25, 1.25, 8.6, w1, { x: s * 4.25, y: H + .85 }); b.box(8.6, 1.25, .25, w1, { z: s * 4.25, y: H + .85 }); b.box(.42, .2, 8.9, w1, { x: s * 4.25, y: H + 1.5 }); b.box(8.9, .2, .42, w1, { z: s * 4.25, y: H + 1.5 }); for (const s2 of [-1, 1]) b.box(.4, 5.4, .4, w1, { x: s * 4.1, z: s2 * 4.1, y: H + 2.9 }); b.beam([-4.1, H + 4.6, s * 4.1], [-2.6, H + 5.6, s * 4.1], .2, .2, w2); b.beam([4.1, H + 4.6, s * 4.1], [2.6, H + 5.6, s * 4.1], .2, .2, w2); }
    for (let r = 0; r < 3; r++) b.box(7.8, .4 + r * .62, 1.7, w2, { y: H + .4 + r * .31, z: 1.6 - r * 1.9 });
    b.box(9, .3, 9, w2, { y: H + 5.6 }); b.cyl(.09, .14, 5.5, 6, '#8a745a', { y: H + 14.6 }); b.raw(new THREE.SphereGeometry(.34, 8, 6), '#e0b65a', { y: H + 17.4 });
    return b.build(); };
  const clothGeo = fn => { const keep = { ...CB }; for (const k in CB) CB[k] = []; fn(); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(CB.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(CB.uv, 2)); geo.setAttribute('aWave', new THREE.Float32BufferAttribute(CB.wave, 1)); geo.setIndex(CB.idx); geo.computeVertexNormals(); const house = CB.house; Object.assign(CB, keep); return { geo, house }; };
  const mkTowerCloth = H => clothGeo(() => {
    // drapes on the pitch side and both flanks
    const drape = (ang, w, len, zf) => { const ca = Math.cos(ang), sa = Math.sin(ang); grid(14, 10, (u, v) => { const x = (u - .5) * w, tail = len * (1 - .16 * (1 - Math.abs(u * 2 - 1))), y = H + 1.3 - v * tail, z = zf + .1 + .17 * Math.sin(u * 26) * (.25 + v * .75) - .5 * v * Math.sin(v * 2); return { p: [x * ca + z * sa, y, -x * sa + z * ca], uv: [u, 1 - v * .5 * (tail / len) * .995], h: 0, w: .12 + v * 1.0 }; }); };
    drape(0, 7.6, 15.5, 4.45); drape(Math.PI / 2, 7.4, 11.5, 4.45); drape(-Math.PI / 2, 7.4, 11.5, 4.45);
    // tented roof, bell-cast, with a scalloped valance
    const prof = [[5.3, 5.5], [4.2, 6.6], [2.7, 8.6], [1.35, 10.8], [.12, 13.4]]; const sq = a => { const c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(s)); const m = lerp(k, 1, .25); return [c * m, s * m]; };
    for (let k = 0; k < prof.length - 1; k++) grid(32, 1, (u, v) => { const [x, z] = sq(u * 6.28318 + .785), r = lerp(prof[k][0], prof[k + 1][0], v), y = lerp(prof[k][1], prof[k + 1][1], v) ; const uu = (u * 4) % 1.0001; return { p: [x * r, H + y, -z * r], uv: [u > .999 ? 1 : (u * 1.0), .48 - .2 * (k + v) / 4], h: 0, w: .06 }; });
    grid(64, 1, (u, v) => { const [x, z] = sq(u * 6.28318 + .785); return { p: [x * 5.32, H + 5.55 - v * (.75 + .45 * Math.abs(Math.sin(u * 64 * Math.PI / 4))), -z * 5.32], uv: [u, .262 + (1 - v) * .03], h: 0, w: v * .4 }; });
    // pennant
    grid(8, 2, (u, v) => ({ p: [.12 + u * 5.4, H + 17 - 2.3 * (.5 + (v - .5) * (1 - u * .95)) - u * u * .7, u * 1.4], uv: [.02 + u * .96, .24 - v * .22], h: 0, w: u * 3 }));
  });
  for (const tall of [0, 1]) { const H = HT[tall], L = towers.filter(t => +t.tall === tall); const wg = mkTower(H), cg = mkTowerCloth(H).geo; const im = new THREE.InstancedMesh(wg, wood, L.length), ic = new THREE.InstancedMesh(cg, cloth, L.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const ha = new Float32Array(L.length); L.forEach((t, i) => { m.compose(new THREE.Vector3(t.x, 0, t.z), q.setFromAxisAngle(up, t.ry), one); im.setMatrixAt(i, m); ic.setMatrixAt(i, m); ha[i] = t.h; }); cg.setAttribute('aHouse', new THREE.InstancedBufferAttribute(ha, 1)); im.frustumCulled = ic.frustumCulled = false; add(im); add(ic); }
  // bunting swagged between towers
  for (let i = 0; i < TOWERS; i++) { const a = towers[i], b = towers[(i + 1) % TOWERS]; const ya = HT[+a.tall] + 5.2, yb = HT[+b.tall] + 5.2, L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(L / 1.5); const P = k => [lerp(a.x, b.x, k), lerp(ya, yb, k) - 5.2 * 4 * k * (1 - k), lerp(a.z, b.z, k)];
    const pa = P(.13), M = 10; for (let s = 0; s < M; s++) poles.beam(P(.12 + .76 * s / M), P(.12 + .76 * (s + 1) / M), .05, .05, '#3c3226');
    for (let s = 1; s < n - 1; s++) { const k = s / n; if (k < .13 || k > .87) continue; const p = P(k), q2 = P(k + .62 / L), h = s % 2 ? a.h : b.h, base = CB.pos.length / 3; const yo = [p[0] + (q2[0] - p[0]) * .5, p[1] - 1.05, p[2] + (q2[2] - p[2]) * .5]; CB.pos.push(...p, ...q2, ...yo); const vv = s % 4 < 2 ? .13 : .2; CB.uv.push(.6, vv, .8, vv, .7, vv - .04); CB.house.push(h, h, h); CB.wave.push(.0, .0, 1.4); CB.idx.push(base, base + 1, base + 2); } }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(CB.pos, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(CB.uv, 2)); cg.setAttribute('aHouse', new THREE.Float32BufferAttribute(CB.house, 1)); cg.setAttribute('aWave', new THREE.Float32BufferAttribute(CB.wave, 1)); cg.setIndex(CB.idx); cg.computeVertexNormals(); add(new THREE.Mesh(cg, cloth));
  add(new THREE.Mesh(poles.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 })));

  const crowd = buildCrowd(g, towers, HT);
  return { statics, crowd, towers, setQuality(q) { crowd.count = Math.min(q.crowd, crowd.userData.full); tuft.count = q.grass; tuft.userData.on = q.grass > 0; },
    update(cam) { tuft.visible = tuft.userData.on && cam.position.y < 20; if (tuft.visible) tuft.material.userData.cam.value.copy(cam.position); },
    castStatic(on) { statics.forEach(m => m.castShadow = on); } };
}

function buildPitch(add) {
  const geo = new THREE.RingGeometry(0, 1, 160, 24); geo.rotateX(-Math.PI / 2); const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x); P.setXYZ(i, Math.cos(a) * r * (PITCH.halfLength + 17), 0, Math.sin(a) * r * (PITCH.halfWidth + 17)); }
  geo.computeVertexNormals();
  const mat = patch(new THREE.MeshStandardMaterial({ normalMap: tex('leafy_grass_nor_gl'), normalScale: new THREE.Vector2(.9, .9), roughness: .88 }), {
    uniforms: { tGrass: { value: tex('leafy_grass_diffuse') }, tSand: { value: tex('park_sand_diffuse') } },
    vPars: 'varying vec3 vWp;', vBegin: 'vWp=(modelMatrix*vec4(transformed,1.)).xyz; vNormalMapUv=vWp.xz*vec2(.28,-.28);',
    fPars: `varying vec3 vWp; uniform sampler2D tSand,tGrass; float qL(vec3 c){return dot(c,vec3(.3,.55,.15));} float gSand=0.;
      float nz(vec2 p){ return qL(texture2D(tGrass,p).rgb)/.24; }`,
    fColor: `vec2 p=vWp.xz; float d0=length(vFogW);
      float a=nz(p*.23), b=nz(mat2(.8,.6,-.6,.8)*p*.071), c0=nz(mat2(.6,-.8,.8,.6)*p*.0125), c1=nz(p.yx*.0047+.37);
      float L=mix(1.,a,.75)*mix(1.,b,.55);
      vec2 e=p/vec2(${PITCH.halfLength}.,${PITCH.halfWidth}.); float k=length(e); float ed=(k-1.)*k/max(length(e/vec2(${PITCH.halfLength}.,${PITCH.halfWidth}.)),1e-5);
      float sx=sin(p.x*3.14159265/8.); float st=smoothstep(-.10,.10,sx);
      vec3 lush=vec3(.060,.152,.026), pale=vec3(.118,.232,.046), dry=vec3(.225,.205,.075);
      vec3 col=mix(lush,pale,st*.85+.1*(c0-1.)); col=mix(col,dry,clamp((c1-.86)*1.1+(c0-.95)*.55,0.,.5)); col*=L*vec3(1.10,.95,1.0);
      float wear=exp(-dot(p,p)/170.)*.55; col=mix(col,vec3(.20,.16,.085)*L,wear*smoothstep(.7,1.3,b*c0));
      vec2 s=vec2(abs(p.x)-129.,p.y); float ds=length(s/vec2(19.,20.))+(b-1.)*.05+(a-1.)*.03; float sand=1.-smoothstep(.97,1.03,ds); gSand=sand;
      vec3 sd=mix(texture2D(tSand,p*.16).rgb,texture2D(tSand,p.yx*.043).rgb,.45)*vec3(1.45,1.30,1.08); col=mix(col,sd,sand); col*=mix(1.,.72,smoothstep(.06,.0,abs(ds-1.04))*.8);
      float w=.16+d0*.0006; float ln=0.; ln=max(ln,1.-smoothstep(w,w*1.7,abs(ed+2.2))); ln=max(ln,1.-smoothstep(w,w*1.7,abs(length(p)-13.))); ln=max(ln,(1.-smoothstep(w,w*1.7,abs(p.x)))*step(ed,-2.2)); ln=max(ln,1.-smoothstep(.7,.8,length(p)));
      float hd=length(vec2(abs(p.x)-${HOOP_X}.,p.y)); ln=max(ln,(1.-smoothstep(w,w*1.7,abs(hd-${SCORING_AREA_R}.)))*step(ed,-2.2)*step(sand,.5));
      col=mix(col,vec3(.72,.70,.62)*mix(.75,1.,a),ln*.72);
      float tr=smoothstep(1.2,2.6,ed+(b-1.)*1.2); vec3 dirt=texture2D(tSand,p*.11).rgb*vec3(.78,.62,.44); col=mix(col,dirt*mix(.8,1.1,a),tr);
      diffuseColor.rgb*=col;`,
    fRough: 'roughnessFactor=mix(.84,.97,gSand);' });
  const m = new THREE.Mesh(geo, mat); m.position.y = .02; add(m, false);
}

function buildGrass(g) {
  const blade = []; const bi = []; for (let b = 0; b < 5; b++) { const a = b * 2.4, x = Math.cos(a) * .09 * (b % 3), z = Math.sin(a) * .1 * (b % 3), c = Math.cos(a * 1.7), s = Math.sin(a * 1.7), h = .75 + .25 * (b % 2), q = blade.length / 3; blade.push(x - c * .018, 0, z - s * .018, x + c * .018, 0, z + s * .018, x + s * .09, h, z - c * .09); bi.push(q, q + 1, q + 2); }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(blade.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(bi);
  const n = 30000, R = rng(9), off = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) off[i] = R(); geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  const cam = { value: new THREE.Vector3() }; const mat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { uniforms: { uCam: cam }, vPars: 'attribute vec3 aOff; uniform vec3 uCam; varying vec3 vG; varying float vH;',
    vBegin: `{ float S=56.; vec2 o=aOff.xy*S; vec2 w=o+floor((uCam.xz-o)/S+.5)*S; float dd=length(w-uCam.xz); vec2 e=w/vec2(${PITCH.halfLength}.,${PITCH.halfWidth}.); float ok=step(length(e),.99)*(1.-smoothstep(16.,27.,dd)); vec2 s=vec2(abs(w.x)-129.,w.y); ok*=step(1.05,length(s/vec2(19.,20.)));
      float hh=(.10+.16*aOff.z)*ok; float an=aOff.z*40.; float ca=cos(an),sa=sin(an); vec3 q=transformed; q.xz=mat2(ca,-sa,sa,ca)*q.xz; q.xz*=1.3; float sw=sin(uTime*2.2+w.x*.4+w.y*.3)*.07; transformed=vec3(w.x+(q.x+sw*q.y)*ok,q.y*hh,w.y+q.z*ok);
      float st=smoothstep(-.1,.1,sin(w.x*3.14159265/8.)); vG=mix(vec3(.07,.16,.026),vec3(.13,.25,.05),st)*(.72+.62*position.y)*(.8+.4*aOff.z); vH=position.y; }`,
    fPars: 'varying vec3 vG; varying float vH;', fColor: 'diffuseColor.rgb=vG;',
    // backlit blades glow when the camera looks toward the low sun instead of reading as dark thorns
    fLight: '{ vec3 vd=normalize(vViewPosition), sv=normalize((viewMatrix*vec4(uSun,0.0)).xyz); float bl=pow(max(-dot(sv,vd),0.0),2.0); reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunCol*(.35+bl*2.4)*(.3+.7*vH); }' });
  mat.userData.cam = cam; const im = new THREE.Mesh(geo, mat); im.frustumCulled = false; im.receiveShadow = true; g.add(im);
  Object.defineProperty(im, 'count', { set(v) { geo.instanceCount = v; } }); return im;
}

function buildHoops(add) {
  const b = new Builder(2), gold = '#c89a45', dk = '#7c5a26', st = new Builder(4);
  for (const s of [-1, 1]) for (const h of HOOPS) { const x = s * HOOP_X, r = HOOP_R + .17; b.raw(new THREE.TorusGeometry(r, .17, 12, 56), gold, { x, y: h.y, z: h.z, ry: Math.PI / 2 }); b.raw(new THREE.TorusGeometry(r + .17, .07, 8, 56), dk, { x, y: h.y, z: h.z, ry: Math.PI / 2 });
    const top = h.y - r - .2; const pts = [[.30, 0], [.30, .6], [.17, 1.2], [.15, top * .45], [.24, top * .46], [.24, top * .475], [.14, top * .485], [.12, top - 1.1], [.26, top - .75], [.30, top - .4], [.16, top]].map(p => new THREE.Vector2(...p)); b.raw(new THREE.LatheGeometry(pts, 14), gold, { x, z: h.z, shade: (X, y) => .72 + .28 * clamp(y / 6) });
    for (const q of [-1, 1]) b.raw(new THREE.TorusGeometry(.55, .06, 6, 14, 2.4), gold, { x, y: h.y - r - .62, z: h.z + q * .52, ry: Math.PI / 2, rz: 0, rx: 0 });
    st.cyl(.9, 1.15, .9, 10, '#8f8677', { x, y: .4, z: h.z }); st.cyl(.65, .9, .4, 10, '#9c9384', { x, y: 1.0, z: h.z }); }
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: .36, roughnessMap: tex('brown_leather_arm') }), { fPars: 'uniform float uFade;', // the Keeper's own posts melt away when they come between camera and pitch
    fColor: 'if(uFade>.5){ float fd=smoothstep(8.5,13.,length(vViewPosition)); if(fd<.999&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=fd) discard; }' }); mat.envMapIntensity = 1.5;
  add(new THREE.Mesh(b.build(), mat)); const sm = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex('castle_wall_slates_diffuse'), roughness: .9 }); sm.color.setScalar(1.8); add(new THREE.Mesh(st.build(), sm));
}

function buildCrowd(g, towers, HT) {
  const b = new Builder(1); const part = k => ({ extra: { aPart: () => k } });
  b.cyl(.22, .31, 1.0, 6, '#fff', { y: .5, open: true, ...part(0) }); b.raw(new THREE.IcosahedronGeometry(.15, 0), '#fff', { y: 1.14, s: [.95, 1.12, 1], ...part(1) }); b.cyl(.20, .25, .15, 6, '#fff', { y: 1.02, open: true, ...part(2) }); 
  b.cyl(.0, .24, .46, 6, '#fff', { y: 1.47, open: true, ...part(3) });
  for (const s of [-1, 1]) { b.box(.09, .5, .09, '#fff', { x: s * .25, y: 1.2, rz: -s * .25, ...part(4) });  }
  const geo = b.build(); geo.deleteAttribute('uv'); geo.deleteAttribute('color');
  const R = rng(21), L = [];
  for (let r = 0; r < 6; r++) { const n = Math.floor(RING_LEN / .84); for (let i = 0; i < n; i++) { if (R() < .06) continue; const t = (i + R() * .6) / n, p = ringAt(t, 8.2 + r * 1.15 + .62); L.push([p.x, 3.3 + .72 * (r + 1), p.z, Math.atan2(-p.nx, -p.nz), houseAt(t)]); } }
  for (const t of towers) for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const c = Math.cos(t.ry), s = Math.sin(t.ry), x = -3.3 + i * .94 + R() * .2, z = 3.1 - r * 1.75, y = HT[+t.tall] + .35 + r * .62; L.push([t.x + x * c + z * s, y, t.z - x * s + z * c, t.ry, t.h, 1]); }
  // shuffle so any count gives an even spread; the towers' people come first
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } L.sort((a, c) => (c[5] || 0) - (a[5] || 0));
  const hc = []; HOUSES.forEach(h => hc.push(new THREE.Color(TEAMS[h].primary), new THREE.Color(TEAMS[h].secondary)));
  const mat = patch(new THREE.MeshLambertMaterial(), { uniforms: { uHC: { value: hc } }, vPars: 'attribute float aPart; attribute vec4 iA; uniform vec3 uHC[8]; varying vec3 vC;',
    vBegin: `{ int hs=int(iA.x+.5); float ch=uCheer[hs]; float ph=iA.y*6.283; float on=smoothstep(iA.z*.75,iA.z*.75+.25,ch); float t=uTime*(5.+iA.y*3.)+ph;
      if(aPart>2.5&&aPart<3.5) transformed=mix(vec3(0.,1.2,0.),transformed,step(.52,iA.w));
      if(aPart>3.5){ float wv=sin(t*1.3+sign(position.x))*.18*on; float up=mix(-.95,1.,on); transformed.y=.96+(transformed.y-.96)*up; transformed.x+=wv*abs(transformed.y-.96); transformed.z+=(1.-on)*.12; }
      transformed.y+=on*abs(sin(t))*.32+sin(uTime*1.1+ph)*.012; transformed.x+=sin(uTime*.9+ph)*.03*transformed.y; transformed*=1.2;
      float rp=fract(iA.w*7.3); vec3 robe=rp<.30?vec3(.05,.047,.052):rp<.72?uHC[hs*2]*1.25:rp<.86?mix(uHC[hs*2+1],vec3(.4),.3)*.8:mix(vec3(.28,.19,.11),vec3(.20,.22,.27),fract(iA.w*31.)); vec3 sk=mix(vec3(.75,.47,.33),vec3(.20,.10,.06),pow(fract(iA.z*5.7),1.6)); float stripe=step(.5,fract(position.y*9.+position.x*3.));
      vC=aPart<.5||(aPart>3.5&&aPart<4.5)?robe:(aPart<1.5||aPart>4.5)?(position.y>1.17||position.z<-.07?mix(vec3(.03,.018,.01),vec3(.30,.17,.07),fract(iA.y*9.1)*fract(iA.y*9.1)):sk):aPart<2.5?mix(uHC[hs*2],uHC[hs*2+1],stripe):vec3(.02,.02,.024); vC*=.5+.75*smoothstep(0.,1.1,position.y); }`,
    fPars: 'varying vec3 vC;', fColor: 'diffuseColor.rgb=vC;' });
  const im = new THREE.InstancedMesh(geo, mat, L.length); const iA = new Float32Array(L.length * 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  L.forEach((p, i) => { const s = .92 + R() * .2; m.compose(new THREE.Vector3(p[0], p[1], p[2]), q.setFromAxisAngle(up, p[3] + (R() - .5) * .5), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m); const h = R() < .12 ? Math.floor(R() * 4) : p[4]; iA.set([h, R(), R(), R()], i * 4); });
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); im.frustumCulled = false; im.receiveShadow = true; im.userData.full = L.length; g.add(im); return im;
}
