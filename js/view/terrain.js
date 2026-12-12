// Highland surroundings: hills, mountains, the loch, the conifer forest.
import { THREE, U, patch, tex, fbm, ridged, vnoise, sstep, lerp, clamp, rng, Builder, HAZE_GLSL, glv, sunDir, canvasTex } from './core.js';

export const CASTLE = { x: 520, y: 56, z: -340, ry: -0.992, s: 1.22 };
export const LOCH = -15;
const loch = (x, z) => { const dx = x - 300, dz = z + 560, c = .93, s = .37; const a = (dx * c - dz * s) / 540, b = (dx * s + dz * c) / 330; return Math.hypot(a, b) + (fbm(x / 130, z / 130, 3) - .5) * .28; };
export function height(x, z) {
  const r = Math.hypot(x, z), e = Math.hypot(x / 205, z / 122), az = Math.atan2(z, x);
  let h = (fbm(x / 210 + 7, z / 210, 4) - .5) * 34 + 2 + sstep(260, 900, r) * (fbm(x / 620 + 3, z / 620 + 9, 4) - .35) * 130;
  const open = sstep(.9, .25, Math.abs(Math.atan2(Math.sin(az + .95), Math.cos(az + .95))));   // the glen opens along the loch towards the sun
  h += ridged(x / 1500 + 2.2, z / 1500 + 5, 6) * lerp(760, 470, open) * sstep(lerp(900, 1500, open), 3300, r);
  h += ridged(x / 520 + 8, z / 520, 5) * 90 * sstep(700, 1700, r);
  const m = 1 - sstep(.82, 1.12, loch(x, z)); h = lerp(h, LOCH - 14, m);
  const dc = Math.hypot(x - CASTLE.x, z - CASTLE.z); h = lerp(h, -2 + fbm(x / 40, z / 40, 3) * 14, sstep(200, 120, dc + (fbm(x / 50, z / 50, 3) - .5) * 60));
  const dv = Math.hypot(x - 690, z + 190); h = lerp(h, 40, sstep(190, 80, dv));                 // far end of the viaduct
  return lerp(-.35, h, sstep(1, 1.5, e));
}
const forest = (x, z, h, slope) => {
  const e = Math.hypot(x / 235, z / 150); if (e < 1.02 || h < LOCH + 2.5 || slope > .62 || h > 420) return 0;
  return sstep(.44, .56, fbm(x / 170 + 40, z / 170 + 11, 4) + sstep(300, 900, Math.hypot(x, z)) * .05) * sstep(400, 300, h);
};

export function buildTerrain(scene) {
  const g = new THREE.Group(); scene.add(g);
  const N = 230, pos = new Float32Array((N + 1) ** 2 * 3), col = new Float32Array((N + 1) ** 2 * 3), rock = new Float32Array((N + 1) ** 2), idx = [];
  const w = t => { const u = t * 2 - 1, a = Math.abs(u); return Math.sign(u) * (a * 330 + Math.pow(a, 2.7) * 4100); };
  let k = 0; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) { const x = w(i / N), z = w(j / N); pos[k * 3] = x; pos[k * 3 + 1] = height(x, z); pos[k * 3 + 2] = z;
    if (i < N && j < N) { const a = k, b = k + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const nor = geo.attributes.normal, c = new THREE.Color(), t = new THREE.Color();
  const grass = new THREE.Color('#5d7634'), dry = new THREE.Color('#8d8246'), heather = new THREE.Color('#6b4f4c'), bracken = new THREE.Color('#7d5c30'), rk = new THREE.Color('#7b766e'), wood = new THREE.Color('#1c2a17'), shore = new THREE.Color('#8f8468'), snow = new THREE.Color('#e9e6e2');
  for (let i = 0; i < pos.length / 3; i++) { const x = pos[i * 3], h = pos[i * 3 + 1], z = pos[i * 3 + 2], sl = 1 - nor.getY(i), r = Math.hypot(x, z);
    c.copy(grass).lerp(dry, sstep(.35, .7, fbm(x / 90, z / 90, 4))); c.lerp(heather, sstep(.5, .72, fbm(x / 260 + 50, z / 260, 4)) * sstep(20, 120, h) * .8); c.lerp(bracken, sstep(.55, .75, fbm(x / 140 + 9, z / 140 + 70, 4)) * .6 * sstep(-6, 20, h));
    const rr = clamp(sstep(.16, .34, sl + (vnoise(x / 30, z / 30) - .5) * .1) + sstep(330, 560, h + (fbm(x / 120, z / 120, 3) - .5) * 260) * .8); c.lerp(rk, rr);
    c.lerp(wood, forest(x, z, h, sl) * .9 * sstep(230, 330, r)); c.lerp(shore, sstep(LOCH + 3.5, LOCH + .6, h)); c.lerp(snow, sstep(560, 700, h + (fbm(x / 90, z / 90, 3) - .5) * 160) * sstep(.45, .2, sl));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; rock[i] = rr; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aRock', new THREE.BufferAttribute(rock, 1));
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, map: tex('leafy_grass_diffuse') }), {
    uniforms: { tRock: { value: tex('gray_rocks_diffuse') }, tRN: { value: tex('gray_rocks_nor_gl') } },
    vPars: 'attribute float aRock; varying float vRock; varying vec3 vWp;', vBegin: 'vRock=aRock; vWp=(modelMatrix*vec4(transformed,1.)).xyz;',
    fPars: 'varying float vRock; varying vec3 vWp; uniform sampler2D tRock,tRN; float qL(vec3 c){return dot(c,vec3(.3,.55,.15));}',
    fMap: `float g1=qL(texture2D(map,vWp.xz*.13).rgb)/.24, g2=qL(texture2D(map,vWp.zx*.021+.3).rgb)/.24, g3=qL(texture2D(tRock,vWp.xz*.011).rgb)/.16;
      vec3 rx=texture2D(tRock,vWp.xy*.05).rgb, rz=texture2D(tRock,vWp.zy*.05).rgb; float rk2=qL(mix(rx,rz,.5))/.16;
      float g4=qL(texture2D(map,mat2(.77,.64,-.64,.77)*vWp.xz*.047).rgb)/.24; diffuseColor.rgb*=mix(mix(1.,g1,.6)*mix(1.,g4,.45)*mix(1.,g2,.28)*mix(1.,g3,.12),mix(1.,rk2,.9),vRock);`,
    fNormal: `{ float fd=length(vFogW); vec3 a1=texture2D(tRN,vWp.xz*.0036).xyz*2.-1., a2=texture2D(tRN,vWp.zx*.0011+.4).xyz*2.-1., a3=texture2D(tRN,vWp.xz*.06).xyz*2.-1.; float far=smoothstep(250.,1400.,fd); vec2 q=(a1.xy*.9+a2.xy*1.1)*far*(.35+.65*vRock)+a3.xy*.35*(1.-far); normal=normalize(normal+(viewMatrix*vec4(q.x,0.,q.y,0.)).xyz); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.layers.enable(1); g.add(mesh);

  // conifers
  const tree = (tiers, seg) => { const b = new Builder(1); b.cyl(.02, .05, .3, 5, '#3a2a1c', { y: .12, open: true });
    for (let i = 0; i < tiers; i++) { const t0 = i / tiers, y = lerp(.16, .80, t0), r = lerp(.235, .075, t0), hh = lerp(.36, .22, t0); const cg = new THREE.ConeGeometry(r, hh, seg * 2, 1, true); const P = cg.attributes.position;
      for (let q = 0; q < P.count; q++) if (P.getY(q) < 0) { const odd = q % 2; P.setX(q, P.getX(q) * (odd ? .66 : 1.1)); P.setZ(q, P.getZ(q) * (odd ? .66 : 1.1)); P.setY(q, P.getY(q) + (odd ? .035 : -.03)); }
      cg.computeVertexNormals(); const NN = cg.attributes.normal; for (let q = 0; q < NN.count; q++) NN.setXYZ(q, NN.getX(q), NN.getY(q) * .6 + .45, NN.getZ(q));
      b.raw(cg, '#ffffff', { y: y + hh / 2, ry: i * 1.1, shade: (x, yy, z) => .34 + 1.0 * clamp(Math.hypot(x, z) / r) * (.6 + .5 * t0) }); } return b.build(); };
  const nearG = tree(5, 6), farG = tree(3, 4);
  const tm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), { fLight: `{ vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*1.7*pow(max(dot(normalize(vViewPosition),-sv),0.),3.); float nv=1.-abs(dot(normal,normalize(vViewPosition))); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*2.4*nv*nv*max(dot(normal,sv)+.25,0.); }` });
  const R = rng(11), A = [[], []]; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 60000 && A[0].length + A[1].length < 7600; i++) { const far = i % 4 !== 0, ra = far ? 420 + R() * 1250 : 170 + R() * 420, a = R() * 6.283, x = Math.cos(a) * ra, z = Math.sin(a) * ra; const h = height(x, z); const sl = 1 - 1 / Math.hypot(1, (height(x + 6, z) - h) / 6, (height(x, z + 6) - h) / 6);
    if (R() > forest(x, z, h, sl) + .012 || h < LOCH + 2) continue; if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < 165) continue; if (Math.hypot(x - 110, z + 260) < 60) continue;
    const s = 9 + R() * R() * 15; const d = ra < 520 ? 0 : 1; A[d].push([x, h - .4, z, s, R()]); }
  const trees = A.map((L, d) => { const im = new THREE.InstancedMesh(d ? farG : nearG, tm, L.length); L.forEach((p, i) => { m.compose(new THREE.Vector3(p[0], p[1], p[2]), q.setFromAxisAngle(up, p[4] * 60), new THREE.Vector3(p[3] * (1 + p[4] * .3), p[3], p[3] * (1 + p[4] * .3))); im.setMatrixAt(i, m); im.setColorAt(i, c.set(['#33522c', '#3d5c30', '#2b4a36', '#4a6233'][(p[4] * 977 | 0) % 4]).lerp(t.set(p[4] > .85 ? '#7a6f34' : '#55743c'), (p[4] * 7) % 1 * .6)); }); im.computeBoundingSphere(); im.frustumCulled = false; g.add(im); im.userData.full = L.length; return im; });

  // gorse and heather clumps give the open ground some scale
  { const b = new Builder(1), ig = new THREE.IcosahedronGeometry(1, 0); for (const [x, y, z, s] of [[0, .4, 0, 1], [.9, .3, .3, .7], [-.5, .3, .8, .75]]) b.raw(ig.clone(), '#ffffff', { x, y, z, s: [s, s * .7, s], ry: x * 3, shade: (a, yy) => .4 + .7 * clamp(yy) }); const sg = b.build(); const L2 = []; for (let i = 0; i < 30000 && L2.length < 2600; i++) { const ra = 165 + R() * R() * 620, a = R() * 6.283, x = Math.cos(a) * ra, z = Math.sin(a) * ra, h = height(x, z); if (h < LOCH + 1.5 || Math.hypot(x / 188, z / 100) < 1 || fbm(x / 60, z / 60, 3) + R() * .25 < .62) continue; L2.push([x, h, z, .5 + R() * 1.5, R()]); }
    const im = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true }), L2.length); L2.forEach((p, i) => { m.compose(new THREE.Vector3(p[0], p[1] - .1, p[2]), q.setFromAxisAngle(up, p[4] * 60), new THREE.Vector3(p[3], p[3] * .75, p[3])); im.setMatrixAt(i, m); im.setColorAt(i, c.set(p[4] < .4 ? '#5c5a2a' : p[4] < .75 ? '#4a5a2c' : '#564347')); }); im.frustumCulled = false; im.userData.full = L2.length; g.add(im); trees.push(im); }

  // the loch
  const nt = canvasTex(256, 256, (x, w2, h2) => { const im = x.createImageData(w2, h2); const H = (i, j) => { let s = 0; for (let o = 1; o <= 4; o++) { const a = Math.PI * 2 / 256; s += (Math.sin((i * o * 2 + j * o) * a + o * 2.1 + Math.sin(j * a * (o + 1)) * 1.6) + Math.sin((j * o * 3 - i * o) * a + o + Math.sin(i * a * o * 2) * 1.3)) / o; } return s; };
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const dx = H(i + 1, j) - H(i - 1, j), dy = H(i, j + 1) - H(i, j - 1); const o = (j * 256 + i) * 4; im.data[o] = 128 + dx * 170; im.data[o + 1] = 128 + dy * 170; im.data[o + 2] = 255; im.data[o + 3] = 255; } x.putImageData(im, 0, 0); }, { srgb: false, repeat: true });
  const refl = { rt: null, size: 0, matrix: new THREE.Matrix4(), cam: new THREE.PerspectiveCamera(), tick: 0 };
  const wm = new THREE.ShaderMaterial({ fog: false, uniforms: { ...U, tN: { value: nt }, tR: { value: null }, uRefl: { value: 0 }, uM: { value: refl.matrix } },
    vertexShader: `varying vec3 vW; varying vec4 vR; uniform mat4 uM; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vR=uM*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; varying vec4 vR; uniform sampler2D tN,tR; uniform float uTime,uRefl; ${HAZE_GLSL}
      void main(){ vec3 v=cameraPosition-vW; float d=length(v); v/=d; vec2 p=vW.xz;
        vec2 n=(texture2D(tN,p*.031+uTime*vec2(.012,.02)).rg+texture2D(tN,p*.0113-uTime*vec2(.009,.004)).rg+texture2D(tN,p*.0034+uTime*.0016).rg)*2.-3.;
        float calm=.35+.65*smoothstep(.3,.8,texture2D(tN,p*.0011).r); n*=calm;
        vec3 N=normalize(vec3(n.x*.055,1.,n.y*.055)); vec3 r=reflect(-v,N); r.y=abs(r.y);
        float F=.02+.98*pow(1.-max(dot(N,v),0.),5.);
        vec3 sky=mix(hazeColor(r),vec3(.22,.36,.52),smoothstep(0.,.55,r.y));
        vec3 R=sky; if(uRefl>.5){ vec2 q=vR.xy/vR.w; q+=n*vec2(.018,.05); R=mix(sky,texture2D(tR,clamp(q,.002,.998)).rgb,.94); }
        float g=max(dot(r,${glv(sunDir)}),0.); vec3 col=mix(vec3(.012,.035,.038),R,min(F*1.1+.03,1.)); col+=vec3(1.,.70,.38)*(pow(g,220.)*9.+pow(g,24.)*.22);
        col=mix(col,hazeColor(-v),hazeAmount(-v*d,cameraPosition.y)); gl_FragColor=vec4(col,1.); }` });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), wm); water.position.set(300, LOCH, -560); water.scale.set(820, 1, 620); g.add(water);
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), vq = new THREE.Vector4();
  return { trees, mesh, water,
    setQuality(q) { trees.forEach(t => t.count = Math.floor(t.userData.full * q.trees)); refl.size = q.refl; refl.rt?.dispose(); refl.rt = q.refl ? new THREE.WebGLRenderTarget(Math.round(q.refl * 1.78), q.refl, { type: THREE.HalfFloatType }) : null; wm.uniforms.uRefl.value = q.refl ? 1 : 0; wm.uniforms.tR.value = refl.rt?.texture || null; },
    // planar reflection of sky, terrain, castle and far trees (layer 1), every other frame
    reflect(renderer, sc, cam) { if (!refl.rt || cam.position.y < LOCH + 1 || (refl.tick++ & 1)) return; const rc = refl.cam;
      rc.fov = cam.fov * 1.06; rc.aspect = cam.aspect; rc.near = cam.near; rc.far = cam.far; const p = cam.position, fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      rc.position.set(p.x, 2 * LOCH - p.y, p.z); rc.up.set(u.x, -u.y, u.z); rc.lookAt(p.x + fw.x, 2 * LOCH - p.y - fw.y, p.z + fw.z); rc.updateMatrixWorld(); rc.updateProjectionMatrix(); rc.layers.set(1);
      refl.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
      plane.set(new THREE.Vector3(0, 1, 0), -LOCH + .3).applyMatrix4(rc.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = rc.projectionMatrix; vq.set((Math.sign(clip.x) + P.elements[8]) / P.elements[0], (Math.sign(clip.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]); clip.multiplyScalar(2 / clip.dot(vq)); P.elements[2] = clip.x; P.elements[6] = clip.y; P.elements[10] = clip.z + 1; P.elements[14] = clip.w;
      const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; water.visible = false; renderer.setRenderTarget(refl.rt); renderer.render(sc, rc); renderer.setRenderTarget(null); water.visible = true; renderer.shadowMap.autoUpdate = sa; } };
}
