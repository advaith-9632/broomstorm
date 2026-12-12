// House art: our own heraldic animals and the cloth atlas, all drawn in canvas.
import { THREE, canvasTex, rng } from './core.js';
import { TEAMS } from '../config.js';
export const HOUSES = ['emberfell', 'mosswood', 'stormhaven', 'hollowbrook'];
const poly = (x, pts) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); };
// unit space: centre 0,0; radius about 1; y down
// mirror a right-half outline (top centre to bottom centre) into a closed symmetric path
const sym = (x, half) => poly(x, [...half, ...half.slice(1, -1).reverse().map(([a, b]) => [-a, b])]);
// a tapering stroke along a polyline, filled, ending in a point
const taper = (x, P, w) => { const L = [], R = []; P.forEach((p, i) => { const q = P[Math.min(i + 1, P.length - 1)], o = P[Math.max(i - 1, 0)], dx = q[0] - o[0], dy = q[1] - o[1], d = Math.hypot(dx, dy) || 1, h = w * (1 - i / (P.length - 1)) / 2; L.push([p[0] - dy / d * h, p[1] + dx / d * h]); R.push([p[0] + dy / d * h, p[1] - dx / d * h]); }); poly(x, [...L, ...R.reverse()]); x.fill(); };
const quad = (a, c, b, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
const ANIMAL = {
  fox(x, fg, bg) { x.fillStyle = fg; sym(x, [[0, -.36], [.2, -.44], [.58, -.94], [.7, -.3], [.96, -.02], [.72, .1], [.84, .3], [.36, .36], [.12, .72], [0, .8]]); x.fill();
    x.fillStyle = bg; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); poly(x, [[.3, -.44], [.54, -.78], [.6, -.38]]); x.fill(); poly(x, [[.12, -.08], [.42, -.2], [.36, -.04]]); x.fill(); x.lineWidth = .05; x.strokeStyle = bg; x.beginPath(); x.moveTo(.6, .16); x.quadraticCurveTo(.3, .22, .12, .54); x.stroke(); x.restore(); }
    x.fillStyle = fg; x.beginPath(); x.ellipse(0, .72, .1, .08, 0, 0, 7); x.fill(); },
  wolf(x, fg, bg) { x.save(); x.translate(.08, .06); x.fillStyle = fg; poly(x, [[-.88, -.54], [-.82, -.64], [-.5, -.58], [-.3, -.52], [-.16, -.62], [-.08, -.66], [.08, -1.02], [.3, -.62], [.42, -.46], [.5, -.2], [.56, .1], [.68, .52], [.5, .5], [.42, .72], [.28, .54], [.14, .74], [0, .54], [-.14, .62], [-.12, .42], [-.3, .32], [-.14, .24], [-.3, .1], [-.16, .02], [-.26, -.12], [-.44, -.26], [-.72, -.4], [-.42, -.33], [-.8, -.48]]); x.fill();
    x.fillStyle = bg; poly(x, [[0, -.62], [.08, -.88], [.2, -.6]]); x.fill(); x.beginPath(); x.ellipse(-.2, -.45, .08, .032, -.4, 0, 7); x.fill(); x.lineWidth = .045; x.strokeStyle = bg; x.beginPath(); x.moveTo(.36, -.3); x.quadraticCurveTo(.18, -.06, .22, .2); x.moveTo(.44, .04); x.quadraticCurveTo(.28, .2, .3, .42); x.stroke(); x.restore(); },
  stag(x, fg, bg) { x.fillStyle = fg; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); taper(x, quad([.1, -.24], [.62, -.4], [.66, -.98]), .16); taper(x, [[.32, -.36], [.27, -.48], [.22, -.62]], .11); taper(x, [[.5, -.5], [.44, -.66], [.36, -.82]], .11); taper(x, [[.6, -.7], [.72, -.76], [.88, -.84]], .1);
      x.beginPath(); x.moveTo(.26, -.2); x.quadraticCurveTo(.56, -.24, .7, -.12); x.quadraticCurveTo(.52, .04, .26, .04); x.fill(); x.restore(); }
    sym(x, [[0, -.32], [.2, -.3], [.3, -.12], [.28, .2], [.17, .58], [.16, .76], [0, .82]]); x.fill();
    x.fillStyle = bg; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.beginPath(); x.ellipse(.5, -.11, .12, .04, -.1, 0, 7); x.fill(); poly(x, [[.08, .04], [.22, -.03], [.2, .08]]); x.fill(); x.beginPath(); x.ellipse(.07, .7, .035, .05, -.3, 0, 7); x.fill(); x.restore(); } },
  hare(x, fg, bg) { x.save(); x.translate(-.04, .02); x.fillStyle = fg; const E = (cx, cy, rx, ry, r) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, r, 0, 7); x.fill(); };
    E(.3, .44, .36, .34, 0); E(.02, .16, .28, .44, -.45); E(-.28, -.3, .25, .18, -.4); E(.68, .3, .11, .11, 0); E(.14, .8, .42, .07, 0);
    for (const [b, c, t, w] of [[[-.24, -.42], [-.2, -.86], [0, -1.02], .19], [[-.1, -.42], [.04, -.8], [.26, -.94], .17]]) { x.beginPath(); x.moveTo(b[0] - w / 2, b[1]); x.quadraticCurveTo(c[0] - w / 2, c[1], t[0], t[1]); x.quadraticCurveTo(c[0] + w / 2, c[1] + .04, b[0] + w / 2, b[1] + .02); x.fill(); }
    poly(x, [[-.3, .04], [-.14, .1], [-.22, .76], [-.36, .76]]); x.fill(); E(-.36, .78, .14, .06, 0);
    x.fillStyle = bg; E(-.32, -.34, .045, .04, 0); x.lineWidth = .045; x.strokeStyle = bg; x.beginPath(); x.arc(.32, .46, .24, 2.5, 4.1); x.moveTo(-.08, .22); x.lineTo(-.12, .66); x.moveTo(-.22, -.5); x.quadraticCurveTo(-.2, -.8, -.04, -.92); x.stroke(); x.restore(); },
};
export function drawAnimal(x, house, cx, cy, r, fg, bg) { x.save(); x.translate(cx, cy); x.scale(r, r); ANIMAL[TEAMS[house].animal](x, fg, bg); x.restore(); }
// a plain shield roundel with the animal
export function drawCrest(x, house, cx, cy, r) { const T = TEAMS[house]; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = T.secondary; x.fill(); x.beginPath(); x.arc(cx, cy, r * .93, 0, 7); x.fillStyle = T.primary; x.fill(); x.lineWidth = r * .022; x.strokeStyle = T.secondary; x.beginPath(); x.arc(cx, cy, r * .87, 0, 7); x.stroke(); drawAnimal(x, house, cx, cy, r * .72, T.secondary, T.primary); }
const weave = (x, X, Y, w, h, R) => { x.globalCompositeOperation = 'overlay'; for (let i = 0; i < w / 3; i++) { x.fillStyle = `rgba(${R() > .5 ? '255,255,255' : '0,0,0'},${R() * .07})`; x.fillRect(X + R() * w, Y, 1 + R() * 2, h); } for (let i = 0; i < h / 3; i++) { x.fillStyle = `rgba(0,0,0,${R() * .06})`; x.fillRect(X, Y + R() * h, w, 1 + R()); } const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(X, Y, w, h); x.globalCompositeOperation = 'source-over'; };
// atlas: one column per house. v 1..0.5 drape, 0.5..0.25 roof gores, 0.25..0 pennant cloth
export function clothAtlas() {
  return canvasTex(2048, 2048, x => { const R = rng(3); HOUSES.forEach((h, i) => { const T = TEAMS[h], X = i * 512, p = T.primary, s = T.secondary;
    x.save(); x.beginPath(); x.rect(X, 0, 512, 2048); x.clip();
    x.fillStyle = p; x.fillRect(X, 0, 512, 1024); x.strokeStyle = s; x.lineWidth = 14; x.strokeRect(X + 34, -40, 444, 1200); x.lineWidth = 4; x.strokeRect(X + 54, -40, 404, 1200);
    x.fillStyle = s; x.fillRect(X, 84, 512, 10); for (let k = 0; k < 8; k++) { const cx = X + 32 + k * 64; poly(x, [[cx, 16], [cx + 24, 46], [cx, 76], [cx - 24, 46]]); x.fill(); }
    drawAnimal(x, h, X + 256, 360, 172, s, p); x.lineWidth = 7; x.beginPath(); x.arc(X + 256, 360, 204, 0, 7); x.strokeStyle = s; x.stroke();
    for (let k = 0; k < 3; k++) { const y = 660 + k * 96; x.fillStyle = s; x.globalAlpha = .95 - k * .12; poly(x, [[X + 60, y], [X + 256, y + 90], [X + 452, y], [X + 452, y + 34], [X + 256, y + 124], [X + 60, y + 34]]); x.fill(); } x.globalAlpha = 1; weave(x, X, 0, 512, 1024, R);
    for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? s : p; x.fillRect(X + k * 64, 1024, 64, 512); } x.fillStyle = s; x.fillRect(X, 1490, 512, 10); weave(x, X, 1024, 512, 512, R);
    x.fillStyle = p; x.fillRect(X, 1536, 512, 512); x.fillStyle = s; x.fillRect(X, 1536, 512, 26); x.fillRect(X, 2022, 512, 26); x.fillRect(X, 1536, 60, 512); drawAnimal(x, h, X + 190, 1792, 110, s, p); weave(x, X, 1536, 512, 512, R); x.restore(); }); });
}
