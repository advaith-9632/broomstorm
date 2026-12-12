// Computer riders. Each frame every AI player sets an aim direction and a wanted speed; the shared flight model does the rest,
// so they bank, carve and overshoot exactly as a human does.
import { PITCH, HOOPS, HOOP_X, SCORING_AREA_R, SPEED } from '../config.js';
import { clamp, lerp, v3, set, dist, wrap } from './math.js';
import { dirOf, inArea, solve, crossing, shoot, passTo, bestPass, tackle, bat, aiBatTarget, snitchPower } from './balls.js';
import { setAnim } from './flight.js';
const A = PITCH.halfLength, B = PITCH.halfWidth, tmp = v3(), cr = v3();

export const LEVELS = {
  mates:  { read: .4, slow: .2, spd: 1,   err: .065, tackle: 2, steal: 1, kSpd: 13.5, kReach: 2.15, kReact: .26, seek: .72, intercept: .45, bat: .8, windup: .46 },
  easy:   { read: .2, slow: .4, spd: .9, err: .1, tackle: 1, steal: .7, kSpd: 10,  kReach: 1.75, kReact: .42,  seek: .5,  intercept: .3, bat: .55, windup: .7 },
  normal: { read: .42, slow: .25, spd: .95, err: .07, tackle: 1.7, steal: .9, kSpd: 13, kReach: 2.1,  kReact: .27, seek: .68, intercept: .42,  bat: .75, windup: .48 },
  // Arcade opponents on easy; the tutorial's sleepy Keeper
  novice: { read: .08, slow: .55, spd: .85, err: .13, tackle: .6, steal: .55, kSpd: 8, kReach: 1.55, kReact: .55, seek: .38, intercept: .2, bat: .4, windup: .85 },
  lazy:   { read: 0, slow: .9, spd: .8, err: .15, tackle: 0, steal: 0, kSpd: 4.5, kReach: 1.2, kReact: .9, seek: .3, intercept: 0, bat: 0, windup: 1 },
  hard:   { read: .55, slow: .12, spd: 1.03,   err: .048, tackle: 3, steal: 1.1, kSpd: 16, kReach: 2.25, kReact: .22, seek: 1.05, intercept: .55, bat: .9,  windup: .38 },
};

// Fly towards a point. `spd` is the wanted speed; `shy` is how much to swerve round opponents.
function steer(M, p, tx, ty, tz, spd, shy = 0, boost = false) {
  const e = Math.hypot(tx / A, tz / B); if (e > .9) { tx *= .9 / e; tz *= .9 / e; } ty = clamp(ty, 2.5, 56);
  let dx = tx - p.pos.x, dy = ty - p.pos.y, dz = tz - p.pos.z; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
  const near = Math.min(1, d / 10);
  for (const o of M.P) {
    if (o === p || o.hidden) continue; const ox = p.pos.x - o.pos.x, oy = p.pos.y - o.pos.y, oz = p.pos.z - o.pos.z, r2 = ox * ox + oy * oy + oz * oz;
    if (o.team === p.team) { if (r2 < 81) { const r = Math.sqrt(r2) || 1, w = (1 - r / 9) * 1.1 / r; dx += ox * w; dy += oy * w; dz += oz * w; } }
    else if (shy && r2 < 400) {
      const r = Math.sqrt(r2) || 1, ah = -(ox * dx + oy * dy + oz * dz) / r; if (ah < -.1) continue;
      const px = ox / r + dx * ah, py = oy / r + dy * ah, pz = oz / r + dz * ah, pl = Math.hypot(px, py, pz) || 1, w = shy * (1 - r / 20) * (.4 + ah);
      dx += px / pl * w; dy += py / pl * w; dz += pz / pl * w;
    }
  }
  // round the hoop poles
  const hx = p.pos.x > 0 ? HOOP_X : -HOOP_X;
  if (Math.abs(p.pos.x - hx) < 16) for (const h of HOOPS) {
    const ax = p.pos.x - hx, az = p.pos.z - h.z, r = Math.hypot(ax, az); if (r > 7 || p.pos.y > h.y + 4) continue;
    const s = Math.abs(az) > .2 ? Math.sign(az) : 1; dz += s * (1 - r / 7) * 1.1; dy += (p.pos.y > h.y - 4 ? .5 : 0) * (1 - r / 7);
  }
  p.aimYaw = Math.atan2(dz, dx); p.aimPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -.85, .85);
  const c = p.ctrl; c.speed = Math.min(spd, SPEED.max) * M.D[p.team].spd * (near < 1 ? lerp(.55, 1, near) : 1);
  // ease off when the target is well behind, so riders turn round instead of circling wide
  const off = Math.abs(wrap(p.aimYaw - p.yaw)); if (off > 1.2) { c.speed *= .65; if (p.eng > 20) c.thr = -1; }
  c.boost = boost && off < .5 && d > 14 && (p.boosting || p.boost > .5);
  return d;
}
// Hold a moving station without hunting back and forth.
function follow(M, p, tx, ty, tz, tv, base) {
  const d = Math.hypot(tx - p.pos.x, ty - p.pos.y, tz - p.pos.z), w = M.st.t * .35 + p.id * 2.1;
  tx += Math.cos(w) * 5; ty += Math.sin(w * 1.3) * 2; tz += Math.sin(w) * 5;
  steer(M, p, tx, ty, tz, clamp(tv + (d - 4) * .75, 10, base || SPEED.max), .3, d > 45);
}
export function hover(p, tx, ty, tz, max, fx, fz) {
  const c = p.ctrl; c.hover = true; let x = (tx - p.pos.x) * 3, y = (ty - p.pos.y) * 3, z = (tz - p.pos.z) * 3; const l = Math.hypot(x, y, z), k = l > max ? max / l : 1;
  c.wx = x * k; c.wy = y * k; c.wz = z * k; p.aimYaw = Math.atan2(fz - p.pos.z, fx - p.pos.x); p.aimPitch = 0;
}

// ---------- who does what (a few times a second, with a bias towards keeping the job) ----------
function assign(M) {
  const q = M.q, hold = q.holder !== null ? M.P[q.holder] : null;
  for (let t = 0; t < 2; t++) {
    const b = t * 7, d = dirOf(t), mine = hold && hold.team === t;
    let first = -1, bs = 1e9;
    for (let i = b; i < b + 3; i++) {
      const p = M.P[i]; if (p.stun > 0 || mine || p.hidden) continue;
      const lead = Math.min(1.5, dist(p.pos, q.pos) / 34);
      const tx = q.pos.x + q.vel.x * lead, tz = q.pos.z + q.vel.z * lead, ty = q.pos.y + (hold ? q.vel.y * lead : -2 * lead);
      let s = Math.hypot(tx - p.pos.x, ty - p.pos.y, tz - p.pos.z) / 34 - (M.job[i] === 'ball' ? .35 : 0);
      if (hold) s += (p.pos.x - q.pos.x) * d > 4 ? .5 : 0;             // chasing from behind is slower
      if (q.tgt === i && q.mode === 'pass') s -= 2;
      if (p.human && !M.auto) s += 1.2;                                // never leave the ball to the human alone
      if (s < bs) { bs = s; first = i; }
    }
    if (hold && hold.role === 'keeper') first = -1;
    M.job[b] = M.job[b + 1] = M.job[b + 2] = 'free'; if (first >= 0) M.job[first] = 'ball';
    if (mine) { if (hold.role === 'chaser') M.job[hold.id] = 'carry'; }
    // the other two take left and right by where they already are
    let l = -1, r = -1; for (let i = b; i < b + 3; i++) if (M.job[i] === 'free' || M.job[i] === 'left' || M.job[i] === 'right') { if (l < 0) l = i; else if (r < 0) r = i; }
    if (l >= 0 && r >= 0) {
      const swap = M.P[l].pos.z - M.P[r].pos.z + (M.side[l] === 'left' ? -6 : 0) + (M.side[r] === 'left' ? 6 : 0) > 0; if (swap) { const x = l; l = r; r = x; }
      M.job[l] = 'left'; M.job[r] = 'right'; M.side[l] = 'left'; M.side[r] = 'right';
    } else if (l >= 0) M.job[l] = M.side[l] || 'left';
  }
}

export function think(M, dt) {
  M.brainT -= dt; if (M.brainT <= 0) { M.brainT = .3; assign(M); }
  const ph = M.st.phase;
  for (const p of M.P) {
    if ((p.id === M.st.humanId && !M.auto) || p.hidden || p.script) continue;
    if (ph === 'countdown') { hover(p, p.home.x, p.home.y + Math.sin(M.st.t * 1.6 + p.id) * .5, p.home.z, 6, 0, 0); continue; }
    if (ph === 'penalty') { penalty(M, p, dt); continue; }
    if (ph === 'ended') { if (p.role === 'keeper' || p.team !== M.st.winner) idle(M, p, 16); else steer(M, p, M.st.snitch.pos.x + Math.cos(M.st.t * .8 + p.id) * 16, 24 + Math.sin(p.id) * 5, M.st.snitch.pos.z + Math.sin(M.st.t * .8 + p.id) * 16, 24); continue; }
    if (p.role === 'chaser') chaser(M, p, dt); else if (p.role === 'keeper') keeper(M, p, dt);
    else if (p.role === 'beater') beater(M, p, dt); else seeker(M, p, dt);
  }
}
function idle(M, p, sp) { const d = dirOf(p.team), w = M.st.t * .3 + p.id * 1.7; steer(M, p, -d * 45 + Math.cos(w) * 22, 18 + Math.sin(w * .7) * 5, Math.sin(w) * 24, sp); }

// ---------- Chasers ----------
function chaser(M, p, dt) {
  const q = M.q, d = dirOf(p.team), R = M.R, D = M.D[p.team], hold = q.holder !== null ? M.P[q.holder] : null, job = M.job[p.id], left = job === 'left' ? -1 : 1;
  if (M.st.phase === 'goal') { const b = M.P[q.by]; if (b === p && M.st.phaseT < 2) steer(M, p, d * 60, 30, p.pos.z * 1.2, 24); else follow(M, p, -d * 18, 18, (p.id % 7 - 1) * 20, 8); return; }
  if (hold === p) return carry(M, p, dt);
  if (hold && hold.team === p.team) { // support
    if (hold.role === 'keeper') { const k = p.id % 7; return follow(M, p, -d * (k === 1 ? 45 : 72), 18 + k * 3, (k - 1) * 27, 6, 26); }
    const adv = hold.pos.x * d;
    if (adv > HOOP_X - 52) return follow(M, p, d * (HOOP_X - 42 - (left < 0 ? 0 : 8)), hold.pos.y + left * 3, left * 24, 8, 30);
    // Hawkshead arrowhead: two wings just behind the ball carrier's shoulders, one a little ahead as an outlet
    const ahead = left * Math.sin(M.st.clock * .13) > 0 ? 9 : -6;
    return follow(M, p, hold.pos.x + hold.vel.x * .6 + d * ahead, hold.pos.y + 3 * left + 1, clamp(hold.pos.z * .75 + left * 16, -48, 48), hold.speed);
  }
  if (job === 'ball') {
    if (hold) { // close the carrier down
      const dd = dist(p.pos, hold.pos), lt = clamp(dd / 38, 0, 1.4), vsH = hold.human && !M.auto;
      const beh = (p.pos.x - hold.pos.x) * dirOf(hold.team) < 0 ? 1 : 0;   // chasing: come alongside, not up the tail
      const sx = beh && dd < 9 ? ((p.pos.z - hold.pos.z) >= 0 ? 1.6 : -1.6) : 0;
      steer(M, p, hold.pos.x + hold.vel.x * lt, hold.pos.y + hold.vel.y * lt, hold.pos.z + hold.vel.z * lt + sx, dd < 7 ? Math.max(hold.speed + 4, 16) : SPEED.max, 0, dd > 9 && dd < 70);
      if (dd < 4.3 && p.tackleCd <= 0 && R() < D.tackle * dt * (vsH ? 2 : 3)) tackle(M, p);
      return;
    }
    const dd = dist(p.pos, q.pos), lt = clamp(dd / 45, 0, 1.6);
    const ty = q.mode === 'loose' ? q.pos.y + Math.max(q.vel.y, -4) * lt : q.pos.y + q.vel.y * lt - 2 * lt * lt;
    steer(M, p, q.pos.x + q.vel.x * lt, ty, q.pos.z + q.vel.z * lt, Math.max(14, Math.min(34, 12 + dd * 1.2)), 0, dd > 20);
    return;
  }
  if (hold) { // defending without the ball
    if (hold.role === 'keeper') return follow(M, p, d * (25 + (p.id % 7) * 12), 18, (p.id % 7 - 1) * 22, 5, 26);
    if (job === 'left' && dist(p.pos, hold.pos) > 24) { // drop back as cover between ball and hoops
      const gx = -d * (HOOP_X - 18), k = .45; return follow(M, p, lerp(hold.pos.x, gx, k), lerp(hold.pos.y, 19, k), lerp(hold.pos.z, 0, k), 14);
    }
    if (job === 'left') { steer(M, p, hold.pos.x + hold.vel.x * .5, hold.pos.y + 1, hold.pos.z + hold.vel.z * .5, 30); if (dist(p.pos, hold.pos) < 4.3 && p.tackleCd <= 0 && R() < D.tackle * dt * 2) tackle(M, p); return; }
    let m = null, md = 1e9; for (let i = 0; i < 3; i++) { const o = M.P[(1 - p.team) * 7 + i]; if (o === hold) continue; const dd = dist(o.pos, p.pos) + o.pos.x * d * .4; if (dd < md) { md = dd; m = o; } }
    if (m) return follow(M, p, m.pos.x + m.vel.x * .4 - d * 5, m.pos.y, m.pos.z * .88 + m.vel.z * .4, m.speed);
  }
  // loose ball: hold a shape around it, one wing a shade more defensive
  follow(M, p, clamp(q.pos.x + (left > 0 ? -d * 22 : d * 6), -105, 105), clamp(q.pos.y + 5, 10, 32), clamp(q.pos.z * .6 + left * 18, -46, 46), 14);
}

function carry(M, p, dt) {
  const R = M.R, D = M.D[p.team], d = dirOf(p.team), gx = d * HOOP_X, q = M.q, k = M.P[(1 - p.team) * 7 + 3], human = M.auto ? null : M.st.humanId;
  if (!p.aiLane) { p.aiLane = { z: (R() - .5) * 60, y: 12 + R() * 18, t: 1.5 + R() * 2, range: 20 + R() * 16 }; p.aiHoop = 1; p.aiCharge = 0; p.aiPassT = .5; }
  const L = p.aiLane; L.t -= dt; if (L.t <= 0) { L.t = 1.2 + R() * 2; L.z = clamp(L.z + (R() - .5) * 46, -38, 38); L.y = 11 + R() * 20; }
  const dx = (gx - p.pos.x) * d, dg = Math.hypot(dx, p.pos.z);
  let press = 99; for (let i = 0; i < 3; i++) press = Math.min(press, dist(p.pos, M.P[(1 - p.team) * 7 + i].pos));
  // passing
  p.aiPassT -= dt;
  const called = M.callT > 0 && human !== null && M.P[human].team === p.team && M.P[human].role === 'chaser' && M.P[human] !== p;
  if (p.aiPassT <= 0 && p.aiCharge <= 0) {
    p.aiPassT = .28;
    const m = called ? M.P[human] : bestPass(M, p, false);
    if (m && called && M.holdT > .3) { M.callT = 0; passTo(M, p, m); return; }
    if (m && M.holdT > .8) {
      const gain = (m.pos.x - p.pos.x) * d;
      const want = (press < 6.5 && m.openness > 9 ? .45 : 0) + (gain > 10 && m.openness > 12 ? .14 : 0) + (dg < 42 && m.openness > 9 && press < 10 ? .12 : 0) + (M.holdT > 4 && m.openness > 12 ? .08 : 0);
      if (R() < want) { passTo(M, p, m); return; }
    }
  }
  // shooting: look at a hoop, wind up, let go. Half the time switch hoops late to wrong-foot the Keeper.
  const facing = Math.cos(wrap(Math.atan2(-p.pos.z, gx - p.pos.x) - p.yaw));
  const can = dx > 7 && dg < L.range + 8 && Math.abs(p.pos.z) < dx * 2 + 4;
  if (p.aiCharge > 0 || (can && (dg < L.range || (press < 6 && dg < 34)) && facing > .55)) {
    if (p.aiCharge <= 0) { p.aiHoop = pickHoop(M, p, k); p.aiSwitch = R() < .45; p.wind = D.windup * (.75 + R() * .5) * (k.human && !M.auto ? 1.35 : 1); }
    p.aiCharge += dt;
    if (p.aiSwitch && p.aiCharge > p.wind * .62) { p.aiSwitch = false; p.aiHoop = pickHoop(M, p, k); }
    if (p.aiCharge > p.wind || dx < 8) {
      if (dx < 2) { p.aiCharge = 0; L.range = 10; return steer(M, p, 0, 30, p.pos.z, 30); }
      const h = HOOPS[p.aiHoop], sp = 33 + R() * 8, g = (R() + R() + R() - 1.5) * 1.2, g2 = (R() + R() + R() - 1.5) * 1.2;
      solve(q.pos, gx, h.y, h.z, sp, tmp); const e = D.err, l = Math.hypot(tmp.x, tmp.y, tmp.z), yaw = Math.atan2(tmp.z, tmp.x) + g * e, pit = Math.asin(tmp.y / l) + g2 * e;
      shoot(M, p, Math.cos(yaw) * Math.cos(pit), Math.sin(pit), Math.sin(yaw) * Math.cos(pit), sp); return;
    }
    const h = HOOPS[p.aiHoop]; return steer(M, p, gx, h.y, h.z, 26, .25);
  }
  if (dx < 4 || (dx < 14 && facing < .4)) return steer(M, p, gx - d * 34, 26, p.pos.z > 0 ? 34 : -34, 30);   // overshot: curl round and come again
  const run = dg > 48; steer(M, p, run ? p.pos.x + d * 40 : gx - d * 6, run ? L.y : 19, run ? lerp(p.pos.z, L.z, .7) : p.pos.z * .35, 34, .5, run && press > 9);
}
function pickHoop(M, p, k) { let b = 1, bs = -1e9; for (let i = 0; i < 3; i++) { const h = HOOPS[i], s = Math.hypot(k.pos.y - h.y, k.pos.z - h.z) + M.R() * 9 - Math.abs(p.pos.z - h.z) * .15; if (s > bs) { bs = s; b = i; } } return b; }

// ---------- Keeper ----------
function keeper(M, p, dt) {
  const q = M.q, d = dirOf(p.team), ox = -d * HOOP_X, D = M.D[p.team], R = M.R, px = ox + d * 3.5;
  if (p.hasQuaffle) {
    hover(p, ox + d * 10, 19, p.pos.z * .5, 8, 0, 0);
    if (M.st.phase === 'play' && M.holdT > .9) { const m = bestPass(M, p, false); if (m && (M.holdT > 2.4 || m.openness > 9)) passTo(M, p, m); else if (M.holdT > 4) shootOut(M, p, d); }
    return;
  }
  const bob = Math.sin(M.st.t * 1.4 + p.id) * .5; let tz = 0, ty = 19 + bob, max = 7, tx = px;
  const hold = q.holder !== null ? M.P[q.holder] : null, opp = hold ? hold.team !== p.team : P(M, q.by).team !== p.team;
  const dist2 = Math.hypot(q.pos.x - ox, q.pos.z);
  if (M.st.phase === 'goal') { hover(p, px, 18 + bob, 0, 6, 0, 0); return; }
  if (!hold && q.mode === 'shot' && opp && q.vel.x * d < 0) {
    const t = crossing(q, px, cr);
    // each shot the Keeper either reads early (full-stretch dive), is caught flat-footed, or reacts normally
    if (p.shotId !== q.throwId) { p.shotId = q.throwId; const u = R(); p.read = u < D.read ? 2 : u < D.read + D.slow ? 0 : 1; }
    const react = p.read === 2 ? D.kReact * .2 : p.read === 3 ? 0 : p.read ? D.kReact : D.kReact + .2;
    if (t >= 0 && q.modeT > react && Math.abs(cr.z) < 16) {
      tz = cr.z; ty = cr.y; max = p.read === 2 ? 28 : p.read ? D.kSpd * 1.2 : D.kSpd * .65;
      if (p.read === 2) { p.read = 3; const y = ty - p.pos.y, z = tz - p.pos.z, l = Math.hypot(y, z) || 1, f = Math.min(42, l * 3.4) / l; p.knock.y += y * f; p.knock.z += z * f; }
      if (p.read === 3) max = 28;
       if (t < .45 && p.anim !== 'reach' && p.anim !== 'catch') setAnim(p, 'reach');
    } else { tz = p.gz || 0; ty = p.gy || 19; max = D.kSpd * .5; }
  } else if (!hold && q.mode === 'loose' && dist2 < 17 && Math.abs(q.pos.x) < HOOP_X + 12) { // gather a loose ball
    tx = q.pos.x; ty = q.pos.y; tz = q.pos.z; max = D.kSpd;
  } else if (opp && dist2 < 60) { // shadow the shooter: guess a hoop, refreshed at human-like intervals
    p.guessT = (p.guessT || 0) - dt;
    if (p.guessT <= 0 && hold) {
      p.guessT = D.kReact * (.8 + R() * .8); const hx = ox; let g = 1, best = 9;
      for (let i = 0; i < 3; i++) { const a = Math.abs(wrap(Math.atan2(HOOPS[i].z - hold.pos.z, hx - hold.pos.x) - hold.aimYaw)) + Math.abs(Math.atan2(HOOPS[i].y - hold.pos.y, Math.abs(hx - hold.pos.x)) - hold.aimPitch) + R() * .22; if (a < best) { best = a; g = i; } }
      if (hold.aiCharge > 0 && R() < .5) g = hold.aiHoop;
      const w = dist2 < 34 ? .36 : .25;   // shades towards its guess without leaving the far hoop open
      p.gz = HOOPS[g].z * w + clamp(hold.pos.z * .05, -2, 2); p.gy = lerp(19, HOOPS[g].y, w);
    }
    tz = p.gz || 0; ty = (p.gy || 19) + bob * .4; max = D.kSpd * .75;
  } else tz = clamp(q.pos.z * .12, -5, 5);
  hover(p, tx, ty, tz, max, q.pos.x, q.pos.z);
}
const P = (M, id) => M.P[id] || M.P[0];
function shootOut(M, p, d) { solve(M.q.pos, p.pos.x + d * 45, 20, p.pos.z + (M.R() - .5) * 30, 34, tmp); M.releaseLoose(p, tmp); }

// ---------- Beaters ----------
function beater(M, p, dt) {
  const st = M.st, i = p.id % 7 - 4, mate = M.P[p.id + (i ? -1 : 1)];
  if (st.phase === 'goal') return idle(M, p, 22);
  // take whichever Bludger your partner is not on
  const d0 = dist(p.pos, st.bludgers[0].pos), d1 = dist(p.pos, st.bludgers[1].pos), m0 = dist(mate.pos, st.bludgers[0].pos), m1 = dist(mate.pos, st.bludgers[1].pos);
  const mine = d0 + m1 < d1 + m0 + (p.bl === 0 ? 8 : -8) ? 0 : 1; p.bl = mine;
  const b = st.bludgers[mine], d = dist(p.pos, b.pos);
  if (d < 42 && b.mode !== 'cool' && !(b.mode === 'batted' && b.by === p.team)) { const lt = clamp(d / 50, 0, .9); steer(M, p, b.pos.x + b.vel.x * lt, b.pos.y + b.vel.y * lt, b.pos.z + b.vel.z * lt, 33, .2, d > 18); return; }
  // otherwise one protects the ball carrier, the other hunts theirs
  const q = M.q, hold = q.holder !== null ? M.P[q.holder] : null; let tx = q.pos.x, ty = q.pos.y, tz = q.pos.z, tv = 14;
  if (hold) { tv = hold.speed * .8; }
  else if (!M.auto && st.humanId !== null && M.P[st.humanId].team === p.team && i === 0) { const h = M.P[st.humanId].pos; tx = h.x; ty = h.y; tz = h.z; }
  const s = i ? 1 : -1; follow(M, p, tx * .75 + s * 8, ty + 5 + i * 3, tz * .7 + s * 13, tv, 30);
}

// ---------- Seekers ----------
function seeker(M, p, dt) {
  const st = M.st, s = st.snitch, R = M.R, D = M.D[p.team], g = M.seek[p.team];
  const humSeek = !M.auto && st.humanId !== null && M.P[st.humanId].role === 'seeker', rv = humSeek ? M.A.rival : 1;   // the human's rival, tuned per difficulty
  g.t -= dt;
  if (s.active && st.phase !== 'ended') {
    const d = dist(p.pos, s.pos), since = st.clock - M.sn.rel;
    if (!g.seen) {
      g.look -= dt;
      if (g.look <= 0) { g.look = .4; const sight = 24 + since * .3 + (humSeek && M.seek[1 - p.team].meter > .15 ? 30 : 0); if (since > 5 && d < sight && R() < .3 * D.seek * M.nerve[p.team] * rv) { g.seen = true; M.ev('snitchSpotted', { id: p.id }); } }
    } else {
      if (d > 85) g.seen = false;
      const lt = clamp(d / 45, 0, 1.2), full = g.meter >= 1;
      const back = full ? 0 : 3.2, sv = Math.hypot(s.vel.x, s.vel.y, s.vel.z) || 1;   // sit on its tail, then lunge
      steer(M, p, s.pos.x + s.vel.x * lt * .8 - s.vel.x / sv * back, s.pos.y + s.vel.y * lt * .8 - s.vel.y / sv * back, s.pos.z + s.vel.z * lt * .8 - s.vel.z / sv * back, SPEED.max, 0, d > 26);
      // steer() caps the approach near its target; keep pace with the Snitch instead
      p.ctrl.speed = clamp(sv + (d - back) * .9, 8, SPEED.max); if (d < 20 && Math.abs(wrap(p.aimYaw - p.yaw)) > .6 && p.eng > 14) { p.ctrl.speed *= .6; p.ctrl.thr = -1; }
      if (d < 26) p.ctrl.boost = sv > 27 && d > 5 && p.boost > .2 && Math.abs(wrap(p.aimYaw - p.yaw)) < .4;
      if (full && d < 4.2 && p.stun <= 0 && g.t <= 0) { g.t = .9; setAnim(p, 'reach'); if (R() < .45 * D.seek * rv + (1 - snitchPower(M)) * .4) M.caught(p); else { g.meter = .55; M.sn.panic = .6; } }
      return;
    }
  }
  // searching: long slow sweeps high above play
  if (!g.way || g.t2 <= 0 || dist(p.pos, g.way) < 14) { const a = R() * 6.283, e = .25 + R() * .55; g.way = g.way || v3(); set(g.way, Math.cos(a) * A * e, 18 + R() * 26, Math.sin(a) * B * e); g.t2 = 6 + R() * 4; }
  g.t2 -= dt; steer(M, p, g.way.x, g.way.y, g.way.z, 24, .2);
}
// Tail meter for both teams: fills while close behind and in line with the Snitch.
export function tail(M, dt) {
  const s = M.st.snitch; if (!s.active || M.st.phase === 'ended') return;
  for (let t = 0; t < 2; t++) {
    const p = M.P[t * 7 + 6], g = M.seek[t], hum = p.id === M.st.humanId && !M.auto, d = dist(p.pos, s.pos); let rate = -.09; if (p.hidden) continue;
    const yaw = hum ? p.aimYaw : p.yaw, pit = hum ? p.aimPitch : p.pitch;
    const c = ((s.pos.x - p.pos.x) * Math.cos(yaw) * Math.cos(pit) + (s.pos.y - p.pos.y) * Math.sin(pit) + (s.pos.z - p.pos.z) * Math.sin(yaw) * Math.cos(pit)) / (d + .01);
    g.d = d; g.cos = c;
    if (hum) { const A = M.A; if (p.stun <= 0 && ((d < A.tailD && (c > A.tailCos || d < 3)) || M.lockL > .5)) rate = lerp(1 / 3, 1 / 9, clamp((d - 4) / (A.tailD - 4), 0, 1)) * A.meter; }
    else if (p.stun <= 0 && d < 16 && (c > .84 || d < 3)) rate = lerp(1 / 3, 1 / 9, clamp((d - 4) / 12, 0, 1)) * M.D[t].seek * .62 * M.nerve[t] * (M.st.humanId !== null && !M.auto && M.P[M.st.humanId].role === 'seeker' ? M.A.rival : 1);
    if (p.stun > 0) rate = -.25;
    g.meter = clamp(g.meter + rate * dt, 0, 1);
  }
}

// ---------- penalty shot ----------
function penalty(M, p, dt) {
  const pen = M.st.penalty, q = M.q;
  if (!M.penLive) { hover(p, p.pos.x + p.vel.x * .15, p.pos.y + Math.sin(M.st.t * 1.5 + p.id) * .3, p.pos.z + p.vel.z * .15, 10, q.pos.x, q.pos.z); return; }
  if (p.id === pen.shooterId && p.hasQuaffle) {
    const d = dirOf(p.team), gx = d * HOOP_X, dx = (gx - p.pos.x) * d, k = M.P[pen.keeperId], D = M.D[p.team]; p.aiCharge += dt;
    if (p.aiSwitch === undefined || M.penNew) { M.penNew = false; p.aiHoop = pickHoop(M, p, k); p.aiSwitch = M.R() < .6; p.penAt = 15 + M.R() * 8; }
    if (p.aiSwitch && dx < p.penAt + 5) { p.aiSwitch = false; p.aiHoop = pickHoop(M, p, k); }
    const h = HOOPS[p.aiHoop]; steer(M, p, gx, h.y, h.z * 1.6, 17);
    if (dx < p.penAt) { const e = D.err * .8; solve(q.pos, gx, h.y, h.z, 38, tmp); const l = Math.hypot(tmp.x, tmp.y, tmp.z), yaw = Math.atan2(tmp.z, tmp.x) + (M.R() - .5) * 2 * e, pit = Math.asin(tmp.y / l) + (M.R() - .5) * 2 * e;
      shoot(M, p, Math.cos(yaw) * Math.cos(pit), Math.sin(pit), Math.sin(yaw) * Math.cos(pit), 38); }
  } else if (p.id === pen.keeperId) keeper(M, p, dt);
  else if (p.id === pen.shooterId) steer(M, p, p.pos.x - dirOf(p.team) * 30, 24, p.pos.z + 20, 20);
  else hover(p, p.pos.x + p.vel.x * .15, p.pos.y + Math.sin(M.st.t * 1.5 + p.id) * .2, p.pos.z + p.vel.z * .15, 8, q.pos.x, q.pos.z);
}
