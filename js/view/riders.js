// Riders: code-built skinned figures on brooms, posed procedurally (IK), with a cloth-simulated cape each.
import { THREE, U, patch, tex, rng, clamp, lerp, sstep, fbm, canvasTex, CLOTH_LIGHT } from './core.js';
import { TEAMS } from '../config.js';
import { drawAnimal } from './heraldry.js';

const V3 = THREE.Vector3, PI = Math.PI;
const B = { hips: 0, spine: 1, chest: 2, head: 3, uL: 4, fL: 5, hL: 6, uR: 7, fR: 8, hR: 9, tL: 10, sL: 11, ftL: 12, tR: 13, sR: 14, ftR: 15, broom: 16, tool: 17 }, NB = 18;
const ARM = [.31, .30], LEG = [.43, .43];
const BY = -.13;                                   // broom axis height
const broomY = x => BY + Math.max(0, x) * Math.max(0, x) * .09 + Math.sin(x * 5) * .006;
const SKIN = ['#e8b894', '#d79f78', '#b97a50', '#8a5433', '#5f3820', '#f0c7a6', '#a0653f'], HAIR = ['#1a1310', '#3a2415', '#6b4220', '#6e3216', '#a87c40', '#0f0d0d', '#4a3020', '#d0ab66'];
const WOODS = ['#5e3518', '#3c2415', '#7a4a22', '#4a2c1b', '#8a5a2c'];

// ---------- pose -> joints -> bone matrices
const J = () => { const o = {}; for (const k of ['H', 'S', 'C', 'N', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'hipL', 'hipR', 'knL', 'knR', 'anL', 'anR', 'toL', 'toR', 'bat']) o[k] = new V3(); o.head = { yaw: 0, pitch: 0, roll: 0 }; o.broomRoll = 0; return o; };
const t1 = new V3(), t2 = new V3(), t3 = new V3(), bx = new V3(), by = new V3(), bz = new V3();
function ik(a, h, l1, l2, pole, out) { t1.subVectors(h, a); let d = t1.length(); const M = (l1 + l2) * .995; if (d > M) { h.copy(a).addScaledVector(t1, M / d); t1.subVectors(h, a); d = M; } t1.divideScalar(d || 1); const k = (d * d + l1 * l1 - l2 * l2) / (2 * d || 1), r = Math.sqrt(Math.max(0, l1 * l1 - k * k)); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize(); out.copy(a).addScaledVector(t1, k).addScaledVector(t2, r); }
const pL = new V3(-.5, -.35, -.8), pR = new V3(-.5, -.35, .8), kL = new V3(1, .1, -.45), kR = new V3(1, .1, .45);
// P: th spine lean, turn, twist, handR/L targets, legs 0..1 forward, droop
function solve(j, P) {
  const s = a => Math.sin(a), c = a => Math.cos(a), th = P.th;
  j.H.set(-.22 + P.hipX, .05 + P.bob, P.turn * .02);
  j.S.set(j.H.x + .29 * s(th * .72), j.H.y + .29 * c(th * .72), P.turn * .05);
  j.C.set(j.S.x + .26 * s(th * 1.02), j.S.y + .26 * c(th * 1.02), P.turn * .09);
  const tn = th * 1.1; j.N.set(j.C.x + .17 * s(tn), j.C.y + .17 * c(tn), P.turn * .11);
  const cx = j.C.x + .08 * s(th), cy = j.C.y + .08 * c(th), sx = s(P.twist) * .205, sz = c(P.twist) * .205, sl = P.shrug;
  j.shR.set(cx + sx, cy + sl + P.turn * -.04, j.C.z + sz); j.shL.set(cx - sx, cy + sl + P.turn * .04, j.C.z - sz);
  j.haR.copy(P.haR); j.haL.copy(P.haL); ik(j.shR, j.haR, ARM[0], ARM[1], pR, j.elR); ik(j.shL, j.haL, ARM[0], ARM[1], pL, j.elL);
  j.hipR.set(j.H.x, j.H.y - .05, .10); j.hipL.set(j.H.x, j.H.y - .05, -.10);
  const lx = -.40 + P.legs * .42, ly = -.40 - P.dangle * .3; j.anR.set(lx, ly + P.kick * .05, .15 + P.dangle * .06); j.anL.set(lx, ly - P.kick * .05, -.15 - P.dangle * .06);
  ik(j.hipR, j.anR, LEG[0], LEG[1], kR, j.knR); ik(j.hipL, j.anL, LEG[0], LEG[1], kL, j.knL);
  j.toR.set(j.anR.x - .10 + P.legs * .2, j.anR.y - .19, j.anR.z + .03); j.toL.set(j.anL.x - .10 + P.legs * .2, j.anL.y - .19, j.anL.z - .03);
  j.head.yaw = P.hYaw; j.head.pitch = P.hPitch; j.head.roll = P.hRoll; j.bat.copy(P.bat); j.broomRoll = P.wob;
}
const hint = new V3(.15, .1, 1).normalize(), e1 = new THREE.Euler(), q1 = new THREE.Quaternion();
function basis(m, o, to, dirOnly) { by.copy(to); if (!dirOnly) by.sub(o); by.normalize(); bx.crossVectors(by, hint).normalize(); bz.crossVectors(bx, by); m.makeBasis(bx, by, bz).setPosition(o); }
const dirV = new V3();
function boneMats(j, out) {
  basis(out[0], j.H, j.S); basis(out[1], j.S, j.C); basis(out[2], j.C, j.N);
  e1.set(j.head.roll, -j.head.yaw, j.head.pitch, 'YZX'); out[3].makeRotationFromEuler(e1).setPosition(j.N);
  basis(out[4], j.shL, j.elL); basis(out[5], j.elL, j.haL); basis(out[6], j.haL, dirV.subVectors(j.haL, j.elL), true); basis(out[7], j.shR, j.elR); basis(out[8], j.elR, j.haR); basis(out[9], j.haR, dirV.subVectors(j.haR, j.elR), true);
  basis(out[10], j.hipL, j.knL); basis(out[11], j.knL, j.anL); basis(out[12], j.anL, j.toL); basis(out[13], j.hipR, j.knR); basis(out[14], j.knR, j.anR); basis(out[15], j.anR, j.toR);
  out[16].makeRotationX(j.broomRoll); basis(out[17], j.haR, j.bat, true);
}
const GRIP_R = new V3(.44, broomY(.44) + .03, .03), GRIP_L = new V3(.57, broomY(.57) + .03, -.03);
const basePose = () => ({ th: .98, turn: 0, twist: 0, haR: GRIP_R.clone(), haL: GRIP_L.clone(), legs: 0, dangle: 0, kick: 0, shrug: 0, hipX: 0, bob: 0, hYaw: 0, hPitch: 0, hRoll: 0, bat: new V3(.3, 1, .3).normalize(), wob: 0 });
const REST = J(); solve(REST, basePose()); const RESTM = Array.from({ length: NB }, () => new THREE.Matrix4()); boneMats(REST, RESTM); const RESTI = RESTM.map(m => m.clone().invert());

// ---------- geometry
class Geo { constructor() { this.p = []; this.c = []; this.uv = []; this.si = []; this.sw = []; this.mt = []; this.idx = []; this.seams = []; this.col = new THREE.Color(); }
  v(x, y, z, u, vv, col, rough, weave, b0, b1 = b0, w = 0) { this.p.push(x, y, z); this.uv.push(u, vv); this.col.set(col); this.c.push(this.col.r, this.col.g, this.col.b); this.mt.push(rough, weave); this.si.push(b0, b1, 0, 0); this.sw.push(1 - w, w, 0, 0); return this.p.length / 3 - 1; }
  // rings: {p:[x,y,z], r:[a,b], b:[b0,b1,w], c:color}; a = radius along side, b = radius across
  loft(rings, seg, { side = [0, 0, 1], rough = .85, weave = 1, color = '#fff', shape = null, cap = true } = {}) { const n = rings.length; const pts = rings.map(r => new V3(...r.p)); const sd = new V3(...side); let L = 0; const start = [];
    for (let i = 0; i < n; i++) { const r = rings[i], t = new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); const N = sd.clone().addScaledVector(t, -sd.dot(t)).normalize(), Bn = new V3().crossVectors(t, N); if (i) L += pts[i].distanceTo(pts[i - 1]); start.push(this.p.length / 3);
      const R = Array.isArray(r.r) ? r.r : [r.r, r.r]; for (let k = 0; k <= seg; k++) { const a = k / seg * 2 * PI; let f = shape ? shape(i, a) : 1; const ca = Math.cos(a) * R[0] * f, sa = Math.sin(a) * R[1] * f; this.v(pts[i].x + N.x * ca + Bn.x * sa, pts[i].y + N.y * ca + Bn.y * sa, pts[i].z + N.z * ca + Bn.z * sa, k / seg * 6.28 * Math.max(R[0], .03) * 6, L * 6, r.c || color, r.rough ?? rough, r.weave ?? weave, ...(r.b)); } this.seams.push([start[i], start[i] + seg]); }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = start[i] + k, b = start[i + 1] + k; this.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    if (cap) for (const e of [0, n - 1]) { const r = rings[e]; const c = this.v(...r.p, 0, 0, r.c || color, r.rough ?? rough, 0, ...r.b); for (let k = 0; k < seg; k++) { const a = start[e] + k; e ? this.idx.push(a, a + 1, c) : this.idx.push(a + 1, a, c); } } }
  ball(c, r, b, color, { seg = 12, rows = 9, rough = .8, weave = 0, f = null, colf = null, lim = null } = {}) { const s0 = this.p.length / 3; for (let j = 0; j <= rows; j++) for (let k = 0; k <= seg; k++) { const ph = j / rows * PI, a = k / seg * 2 * PI; let x = Math.sin(ph) * Math.cos(a), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(a); const m = f ? f(x, y, z) : [1, 1, 1]; const q = typeof m === 'number' ? [m, m, m] : m; this.v(c[0] + x * r[0] * q[0], c[1] + y * r[1] * q[1], c[2] + z * r[2] * q[2], k / seg * r[0] * 36, j / rows * r[1] * 18, colf ? colf(x, y, z) : color, rough, weave, b); }
    for (let j = 0; j <= rows; j++) this.seams.push([s0 + j * (seg + 1), s0 + j * (seg + 1) + seg]);
    for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) { const a = s0 + j * (seg + 1) + k, b2 = a + seg + 1; this.idx.push(a, a + 1, b2, a + 1, b2 + 1, b2); } }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setIndex(this.idx); g.computeVertexNormals(); const N = g.attributes.normal; for (const [a, b] of this.seams) { const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
    for (let i = 0; i < this.c.length / 3; i++) { const k = .70 + .32 * clamp(N.getY(i) * .6 + .55); this.c[i * 3] *= k; this.c[i * 3 + 1] *= k; this.c[i * 3 + 2] *= k; }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mt, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.boundingSphere = new THREE.Sphere(new V3(), 2.4); return g; } }
const A = v => [v.x, v.y, v.z], mix = (a, b, t) => [lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t)];
const shadeHex = (h, k) => '#' + new THREE.Color(h).multiplyScalar(k).getHexString();

function buildRider(p, team, R) {
  const g = new Geo(), T = TEAMS[team], prim = team === 'hollowbrook' ? '#c48d1f' : T.primary, sec = T.secondary, dark = shadeHex(prim, .55), role = p.role;
  const skin = SKIN[Math.floor(R() * SKIN.length)], hair = HAIR[Math.floor(R() * HAIR.length)], iris = ['#4a2e18', '#2e4a5e', '#3d4a26', '#5a4020', '#33241a'][Math.floor(R() * 5)], leather = ['#5a3620', '#4a2c1a', '#6b4426'][Math.floor(R() * 3)], boot = '#241812', breech = team === 'hollowbrook' ? '#c9bd9f' : '#b9ab8c', metal = '#c79a48';
  const j = REST, beater = role === 'beater', keeper = role === 'keeper', seeker = role === 'seeker';
  const goggles = !keeper && !seeker && R() < .7, lip = '#' + new THREE.Color(skin).multiply(new THREE.Color(1, .78, .76)).multiplyScalar(.82).getHexString();
  const bulk = beater ? 1.12 : keeper ? 1.08 : seeker ? .9 : 1; const hemC = sec;
  // robe body, along the spine from the hem behind the hips up to the neck
  { const d = new V3().subVectors(j.S, j.H).normalize(); const at = (o, k, off = 0) => [o.x + d.x * k, o.y + d.y * k + off, 0];
    g.loft([{ p: at(j.H, -.20, -.015), r: [.222 * bulk, .155], b: [B.hips], c: hemC }, { p: at(j.H, -.17, -.01), r: [.218 * bulk, .152], b: [B.hips], c: hemC }, { p: at(j.H, -.165, -.01), r: [.214 * bulk, .15], b: [B.hips] }, { p: at(j.H, -.05), r: [.19 * bulk, .138], b: [B.hips] }, { p: at(j.H, .08), r: [.166 * bulk, .124], b: [B.hips, B.spine, .15] },
      { p: at(j.H, .155), r: [.160 * bulk, .119], b: [B.hips, B.spine, .4], c: leather, rough: .5, weave: .1 }, { p: at(j.H, .19), r: [.158 * bulk, .118], b: [B.hips, B.spine, .6], c: leather, rough: .5, weave: .1 }, { p: at(j.H, .195), r: [.153 * bulk, .113], b: [B.hips, B.spine, .6] }, { p: A(j.S), r: [.158 * bulk, .116], b: [B.spine] }, { p: mix(j.S, j.C, .55), r: [.195 * bulk, .142], b: [B.spine, B.chest, .4] }, { p: mix(j.C, j.N, .0), r: [.215 * bulk, .148], b: [B.chest] },
      { p: mix(j.C, j.N, .35), r: [.218 * bulk, .135], b: [B.chest] }, { p: mix(j.C, j.N, .66), r: [.165 * bulk, .112], b: [B.chest] }, { p: mix(j.C, j.N, .88), r: [.095, .09], b: [B.chest] }, { p: mix(j.C, j.N, 1.0), r: [.07, .075], b: [B.chest] }], 18, { color: prim, shape: (i, a) => i < 5 ? 1 + .06 * Math.sin(a * 7) : 1 + .022 * Math.sin(a * 5 + i * 1.9) }); }
  // collar, hood
  const up = new V3().subVectors(j.N, j.C).normalize(), bk = new V3(-up.y, up.x, 0);
  g.loft([{ p: mix(j.C, j.N, .72), r: [.115, .105], b: [B.chest] }, { p: mix(j.C, j.N, 1.02), r: [.084, .084], b: [B.chest] }, { p: mix(j.C, j.N, 1.16), r: [.088, .086], b: [B.chest], c: sec }, { p: mix(j.C, j.N, 1.18), r: [.07, .07], b: [B.chest], c: dark }], 14, { color: prim, cap: false });
  if (!keeper) { const hc = new V3().lerpVectors(j.C, j.N, .78).addScaledVector(bk, .125); g.ball(A(hc), [.12, .085, .165], B.chest, prim, { seg: 14, rows: 9, weave: 1, f: (x, y, z) => 1 + .14 * Math.sin(z * 9 + y * 4) * (x < 0 ? 1 : .3), colf: (x, y) => y > .72 ? sec : prim }); }
  // head
  const hc = [j.N.x + .075, j.N.y + .135, 0];
  g.loft([{ p: mix(j.C, j.N, .8), r: [.058, .058], b: [B.chest] }, { p: A(j.N), r: [.054, .056], b: [B.chest, B.head, .5] }, { p: [j.N.x + .04, j.N.y + .06, 0], r: [.054, .058], b: [B.head] }], 10, { color: skin, rough: .62, weave: 0, cap: false });
  // head: jaw, cheekbones, brow ridge and eye sockets carved from one ball; painted blush and socket shade in vertex colour
  { const G = (a, c, w) => { const t = (a - c) / w; return Math.exp(-t * t); }, sk = new THREE.Color(skin), cc = new THREE.Color();
    g.ball(hc, [.104, .124, .089], B.head, skin, { seg: 22, rows: 18, rough: .6, f: (x, y, z) => { const fr = clamp(x * 1.6 - .5), az = Math.abs(z); let s = 1; if (y < -.1) s *= 1 - .24 * (-y - .1);
        let fx = 1 + fr * (.05 * G(y, .36, .12) * G(az, .3, .3) - .05 * G(y, .16, .1) * G(az, .38, .14) + .07 * G(y, -.72, .2) * G(z, 0, .35) - .02 * G(az, .65, .2) * G(y, -.35, .25)), fz = 1 + .04 * G(y, -.02, .18) * fr - .03 * G(y, -.6, .2);
        if (x < 0) fx = 1.02; return [s * fx, 1, s * fz]; },
      colf: (x, y, z) => { const fr = clamp(x * 1.5 - .4), az = Math.abs(z); cc.copy(sk); cc.multiplyScalar(1 - .16 * fr * G(y, .16, .1) * G(az, .38, .16));
        cc.r *= 1 + .07 * fr * G(y, -.28, .2) * G(az, .55, .22); cc.g *= 1 - .05 * fr * G(y, -.28, .2) * G(az, .55, .22); if (y < -.55 && fr > .3) cc.multiplyScalar(.95); return cc; } }); }
  for (const s of [-1, 1]) { g.ball([hc[0] + .005, hc[1] - .01, s * .092], [.03, .036, .014], B.head, skin, { seg: 6, rows: 5, rough: .6 });
    g.ball([hc[0] + .082, hc[1] + .013, s * .035], [.012, .012, .016], B.head, '#e6ded2', { seg: 8, rows: 6, rough: .25 });
    g.ball([hc[0] + .091, hc[1] + .012, s * .034], [.006, .0085, .0085], B.head, iris, { seg: 7, rows: 5, rough: .15, colf: x => x > .55 ? '#0c0806' : iris });
    g.ball([hc[0] + .085, hc[1] + .021, s * .035], [.0125, .0062, .0178], B.head, shadeHex(skin, .82), { seg: 8, rows: 5, rough: .6 });
    g.loft([[.087, .031, .017, .0062], [.091, .039, .035, .0058], [.084, .034, .056, .0035]].map(([x, y, z, r]) => ({ p: [hc[0] + x, hc[1] + y, s * z], r: [r * .7, r], b: [B.head] })), 6, { color: shadeHex(hair, .9), side: [0, 1, 0], rough: .7, weave: .3 }); }
  g.loft([{ p: [hc[0] + .094, hc[1] + .016, 0], r: [.0075, .0085], b: [B.head] }, { p: [hc[0] + .111, hc[1] - .010, 0], r: [.009, .0095], b: [B.head] }, { p: [hc[0] + .122, hc[1] - .033, 0], r: [.0125, .012], b: [B.head] }], 8, { color: skin, side: [1, 0, 0], rough: .55, weave: 0 });
  g.ball([hc[0] + .108, hc[1] - .039, 0], [.012, .009, .019], B.head, shadeHex(skin, .96), { seg: 8, rows: 5, rough: .55 });
  g.ball([hc[0] + .089, hc[1] - .058, 0], [.0075, .0045, .021], B.head, lip, { seg: 8, rows: 4, rough: .45 }); g.ball([hc[0] + .087, hc[1] - .066, 0], [.008, .0055, .018], B.head, shadeHex(lip, 1.12), { seg: 8, rows: 4, rough: .4 });
  const style = keeper ? 6 : Math.floor(R() * 6), n = (x, y, z, k) => fbm(x * k + 20 + p.id, (y + z * 1.7) * k + 20, 3);
  const capF = (amp, front) => (x, y, z) => { const inFront = x > front && y < .42 - Math.abs(z) * .25; if (inFront || y < -.55) return .86; return 1.07 + amp * (n(x, y, z, 5) - .2); };
  if (style === 6) { // keeper's padded leather cap
    g.ball([hc[0] - .008, hc[1] + .014, 0], [.122, .132, .108], B.head, leather, { seg: 16, rows: 10, rough: .5, f: (x, y, z) => (x > .25 && y < .42) || y < -.45 ? .72 : 1 + (Math.abs(z) < .16 && y > 0 ? .07 : 0) }); for (const s of [-1, 1]) g.ball([hc[0] - .005, hc[1] - .045, s * .098], [.05, .06, .02], B.head, shadeHex(leather, .8), { seg: 8, rows: 6, rough: .5 }); }
  else { g.ball([hc[0] - .012, hc[1] + .012, 0], [.110, .130, .095], B.head, hair, { seg: 18, rows: 12, rough: .55, weave: .3, f: capF(style === 4 ? .62 : style === 5 ? .04 : style === 0 ? .42 : .14, .25) });
    const tail = (pts, rs) => g.loft(pts.map((q, i) => ({ p: [hc[0] + q[0], hc[1] + q[1], q[2] || 0], r: rs[i], b: [B.head] })), 8, { color: hair, rough: .55, weave: .3 });
    if (style === 1) tail([[-.09, .07], [-.15, .085], [-.23, .06], [-.33, -.02], [-.40, -.12]], [.03, .035, .05, .04, .006]); if (style === 2) tail([[-.10, -.03], [-.15, -.05], [-.20, -.08], [-.25, -.12], [-.30, -.17], [-.35, -.23], [-.39, -.30], [-.42, -.36]], [.035, .042, .032, .042, .03, .036, .024, .006]); if (style === 3) g.ball([hc[0] - .105, hc[1] + .085, 0], [.052, .052, .052], B.head, hair, { seg: 10, rows: 8, f: (x, y, z) => 1 + .2 * n(x, y, z, 4) }); }
  if (style !== 6) { const fl = style === 5 ? .55 : 1, pts = []; for (let k = -4; k <= 4; k++) { const z = k * .016, u = (z / .064) ** 2, yy = .089 - u * .03 + (style === 4 ? .006 * Math.sin(k * 2.1) : 0); pts.push({ p: [hc[0] + .104 * Math.sqrt(Math.max(.03, 1 - (yy / .124) ** 2 - (z / .089) ** 2)) - .004, hc[1] + yy, z], r: [.011 * fl, .019 * fl * (1 - u * .4)], b: [B.head] }); }
    g.loft(pts, 8, { color: hair, side: [1, 0, 0], rough: .55, weave: .3, shape: (i, a) => 1 + .18 * Math.sin(a * 2 + i * 1.7) });  }
  if (goggles) { g.loft([-2.15, -1.6, -1, -.45, 0, .45, 1, 1.6, 2.15].map(a => ({ p: [hc[0] - Math.cos(a) * .121, hc[1] + .07 - Math.cos(a) * .028, Math.sin(a) * .112], r: [.012, .005], b: [B.head] })), 6, { color: '#2a1c14', side: [0, 1, 0], rough: .6, weave: 0 });
    for (const s of [-1, 1]) g.ball([hc[0] + .056, hc[1] + .108, s * .034], [.024, .016, .025], B.head, '#b98a3a', { seg: 10, rows: 7, rough: .25, colf: (x, y) => y > .55 ? '#1e3038' : '#8a6428' }); }
  if (seeker) { g.loft([-1.75, -1.2, -.6, 0, .6, 1.2, 1.75].map(a => ({ p: [hc[0] + Math.cos(a) * -.120, hc[1] + .052, Math.sin(a) * .108], r: [.011, .005], b: [B.head] })), 6, { color: '#2a1c14', side: [0, 1, 0], rough: .6, weave: 0 }); for (const s of [-1, 1]) g.ball([hc[0] + .086, hc[1] + .074, s * .036], [.020, .026, .031], B.head, '#b98a3a', { seg: 10, rows: 8, rough: .25, colf: x => x > .6 ? '#22343c' : '#8a6428' }); }
  // arms
  for (const [s, sh, el, ha, bu, bf, bh] of [[-1, j.shL, j.elL, j.haL, B.uL, B.fL, B.hL], [1, j.shR, j.elR, j.haR, B.uR, B.fR, B.hR]]) {
    const inn = [lerp(sh.x, j.C.x, .5), lerp(sh.y, j.C.y, .35), sh.z * .55]; const d2 = t => mix(el, ha, t), rolled = beater;
    g.loft([{ p: inn, r: .10, b: [B.chest] }, { p: [sh.x, sh.y, sh.z * .92], r: [.103 * bulk, .098 * bulk], b: [B.chest, bu, .5] }, { p: mix(sh, el, .3), r: .085 * bulk, b: [bu] }, { p: mix(sh, el, .75), r: .078 * bulk, b: [bu] }, ...(rolled ? [{ p: mix(sh, el, .86), r: .084 * bulk, b: [bu], c: sec }, { p: mix(sh, el, .92), r: .07, b: [bu], c: sec }] : [{ p: A(el), r: .078, b: [bu, bf, .5] }, { p: d2(.22), r: .080, b: [bf] }, { p: d2(.27), r: .092, b: [bf], c: sec }, { p: d2(.31), r: .088, b: [bf], c: sec }, { p: d2(.30), r: .05, b: [bf], c: dark }])], 12, { color: prim, side: [0, .3, 1] });
    if (rolled) g.loft([{ p: mix(sh, el, .85), r: .058, b: [bu] }, { p: A(el), r: .056, b: [bu, bf, .5] }, { p: d2(.35), r: .054, b: [bf] }], 10, { color: skin, rough: .6, weave: 0 });
    g.loft([{ p: d2(.26), r: .050, b: [bf] }, { p: d2(.32), r: .064, b: [bf] }, { p: d2(.48), r: .062, b: [bf] }, { p: d2(.5), r: .066, b: [bf], c: shadeHex(leather, .6) }, { p: d2(.54), r: .06, b: [bf] }, { p: d2(.74), r: .054, b: [bf] }, { p: d2(.76), r: .058, b: [bf], c: shadeHex(leather, .6) }, { p: d2(.84), r: .052, b: [bf] }], 10, { color: leather, rough: .5, weave: .15 });
    const dh = new V3().subVectors(ha, el).normalize(); g.loft([{ p: d2(.8), r: .038, b: [bf] }, { p: d2(.92), r: [.04, .034], b: [bf, bh, .6] }, { p: A(ha), r: [.05, .042], b: [bh] }, { p: [ha.x + dh.x * .06, ha.y + dh.y * .06, ha.z], r: [.048, .046], b: [bh] }, { p: [ha.x + dh.x * .095, ha.y + dh.y * .095, ha.z], r: [.03, .03], b: [bh] }], 9, { color: '#33221a', rough: .6, weave: .1 });
    if (keeper) g.ball([sh.x, sh.y + .05, sh.z * 1.06], [.115, .085, .115], B.chest, leather, { seg: 12, rows: 8, rough: .5, weave: .2, f: (x, y) => 1 + .06 * (Math.round(y * 4) % 2) });
    if (keeper || seeker) g.ball(A(ha), keeper ? [.075, .062, .062] : [.045, .04, .045], bh, keeper ? shadeHex(leather, 1.2) : '#33221a', { seg: 9, rows: 7, rough: .55 });
  }
  if (keeper) g.loft([{ p: mix(j.S, j.C, .1), r: [.19, .15], b: [B.spine] }, { p: mix(j.S, j.C, .6), r: [.225, .168], b: [B.spine, B.chest, .5] }, { p: mix(j.C, j.N, .2), r: [.238, .165], b: [B.chest] }, { p: mix(j.C, j.N, .55), r: [.20, .14], b: [B.chest] }], 16, { color: leather, rough: .55, weave: .2, cap: false, shape: (i, a) => 1 + .02 * Math.sin(a * 16) });
  // legs
  for (const [hp, kn, an, to, bt, bs, bft] of [[j.hipL, j.knL, j.anL, j.toL, B.tL, B.sL, B.ftL], [j.hipR, j.knR, j.anR, j.toR, B.tR, B.sR, B.ftR]]) {
    g.loft([{ p: A(hp), r: .108 * bulk, b: [B.hips, bt, .5] }, { p: mix(hp, kn, .35), r: .097 * bulk, b: [bt] }, { p: mix(hp, kn, .75), r: .076, b: [bt] }, { p: A(kn), r: .074, b: [bt, bs, .5] }, { p: mix(kn, an, .25), r: .07, b: [bs] }], 12, { color: breech, side: [0, .2, 1] });
    g.ball([kn.x + .018, kn.y - .012, kn.z], [.054, .066, .060], bs, leather, { seg: 10, rows: 7, rough: .5 });
    g.loft([{ p: mix(kn, an, .16), r: .079, b: [bs], c: leather }, { p: mix(kn, an, .22), r: .083, b: [bs], c: leather }, { p: mix(kn, an, .24), r: .076, b: [bs] }, { p: mix(kn, an, .5), r: .073, b: [bs] }, { p: mix(kn, an, .85), r: .055, b: [bs, bft, .2] }, { p: A(an), r: [.055, .062], b: [bs, bft, .6] }, { p: mix(an, to, .4), r: [.052, .05], b: [bft] }, { p: mix(an, to, .85), r: [.05, .04], b: [bft] }, { p: mix(an, to, 1.08), r: [.03, .022], b: [bft] }], 12, { color: boot, rough: .42, weave: .1 });
    g.ball([an.x + .035, an.y - .03, an.z], [.05, .03, .042], bft, '#120c09', { seg: 8, rows: 5, rough: .5 });
  }
  // broom
  const wood = WOODS[Math.floor(R() * WOODS.length)], bb = [B.broom], hx = [1.28, 1.26, 1.1, .85, .6, .3, 0, -.3, -.5, -.6];
  g.loft(hx.map((x, i) => ({ p: [x, broomY(x), Math.sin(x * 7) * .006], r: [.004, .024, .027, .024, .026, .025, .028, .030, .032, .036][i], b: bb })).reverse(), 10, { color: wood, rough: .34, weave: 0 });
  g.loft([{ p: [.24, broomY(.24), 0], r: .031, b: bb }, { p: [.34, broomY(.34), 0], r: .033, b: bb }, { p: [.66, broomY(.66), 0], r: .031, b: bb }, { p: [.72, broomY(.72), 0], r: .028, b: bb }], 10, { color: '#2c1c12', rough: .6, weave: .8 });
  for (const [x, r] of [[-.50, .046], [-.585, .054], [-.67, .068]]) g.loft([{ p: [x + .016, BY, 0], r: r * .8, b: bb }, { p: [x + .012, BY, 0], r, b: bb }, { p: [x - .012, BY, 0], r, b: bb }, { p: [x - .016, BY, 0], r: r * .8, b: bb }], 12, { color: metal, rough: .3, weave: 0 });
  g.loft([[-.55, .035], [-.70, .062], [-.86, .115], [-1.02, .135], [-1.22, .118], [-1.4, .06], [-1.46, .01]].map(([x, r]) => ({ p: [x, BY - (x + .55) * -.0, 0], r, b: bb })), 12, { color: '#4a3016', rough: .95, weave: 1, shape: (i, a) => 1 + .10 * Math.sin(a * 9 + i) });
  for (let k = 0; k < 64; k++) { const a = k / 64 * 2 * PI * 5.0 + R() * .3, r = .06 + R() * .085, L = .55 + R() * .42, sp = 1 + R() * .5; const y0 = Math.cos(a), z0 = Math.sin(a), tone = ['#7a5526', '#5c3d1a', '#946a34', '#6b4820'][k % 4]; g.loft([{ p: [-.64, BY + y0 * .05, z0 * .05], r: .012, b: bb }, { p: [-.64 - L * .45, BY + y0 * r * sp, z0 * r * sp], r: .011, b: bb }, { p: [-.64 - L * .8, BY + y0 * r * .95 * sp, z0 * r * .95 * sp], r: .009, b: bb }, { p: [-.64 - L, BY + y0 * r * .62 * sp + (R() - .5) * .04, z0 * r * .62 * sp], r: .002, b: bb }], 3, { color: tone, rough: .9, weave: 0, cap: false }); }
  for (const s of [-1, 1]) { g.loft([{ p: [-.34, BY, s * .02], r: .012, b: bb }, { p: [-.38, BY - .18, s * .12], r: .01, b: bb }, { p: [-.43, -.47, s * .15], r: .01, b: bb }], 6, { color: metal, rough: .35, weave: 0 }); g.loft([{ p: [-.43, -.475, s * .08], r: .014, b: bb }, { p: [-.43, -.475, s * .22], r: .014, b: bb }], 6, { color: metal, rough: .35, weave: 0, side: [1, 0, 0] }); }
  if (beater) { const o = j.haR, d = j.bat, at = k => [o.x + d.x * k, o.y + d.y * k, o.z + d.z * k]; g.loft([[-.14, .022], [-.12, .032], [-.09, .02], [.06, .021], [.07, .027], [.3, .042], [.52, .056], [.60, .056], [.63, .03]].map(([k, r], i) => ({ p: at(k), r, b: [B.tool], c: i < 4 ? '#2c1c12' : i === 7 ? '#7a5a34' : '#9a7446' })), 10, { rough: .5, weave: 0 }); }
  return g.build();
}

// ---------- capes: 14 cloth grids in one mesh
const CM = 9, CK = 12, CN = CM * CK, CAPE_L = 1.28;
function capeAtlas(players, teams) { return canvasTex(1792, 1024, x => { players.forEach((p, i) => { const T = TEAMS[teams[p.team]], X = (i % 7) * 256, Y = Math.floor(i / 7) * 512, keeper = p.role === 'keeper', seeker = p.role === 'seeker'; x.save(); x.beginPath(); x.rect(X, Y, 256, 512); x.clip(); x.fillStyle = keeper ? T.secondary : T.primary; x.fillRect(X, Y, 256, 512);
    const ink = keeper ? T.primary : T.secondary, g = x.createLinearGradient(X, 0, X + 256, 0); for (let k = 0; k <= 8; k++) g.addColorStop(k / 8, k % 2 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.05)'); x.fillStyle = g; x.fillRect(X, Y, 256, 512);
    x.fillStyle = ink; x.fillRect(X, Y + 470, 256, 30); x.fillRect(X, Y + 452, 256, 6); x.fillRect(X, Y, 12, 512); x.fillRect(X + 244, Y, 12, 512); if (seeker) { x.fillRect(X + 100, Y, 56, 130); x.beginPath(); x.moveTo(X + 100, Y + 130); x.lineTo(X + 156, Y + 130); x.lineTo(X + 128, Y + 160); x.fill(); }
    x.font = '700 168px "Superclarendon","Rockwell","Clarendon","Georgia",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.35)'; x.strokeText(String(p.num ?? i % 7 + 1), X + 128, Y + 252); x.fillStyle = ink; x.fillText(String(p.num ?? i % 7 + 1), X + 128, Y + 252);
    drawAnimal(x, teams[p.team], X + 128, Y + 392, 38, ink, keeper ? T.secondary : T.primary); x.restore(); }); }); }

// Backlit riders: when the camera looks into the low sun, a camera-side fill (the sunlit pitch and sky bouncing back) and a
// golden rim on the silhouette keep the rider readable without lifting anything else in the frame. uFill 0..1.35 from index.js.
const RIDER_FILL = (fk, rk) => `{ vec3 vd=normalize(vViewPosition), sv=normalize((viewMatrix*vec4(uSun,0.0)).xyz); float nd=max(dot(normal,vd),0.0), bk=max(-dot(sv,vd),0.0);
 float ups=normal.y*.5+.5; vec3 fc=mix(vec3(.62,.50,.38),vec3(.58,.62,.74),ups);
 reflectedLight.indirectDiffuse+=diffuseColor.rgb*fc*uFill*(.20+.55*nd)*${fk.toFixed(2)};
 float rim=pow(1.0-nd,4.0)*bk*bk; reflectedLight.indirectDiffuse+=uSunCol*rim*(.05+uFill*.22)*(diffuseColor.rgb*1.6+.05)*${rk.toFixed(2)}; }`;
export function buildRiders(scene) {
  const grp = new THREE.Group(); scene.add(grp);
  const bodyMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: tex('poly_wool_herringbone_nor_gl'), normalScale: new THREE.Vector2(1.1, 1.1), roughness: .8, envMapIntensity: 1.7 }), { vPars: 'attribute vec2 aMat; varying vec2 vMt;', vBegin: 'vMt=aMat;', fPars: 'varying vec2 vMt; uniform float uFill;', fRough: 'roughnessFactor=vMt.x;', fNormal: '{ vec3 wr=texture2D(normalMap,vNormalMapUv*.085).xyz*2.-1.; vec3 wr2=texture2D(normalMap,vNormalMapUv.yx*.21+.3).xyz*2.-1.; normal=normalize(mix(nonPerturbedNormal,normalize(normal+tbn*vec3(wr.xy*1.5+wr2.xy*.8,0.)),vMt.y)); }',
    fLight: `{ float nv=1.-abs(dot(normal,normalize(vViewPosition))); reflectedLight.indirectDiffuse+=diffuseColor.rgb*nv*nv*nv*.45*(.25+vMt.y); }` + RIDER_FILL(1, 1) });
  const capeMat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .82, normalMap: tex('poly_wool_herringbone_nor_gl'), normalScale: new THREE.Vector2(.55, .55), envMapIntensity: 1.7 }), { vPars: 'attribute vec3 aLin; varying vec3 vLin;', vBegin: 'vLin=aLin; vNormalMapUv=uv*vec2(7.*9.,2.*16.);', fPars: 'varying vec3 vLin; uniform float uFill;', fColor: 'if(!gl_FrontFacing) diffuseColor.rgb=vLin;', fLight: CLOTH_LIGHT + RIDER_FILL(1, 1) });
  let R = [], cape = null, atlas = null;
  const vv = new V3(), vq = new THREE.Quaternion(), wind = new V3(), grav = new V3(), tmp = new V3(), ax = new V3();

  function dispose() { R.forEach(r => { grp.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.skeleton.dispose(); }); R = []; if (cape) { grp.remove(cape); cape.geometry.dispose(); atlas.dispose(); cape = null; } }
  function set(match) { dispose(); if (!match) return; const st = match.state, rr = rng((st.opts?.seed || 1) * 77 + 5);
    R = st.players.map(p => { const geo = buildRider(p, st.teams[p.team], rr); const mesh = new THREE.SkinnedMesh(geo, bodyMat); const bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
      const sk = new THREE.Skeleton(bones, RESTI); mesh.bindMode = THREE.DetachedBindMode; mesh.bind(sk, new THREE.Matrix4()); mesh.boundingSphere = new THREE.Sphere(new V3(), 2.4); mesh.castShadow = mesh.receiveShadow = true; mesh.rotation.order = 'YZX'; const sc = 1.16 * (p.role === 'beater' ? 1.06 : p.role === 'seeker' ? .94 : p.role === 'keeper' ? 1.05 : 1); mesh.scale.setScalar(sc); grp.add(mesh);
      return { id: p.id, role: p.role, mesh, bones, mats: bones.map(b => b.matrixWorld), j: J(), P: basePose(), ph: rr() * 10, pos: new V3(), q: new THREE.Quaternion(), pq: null, yaw: 0, yr: 0, sc, stT: 0, hand: new V3(), handL: new V3(), cp: new Float32Array(CN * 3), co: new Float32Array(CN * 3), init: false, capeL: p.role === 'seeker' ? .82 : p.role === 'keeper' ? .7 : 1 }; });
    atlas = capeAtlas(st.players, st.teams); capeMat.map = atlas; capeMat.needsUpdate = true;
    const n = R.length * CN, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const uv = [], lin = [], idx = [], c = new THREE.Color(); R.forEach((r, i) => { const T = TEAMS[st.teams[st.players[i].team]]; c.set(T.primary).multiplyScalar(.55).lerp(new THREE.Color(T.secondary).multiplyScalar(.6), .28); for (let k = 0; k < CK; k++) for (let m = 0; m < CM; m++) { uv.push(((i % 7) + m / (CM - 1) * .99 + .005) / 7, 1 - (Math.floor(i / 7) + k / (CK - 1) * .99 + .005) / 2); lin.push(c.r, c.g, c.b); if (k < CK - 1 && m < CM - 1) { const a = i * CN + k * CM + m; idx.push(a, a + CM, a + 1, a + 1, a + CM, a + CM + 1); } } });
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLin', new THREE.Float32BufferAttribute(lin, 3)); g.setIndex(idx); cape = new THREE.Mesh(g, capeMat); cape.frustumCulled = false; cape.castShadow = cape.receiveShadow = true; grp.add(cape); }

  // ---- pose targets
  const K = new V3(), K2 = new V3(), want = new V3();
  function pose(r, p, st, dt, time) {
    const P = r.P, sp = clamp(p.speed / 42), t = time + r.ph, an = p.anim, at = p.animT || 0; const k = 1 - Math.exp(-dt * 9), kf = 1 - Math.exp(-dt * 20); const ss = Math.sin;
    const dy = Math.atan2(ss(p.yaw - r.yaw), Math.cos(p.yaw - r.yaw)); r.yaw = p.yaw; r.yr = lerp(r.yr, dt > 0 ? clamp(dy / dt / 1.6, -1, 1) : 0, k); const turn = clamp(ss(p.roll) * .8 + r.yr * .5, -1, 1);
    let th = .84 + .40 * sp + (p.boosting ? .16 : 0) - (p.braking ? .42 : 0) + ss(t * 1.7) * .02, twist = 0, legs = p.braking ? .75 : 0, dangle = 0, hp = .30 * 0, hy = turn * .35, hr = -clamp(p.roll, -1.2, 1.2) * .45, shr = 0, wob = ss(t * 2.3) * .015, hk = k;
    K.copy(GRIP_R); K2.copy(GRIP_L); let bt = want.set(.25, .95, .35); const beater = r.role === 'beater';
    if (beater) { K.set(.40, .16 + ss(t * 2) * .02, .40); bt.set(.15, .95, .28); }
    if (p.hasQuaffle) { K.set(.30, .15, .33); }
    const ease = (a, b) => sstep(a, b, at);
    if (an === 'throw') { const u = ease(0, .13), w = ease(.12, .30), o = ease(.38, .62); K.set(lerp(lerp(-.15, .0, u * .0), .85, w), lerp(.75, .55, w), lerp(.48, .12, w)); if (o > 0) K.lerp(GRIP_R, o); twist = lerp(-.7 * u, .6, w) * (1 - o); hk = kf * 1.2; th += .1 * w; }
    else if (an === 'catch') { const o = ease(.22, .5); K.set(.70, .42, .20).lerp(p.hasQuaffle ? t3.set(.30, .15, .33) : GRIP_R, o); K2.set(.70, .40, -.16).lerp(GRIP_L, o); hk = kf; }
    else if (an === 'tackle') { const w = ease(0, .14), o = ease(.3, .55); K.set(.55, .30, .62).lerp(GRIP_R, o); twist = .5 * w * (1 - o); th += .15; hk = kf; }
    else if (an === 'swing') { const u = ease(0, .10), w = ease(.10, .26), o = ease(.36, .6); const a = lerp(2.5, -.9, w); K.set(.28 + Math.cos(a) * .42, .48 + .12 * ss(a), .10 + ss(a) * .50); bt.set(Math.cos(a), .45 * (1 - w) + .1, ss(a)); if (o > 0) { const bo = Math.sin(o * PI); K.lerp(t3.set(.40, .16, .40), o); K.x += .22 * bo; bt.set(lerp(bt.x, .15, o) + .9 * bo, lerp(bt.y, .95, o), lerp(bt.z, .28, o)); } twist = lerp(-.9 * u, .9, w) * (1 - o); hk = kf * 1.3; }
    else if (an === 'reach') { K.set(.98, .34 + ss(t * 9) * .02, .12); th += .26; twist = .55; hk = kf; }
    else if (an === 'stunned') { th = 1.35 + ss(t * 6) * .1; K.set(.35, -.38, .34); K2.set(.48, -.12, -.06); dangle = .8; hp = -.6; wob = ss(t * 9) * .25; hr = ss(t * 5) * .4; }
    else if (an === 'celebrate') { th = .50 + ss(t * 7) * .06; K.set(.02, 1.18 + ss(t * 11) * .10, .30); shr = .03; hp = .25; bt.set(.1, 1, .2); hk = kf; }
    // heads follow the ball
    if (an !== 'stunned' && !p.human) { const q = r.role === 'seeker' && st.snitch?.active ? st.snitch.pos : st.quaffle.pos; const dx = q.x - p.pos.x, dz = q.z - p.pos.z; let a = Math.atan2(dz, dx) - p.yaw; a = Math.atan2(ss(a), Math.cos(a)); hy = clamp(a, -1.1, 1.1) * .8; hp = clamp(Math.atan2(q.y - p.pos.y, Math.hypot(dx, dz)), -.6, .7) * .6; }
    P.th = lerp(P.th, th, k); P.turn = lerp(P.turn, turn, k); P.twist = lerp(P.twist, twist, hk > k ? kf : k); P.legs = lerp(P.legs, legs, k * .7); P.dangle = lerp(P.dangle, dangle, k); P.shrug = lerp(P.shrug, shr, k); P.bob = ss(t * 2.1) * .012; P.hipX = lerp(P.hipX, p.braking ? -.06 : 0, k); P.kick = ss(t * 1.3) * .5; P.wob = lerp(P.wob, wob, kf);
    P.hYaw = lerp(P.hYaw, hy, k * .7); P.hPitch = lerp(P.hPitch, hp + (P.th - 1) * .1, k * .7); P.hRoll = lerp(P.hRoll, hr, k); P.haR.lerp(K, Math.min(1, hk)); P.haL.lerp(K2, Math.min(1, hk)); P.bat.lerp(bt.normalize(), kf).normalize();
  }

  // ---- cloth, simulated in rider space so speed never tears it
  const shP = [], pin = new V3();
  function cloth(r, p, dt, time, w) {
    const cp = r.cp, co = r.co, L = CAPE_L * r.capeL, rl = L / (CK - 1); const sp = p.speed; const M = r.mats[B.chest];
    // pinned row across the back of the shoulders, in chest-bone space (Y up the spine, X = out of the chest, Z right)
    const inv = vq.copy(r.q).invert(); grav.set(0, -9.8, 0).applyQuaternion(inv); wind.set(p.vel.x, p.vel.y, p.vel.z).applyQuaternion(inv).multiplyScalar(-1);
    if (wind.x > -4) wind.x = -4; if (r.init && Math.hypot(r.pos.x - (r.lx ?? r.pos.x), r.pos.z - (r.lz ?? r.pos.z)) > 4) r.init = false; r.lx = r.pos.x; r.lz = r.pos.z; let dq = null; if (r.pq) { r.pq.premultiply(inv); dq = r.pq; } // how last frame's frame looks from this one
    const gust = .6 + .4 * Math.sin(time * 1.3 + r.ph); const f = Math.min(dt, 1 / 30), f2 = f * f, damp = Math.pow(.90, f * 60), amp = 4 + Math.min(sp, 46) * .62;
    for (let m = 0; m < CM; m++) { const a = (m / (CM - 1) - .5) * 2, ang = a * 1.35; pin.set(-.150 * Math.cos(ang) - .015, .075 - .03 * Math.abs(a), .215 * Math.sin(ang)).applyMatrix4(M); const i = m * 3; cp[i] = co[i] = pin.x; cp[i + 1] = co[i + 1] = pin.y; cp[i + 2] = co[i + 2] = pin.z; }
    if (!r.init) { for (let k = 1; k < CK; k++) for (let m = 0; m < CM; m++) { const i = (k * CM + m) * 3, a = (m / (CM - 1) - .5) * 2; cp[i] = co[i] = cp[m * 3] - rl * k * .95; cp[i + 1] = co[i + 1] = cp[m * 3 + 1] - .1 * k / CK; cp[i + 2] = co[i + 2] = a * (.21 + .26 * k / CK); } r.init = true; }
    for (let k = 1; k < CK; k++) { const kk = k / (CK - 1); for (let m = 0; m < CM; m++) { const i = (k * CM + m) * 3; let x = cp[i], y = cp[i + 1], z = cp[i + 2];
      if (dq) { tmp.set(x, y, z).applyQuaternion(dq); const lag = (Math.abs(dq.w) < .985 ? 0 : .55) * kk; const ox = (tmp.x - x) * lag, oy = (tmp.y - y) * lag, oz = (tmp.z - z) * lag; x += ox; y += oy; z += oz; co[i] += ox; co[i + 1] += oy; co[i + 2] += oz; }
      const a = (m / (CM - 1) - .5) * 2, wave = Math.sin(time * (9 + sp * .16) - k * .95 + a * 1.4 + r.ph) + .28 * Math.sin(time * (14 + sp * .15) - k * 1.25 - a * 1.6 + r.ph * 2);
      const vx = (x - co[i]) * damp, vy = (y - co[i + 1]) * damp, vz = (z - co[i + 2]) * damp; co[i] = x; co[i + 1] = y; co[i + 2] = z;
      x += vx + (grav.x + wind.x * 2.3 * gust) * f2; y += vy + (grav.y + wind.y * 1.2 + 5.5 + wave * amp * (.35 + .65 * kk)) * f2; z += vz + (grav.z + wind.z * 1.4 + a * 5 + Math.sin(time * 6 - k * .7 + r.ph) * amp * .30 * kk) * f2; cp[i] = x; cp[i + 1] = y; cp[i + 2] = z; } }
    const con = (a, b, d, wa, stiff) => { a *= 3; b *= 3; const dx = cp[b] - cp[a], dy = cp[b + 1] - cp[a + 1], dz = cp[b + 2] - cp[a + 2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, q = (l - d) / l * stiff; const qa = q * wa, qb = q * (1 - wa); cp[a] += dx * qa; cp[a + 1] += dy * qa; cp[a + 2] += dz * qa; cp[b] -= dx * qb; cp[b + 1] -= dy * qb; cp[b + 2] -= dz * qb; };
    const H = r.j.H, N = r.j.N, bx0 = N.x - H.x, by0 = N.y - H.y, bl = bx0 * bx0 + by0 * by0;
    for (let it = 0; it < 3; it++) { for (let k = 1; k < CK; k++) { const wd = lerp(.40, .92, Math.pow(k / (CK - 1), .8)) / (CM - 1); for (let m = 0; m < CM; m++) { const a = k * CM + m, mid = 1 + .07 * (1 - Math.abs(m / (CM - 1) - .5) * 2); con(a - CM, a, rl * mid, k === 1 ? 0 : .35, 1); if (m) con(a - 1, a, wd, .5, .8); if (m > 1) con(a - 2, a, wd * 2, .5, .35); if (k > 1) con(a - 2 * CM, a, rl * 2 * mid, k === 2 ? 0 : .4, .18); } }
      for (let k = 1; k < CK; k++) for (let m = 0; m < CM; m++) { const i = (k * CM + m) * 3, x = cp[i], y = cp[i + 1], z = cp[i + 2]; // torso capsule then broom tail
        const s = clamp(((x - H.x) * bx0 + (y - H.y) * by0) / bl), px = H.x + bx0 * s, py = H.y + by0 * s, rx = x - px, ry = y - py, zz = z * .78, d = Math.sqrt(rx * rx + ry * ry + zz * zz), rad = .175; if (d < rad && d > 1e-4) { const q = rad / d; cp[i] = px + rx * q; cp[i + 1] = py + ry * q; cp[i + 2] = z * q; }
        if (x < -.1 && Math.abs(z) < .22) { const fl = .06 - .2 * Math.max(0, -x - .5); if (cp[i + 1] < fl) cp[i + 1] = fl; } } }
    // to world, with normals from the grid
    const P = cape.geometry.attributes.position.array, Nn = cape.geometry.attributes.normal.array, o = w * CN * 3, q = r.q, qx = q.x, qy = q.y, qz = q.z, qw = q.w, sc = r.sc;
    const rot = (x, y, z, A2, i, px, py, pz) => { const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z; A2[i] = ix * qw + iw * -qx + iy * -qz - iz * -qy + px; A2[i + 1] = iy * qw + iw * -qy + iz * -qx - ix * -qz + py; A2[i + 2] = iz * qw + iw * -qz + ix * -qy - iy * -qx + pz; };
    for (let k = 0; k < CK; k++) for (let m = 0; m < CM; m++) { const i = (k * CM + m) * 3; rot(cp[i] * sc, cp[i + 1] * sc, cp[i + 2] * sc, P, o + i, r.pos.x, r.pos.y, r.pos.z);
      const u0 = (k * CM + Math.max(0, m - 1)) * 3, u1 = (k * CM + Math.min(CM - 1, m + 1)) * 3, v0 = (Math.max(0, k - 1) * CM + m) * 3, v1 = (Math.min(CK - 1, k + 1) * CM + m) * 3; const ax1 = cp[u1] - cp[u0], ay = cp[u1 + 1] - cp[u0 + 1], az = cp[u1 + 2] - cp[u0 + 2], bx1 = cp[v1] - cp[v0], by1 = cp[v1 + 1] - cp[v0 + 1], bz1 = cp[v1 + 2] - cp[v0 + 2]; let nx = by1 * az - bz1 * ay, ny = bz1 * ax1 - bx1 * az, nz = bx1 * ay - by1 * ax1; const l = Math.hypot(nx, ny, nz) || 1; rot(nx / l, ny / l, nz / l, Nn, o + i, 0, 0, 0); }
  }

  return { set, get list() { return R; },
    update(st, alpha, dt, time) { if (!R.length) return; st.players.forEach((p, i) => { const r = R[i]; if (!r) return; const hid = !!p.hidden; if (r.mesh.visible === hid) { r.mesh.visible = !hid; if (hid) { cape.geometry.attributes.position.array.fill(0, i * CN * 3, (i + 1) * CN * 3); r.init = false; r.pq = null; } } if (hid) { r.pos.set(p.pos.x, p.pos.y, p.pos.z); return; } r.pos.set(lerp(p.prev.x, p.pos.x, alpha), lerp(p.prev.y, p.pos.y, alpha), lerp(p.prev.z, p.pos.z, alpha));
        pose(r, p, st, dt, time); solve(r.j, r.P); boneMats(r.j, r.mats);
        const m = r.mesh; m.position.copy(r.pos); m.rotation.set(p.roll + (p.anim === 'stunned' ? Math.sin(time * 7) * .25 : 0), -p.yaw, p.pitch); m.updateMatrix(); r.pq = r.init ? r.q.clone() : null; r.q.copy(m.quaternion);
        r.hand.copy(r.j.haR).applyMatrix4(m.matrix); r.handL.copy(r.j.haL).applyMatrix4(m.matrix);
        if (dt > 0) cloth(r, p, dt, time, i); });
      const g = cape.geometry; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; } };
}
