// The castle: original skyline on a crag above the loch. Local +Z faces the stadium, +X is the viewer's right.
import { THREE, patch, tex, Builder, rng, fbm, lerp, sstep, clamp, U } from './core.js';
import { CASTLE } from './terrain.js';

export function buildCastle(scene) {
  const R = rng(7), st = new Builder(9), rf = new Builder(5), wn = new Builder(1), grp = new THREE.Group();
  const stone = ['#a39681', '#9a8e7c', '#aea08a', '#8f8576'], slate = ['#3d4a55', '#46525a', '#37424d', '#4b4f55'];
  const pick = a => a[Math.floor(R() * a.length)];
  const arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - w * .6); s.quadraticCurveTo(w / 2, h / 2 - w * .1, 0, h / 2 + w * .25); s.quadraticCurveTo(-w / 2, h / 2 - w * .1, -w / 2, h / 2 - w * .6); const g = new THREE.ShapeGeometry(s, 3); g.translate(0, 0, .16); return g; };
  const ao = (y0, h) => (x, y) => lerp(.72, 1.06, clamp((y - y0) / h));
  const win = (x, y, z, ry, w = 1.25, h = 3.0, lit = R() < .5) => wn.raw(arch(w, h), lit ? (R() < .3 ? '#ffd08a' : '#ffb35c') : '#12161c', { x, y, z, ry, shade: (k => (px, py) => lit ? k * (1.15 - .06 * Math.abs(py - y)) : 1)(.35 + R() * .6) });
  const prism = (w, h, d, o = 1.2) => { const g = new THREE.BufferGeometry(), a = w / 2 + o, b = d / 2 + o; const P = [-a, 0, b, a, 0, b, a, h, 0, -a, h, 0, a, 0, -b, -a, 0, -b]; // ridge along X
    const v = [], uv = []; const quad = (...q) => { const id = [0, 1, 2, 0, 2, 3]; for (const i of id) { const p = q[i]; v.push(P[p * 3], P[p * 3 + 1], P[p * 3 + 2]); uv.push(P[p * 3] / 5, Math.hypot(P[p * 3 + 1], P[p * 3 + 2] - b) / 5); } }; const tri = (...q) => { for (const p of q) { v.push(P[p * 3], P[p * 3 + 1], P[p * 3 + 2]); uv.push(P[p * 3 + 2] / 5, P[p * 3 + 1] / 5); } };
    quad(0, 1, 2, 3); quad(4, 5, 3, 2); tri(1, 4, 2); tri(5, 0, 3); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
  function cone(x, y, z, r, h, seg = 16) { // bell-cast conical roof with finial
    const pts = [[r * 1.16, 0], [r * 1.02, h * .06], [r * .74, h * .28], [r * .38, h * .62], [r * .12, h * .9], [.04, h]].map(p => new THREE.Vector2(...p)); const g = new THREE.LatheGeometry(pts, seg); const T = g.attributes.uv; for (let i = 0; i < T.count; i++) T.setXY(i, T.getX(i) * Math.round(6.28 * r / 5 + 1), T.getY(i) * h / 5);
    rf.raw(g, pick(slate), { x, y, z }); st.cyl(r * 1.1, r * .98, .8, seg, '#75695a', { x, y: y - .4, z }); rf.cyl(.08, .16, h * .16, 5, '#b08d4a', { x, y: y + h * 1.06, z }); }
  function tower(x, z, y0, r, h, rh, { head = 1.0, rows = null, sat = 0, seg = 18, cren = false } = {}) {
    const c = pick(stone); st.cyl(r, r * 1.07, h, seg, c, { x, y: y0 + h / 2, z, hs: 3, shade: ao(y0, h) }); st.cyl(r * 1.12, r * 1.28, 6, seg, c, { x, y: y0 + 1, z });
    for (let y = 14; y < h - 4; y += 15) st.cyl(r * 1.06, r * 1.06, .9, seg, '#8a7f6e', { x, y: y0 + y, z });
    const R2 = r * head; let top = y0 + h;
    if (head > 1) { st.cyl(R2, r, 4, seg, '#948874', { x, y: top - 8, z }); st.cyl(R2, R2, 7, seg, c, { x, y: top - 2.6, z }); top += .9; }
    if (cren || head > 1) for (let i = 0; i < seg; i++) { const a = i / seg * 6.283; st.box(1.1, 1.5, .8, c, { x: x + Math.cos(a) * R2 * .97, y: top + .7, z: z + Math.sin(a) * R2 * .97, ry: -a + Math.PI / 2 }); }
    if (rh) cone(x, top + (head > 1 ? .4 : 0), z, head > 1 ? R2 * .92 : R2, rh, seg);
    const nr = rows ?? Math.floor(h / 13); for (let i = 0; i < nr; i++) { const y = y0 + h - 9 - i * 11 - R() * 2; if (y < y0 + 6) break; const off = R() * .6; for (let a = -1.1; a <= 1.15; a += .72) { const t = Math.PI / 2 - a - off * .4, rr = r * 1.02; if (R() < .72) win(x + Math.cos(t) * rr, y, z + Math.sin(t) * rr, Math.PI / 2 - t); } }
    if (head > 1) for (let a = -1.2; a <= 1.3; a += .48) { const t = Math.PI / 2 - a; win(x + Math.cos(t) * R2, top - 4, z + Math.sin(t) * R2, Math.PI / 2 - t, 1.2, 2.6, R() < .8); }
    for (let i = 0; i < sat; i++) { const a = [.6, 2.3, 3.6, 5.2][i], sx = x + Math.cos(a) * (R2 + 1), sz = z + Math.sin(a) * (R2 + 1), sr = r * .34, sh = h * .2; st.cyl(sr, sr * .9, sh, 10, c, { x: sx, y: top - sh / 2 + 5, z: sz }); st.cyl(sr, .3, 6, 10, '#857a69', { x: sx, y: top - sh + 2, z: sz }); cone(sx, top + 5, sz, sr, rh * .48, 10); win(sx, top, sz + sr, 0, 1, 2.2); }
  }
  function hall(x, z, y0, w, h, d, rh, { wins = 6, lit = .8, ry = 0, butt = true, big = 8 } = {}) {
    const b = st.base.clone(); const M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y0, z); for (const q of [st, rf, wn]) q.base = M; const c = pick(stone);
    st.box(w, h, d, c, { y: h / 2, shade: ao(y0, h) }); rf.raw(prism(w, rh, d), pick(slate), { y: h }); // gables in stone
    for (const s of [-1, 1]) { const gx = new THREE.BufferGeometry(); gx.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, d / 2, 0, 0, -d / 2, 0, rh, 0], 3)); gx.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, d / 9, 0, d / 18, rh / 9], 2)); if (s > 0) gx.setIndex([0, 1, 2]); else gx.setIndex([1, 0, 2]); gx.computeVertexNormals(); st.raw(gx, c, { x: s * (w / 2 + 1.3), y: h }); }
    for (let i = 0; i < wins; i++) { const wx = (i + .5) / wins * w - w / 2; win(wx, h * .52, d / 2 + .1, 0, Math.min(2.6, w / wins * .4), big, R() < lit); if (butt && i) { const bx = i / wins * w - w / 2; st.box(1.5, h * .9, 2.6, c, { x: bx, y: h * .45, z: d / 2 + 1.1 }); st.cyl(.05, 1.0, 4.5, 4, '#8a7f6e', { x: bx, y: h * .9 + 2, z: d / 2 + 1.4, ry: .78 }); } }
    for (const q of [st, rf, wn]) q.base = b;
  }
  const wall = (x1, z1, x2, z2, y0, h, t = 3) => { const L = Math.hypot(x2 - x1, z2 - z1), ry = -Math.atan2(z2 - z1, x2 - x1), x = (x1 + x2) / 2, z = (z1 + z2) / 2; st.box(L, h, t, pick(stone), { x, y: y0 + h / 2, z, ry, shade: ao(y0, h) }); for (let i = 0; i < L / 2.6; i++) { const k = (i + .5) / (L / 2.6); st.box(1.3, 1.3, t * .8, '#978b78', { x: lerp(x1, x2, k), y: y0 + h + .6, z: lerp(z1, z2, k), ry }); } };

  // the great hall, left of centre, long and lit
  hall(-52, 14, 2, 62, 24, 20, 17, { wins: 8, lit: 1, big: 13 }); rf.cyl(.2, 1.6, 12, 6, '#46525a', { x: -52, y: 48, z: 14 });
  tower(-84, 20, -4, 4.6, 38, 16); tower(-20, 22, -4, 5.2, 42, 18, { head: 1.15 });
  // keep and upper ward
  st.box(54, 46, 36, stone[0], { x: 20, y: 22, z: -10, shade: ao(0, 46) }); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) if (R() < .75) win(-2 + i * 5.4, 10 + j * 12, 8.2, 0, 1.6, 4);
  st.box(34, 26, 26, stone[2], { x: 26, y: 58, z: -14, shade: ao(45, 26) }); rf.raw(prism(34, 15, 26), slate[0], { x: 26, y: 71, z: -14 }); for (let i = 0; i < 6; i++) win(12 + i * 5.4, 60, -.8, 0, 1.6, 4.6);
  hall(-14, -12, 10, 34, 32, 20, 14, { wins: 5, ry: .2 });
  // the great towers
  tower(34, -22, 0, 9.5, 112, 44, { head: 1.22, sat: 3, rows: 7, seg: 22 });
  tower(2, -18, 0, 7, 84, 32, { head: 1.18, sat: 2, rows: 5 });
  tower(58, -2, -4, 8, 66, 30, { head: 1.16, rows: 4 }); tower(-26, -20, 0, 6, 66, 27, { rows: 4 });
  tower(46, 10, -2, 4.6, 52, 22); tower(-6, 10, 0, 4.4, 56, 20); tower(17, 14, 0, 3.6, 36, 14); tower(14, -28, 0, 5, 98, 26, { head: 1.15, rows: 5 });
  tower(-94, 4, -10, 9, 46, 27, { head: 1.14, sat: 2 }); tower(-112, 20, -22, 6, 38, 18); tower(82, 6, -10, 6.5, 48, 24, { head: 1.15 }); tower(104, 14, -16, 5.2, 36, 17); tower(104, 27, -16, 5.2, 36, 17);
  // lesser roofs, chapels, cloister
  hall(70, 14, -8, 26, 22, 14, 10, { wins: 4, ry: -.12, big: 5 }); hall(-30, 30, -10, 30, 16, 12, 8, { wins: 5, butt: false, big: 4 }); hall(34, 28, -10, 36, 18, 13, 9, { wins: 6, butt: false, big: 4 }); hall(4, 34, -14, 20, 15, 12, 9, { wins: 3, butt: false, big: 4, ry: .3 });
  hall(-70, 34, -18, 28, 14, 11, 8, { wins: 4, butt: false, big: 4, ry: .18 }); hall(88, 30, -20, 22, 14, 10, 7, { wins: 3, butt: false, big: 4 }); hall(54, 40, -24, 24, 13, 10, 7, { wins: 4, butt: false, big: 3.5, ry: -.2 });
  
  // curtain walls and bastions down the rock
  const line = [[-124, 26, -26], [-100, 44, -26], [-60, 50, -28], [-14, 54, -28], [30, 56, -30], [70, 50, -30], [100, 38, -26], [112, 22, -20]];
  for (let i = 0; i < line.length - 1; i++) { const [a, b, y] = line[i], [c, d, y2] = line[i + 1]; wall(a, b, c, d, Math.min(y, y2) - 10, 24); if (i) tower(a, b, y - 10, 4.8, 32, i % 2 ? 13 : 0, { cren: true, rows: 2 }); }
  // viaduct to the far bank
  const sh = new THREE.Shape(); sh.moveTo(0, -78); sh.lineTo(0, 0); sh.lineTo(126, 4); sh.lineTo(126, -78); for (let i = 0; i < 6; i++) { const x0 = 4 + i * 20.5, r = 8; const ho = new THREE.Path(); ho.moveTo(x0, -80); ho.lineTo(x0, -20); ho.absarc(x0 + r, -20, r, Math.PI, 0, true); ho.lineTo(x0 + 2 * r, -80); ho.lineTo(x0, -80); sh.holes.push(ho); }
  // keep hole bottoms inside the outline
  sh.holes.forEach(h => h.curves.forEach(c => ['v1', 'v2'].forEach(k => { if (c[k]?.y === -80) c[k].y = -77; })));
  const vg = new THREE.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: false, curveSegments: 8 }); const VT = vg.attributes.uv; for (let i = 0; i < VT.count; i++) VT.setXY(i, VT.getX(i) / 9, VT.getY(i) / 9); st.raw(vg, stone[1], { x: 106, y: -8, z: 16, ry: -.15 });

  const mk = (b, d, n, o) => { const g = b.build(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex(d), normalMap: tex(n), roughness: .9, ...o })); m.layers.enable(1); grp.add(m); return m; };
  const s1 = mk(st, 'castle_wall_slates_diffuse', 'castle_wall_slates_nor_gl', {}), s2 = mk(rf, 'roof_slates_02_diffuse', 'roof_slates_02_nor_gl', { roughness: .7, side: THREE.DoubleSide });
  s1.material.color.setRGB(2.5, 2.45, 2.45); s2.material.color.setRGB(2.4, 2.7, 3.2); s1.material.envMapIntensity = s2.material.envMapIntensity = 1.5;
  const wm = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), { fColor: 'float wl=step(.25,diffuseColor.r); diffuseColor.rgb*=mix(1.,2.6,wl);' }); const w = new THREE.Mesh(wn.build(), wm); w.layers.enable(1); grp.add(w);

  // crag
  const A = 120, J = 26, P = [], C = [], I = []; const c = new THREE.Color(), r1 = new THREE.Color('#6c655c'), r2 = new THREE.Color('#8d8373'), gr = new THREE.Color('#55682f');
  for (let j = 0; j <= J; j++) for (let i = 0; i <= A; i++) { const a = i / A * 6.2831853, ca = Math.cos(a), sa = Math.sin(a), n = fbm(ca * 3 + 9, sa * 3 + 4, 4), n2 = fbm(ca * 11 + 3, sa * 11 + j * .35, 4);
    let x, y, z; if (j < 5) { const k = j / 5; x = ca * 134 * k; z = sa * 62 * k; y = -1 - k * k * k * (22 + 12 * n) + (fbm(x / 14, z / 14, 3) - .5) * 5; }
    else { const k = (j - 5) / (J - 5); const steps = Math.floor(k * 6 + n2 * .9) / 6; const out = 1 + (n - .4) * .24 + .10 * steps + .26 * k * k + (n2 - .5) * .13; x = ca * 136 * out; z = sa * 64 * (out + .25 * k * k); y = -24 - 12 * n - k * 62 + (n2 - .5) * 8; }
    P.push(x, y, z); c.copy(r1).lerp(r2, n2).multiplyScalar(.75 + .5 * fbm(x / 7, y / 5 + z / 9, 3)); if (j < 6 || n2 > .62) c.lerp(gr, .75); C.push(c.r, c.g, c.b);
    if (j < J && i < A) { const q = j * (A + 1) + i; I.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); cg.setIndex(I); cg.computeVertexNormals();
  const cm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, map: tex('gray_rocks_diffuse') }), { vPars: 'varying vec3 vWp;', vBegin: 'vWp=position;', fPars: 'varying vec3 vWp;', fMap: 'vec3 rx=mix(texture2D(map,vWp.xy*.045).rgb,texture2D(map,vWp.zy*.045+.4).rgb,.5); diffuseColor.rgb*=mix(1.,dot(rx,vec3(.33))/.15,.85);' });
  const crag = new THREE.Mesh(cg, cm); crag.layers.enable(1); grp.add(crag);

  grp.position.set(CASTLE.x, CASTLE.y, CASTLE.z); grp.rotation.y = CASTLE.ry; grp.scale.setScalar(CASTLE.s); grp.updateMatrixWorld(true); scene.add(grp);
  return grp;
}
