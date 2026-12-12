// Quaffle, Bludgers and Snitch, plus the actions riders take on them.
import { PITCH, HOOPS, HOOP_X, HOOP_R, SCORING_AREA_R, SPEED } from '../config.js';
import { clamp, damp, wrap, v3, set, copy, dist, segDist } from './math.js';
import { setAnim } from './flight.js';
const A = PITCH.halfLength, B = PITCH.halfWidth, G = 4;   // the Quaffle is charmed: light gravity
export const dirOf = team => team === 0 ? 1 : -1;         // which way a team attacks
export const inArea = (pos, sideX) => Math.hypot(pos.x - sideX, pos.z) < SCORING_AREA_R;
const tmp = v3(), tmp2 = v3();

// Launch velocity so a ball thrown from `a` at `speed` passes through (x,y,z) despite gravity. Returns flight time.
export function solve(a, x, y, z, speed, out) {
  const dx = x - a.x, dy = y - a.y, dz = z - a.z, t = Math.max(.05, Math.hypot(dx, dy, dz) / speed);
  set(out, dx / t, dy / t + .5 * G * t, dz / t); return t;
}
// Where the loose Quaffle will cross x = hx, or null.
export function crossing(q, hx, out) {
  const t = (hx - q.pos.x) / (q.vel.x || 1e-6); if (t < 0 || t > 3) return -1;
  out.x = hx; out.y = q.pos.y + q.vel.y * t - .5 * G * t * t; out.z = q.pos.z + q.vel.z * t; return t;
}

// ---------- Quaffle ----------
export function give(M, p, quiet) {
  const q = M.q, old = q.holder; if (old !== null) M.P[old].hasQuaffle = false;
  q.holder = p.id; p.hasQuaffle = true; q.mode = 'held'; M.holdT = 0; M.shield = .9; q.tgt = null; p.aiCharge = 0; p.aiLane = null;
  M.lastTeam = p.team;
  if (!quiet) { setAnim(p, 'catch'); M.ev('catch', { id: p.id }); }
}
export function release(M, p, vx, vy, vz, mode, tgt) {
  const q = M.q; q.holder = null; p.hasQuaffle = false; q.mode = mode; q.modeT = 0; q.by = p.id; q.throwId++; q.noId = p.id; q.noT = .5;
  q.tgt = tgt === undefined ? null : tgt; q.rim = false; q.saver = null; set(q.vel, vx, vy, vz); p.aiCharge = 0;
}
export function drop(M, p) { const R = M.R; release(M, p, p.vel.x * .5 + (R() - .5) * 6, 2 + R() * 2, p.vel.z * .5 + (R() - .5) * 6, 'loose'); }

export function shoot(M, p, dx, dy, dz, speed) {
  const f = Math.max(0, p.vel.x * dx + p.vel.y * dy + p.vel.z * dz) * .25; speed += f;
  release(M, p, dx * speed, dy * speed, dz * speed, 'shot'); setAnim(p, 'throw'); M.ev('shot', { id: p.id }); M.stats.shots[p.team]++;
}
export function passTo(M, p, r) {
  const q = M.q, sp = 37; let t = dist(q.pos, r.pos) / sp;
  for (let i = 0; i < 2; i++) { t = Math.hypot(r.pos.x + r.vel.x * t - q.pos.x, r.pos.y + r.vel.y * t - q.pos.y, r.pos.z + r.vel.z * t - q.pos.z) / sp; }
  solve(q.pos, r.pos.x + r.vel.x * t, r.pos.y + r.vel.y * t, r.pos.z + r.vel.z * t, sp, tmp);
  release(M, p, tmp.x, tmp.y, tmp.z, 'pass', r.id); setAnim(p, 'throw'); M.ev('pass', { from: p.id, to: r.id }); M.stats.passes++;
}
// Best team-mate to pass to. aim* is the direction the passer is looking (human) or null for "up the pitch" (AI).
export function bestPass(M, p, human) {
  let best = null, bs = -1e9; const q = M.q, d = dirOf(p.team);
  for (let i = p.team * 7; i < p.team * 7 + 3; i++) {
    const r = M.P[i]; if (r === p || r.stun > 0 || r.hidden) continue;
    const dd = dist(p.pos, r.pos); if (dd < 5 || dd > 85) continue;
    let open = 20; for (let k = 0; k < 3; k++) { const o = M.P[(1 - p.team) * 7 + k]; open = Math.min(open, segDist(q.pos, r.pos, o.pos) * 1.5, dist(o.pos, r.pos)); }
    let s = open * .12 - dd * .02;
    if (human) s -= Math.abs(wrap(Math.atan2(r.pos.z - p.pos.z, r.pos.x - p.pos.x) - p.aimYaw)) * 1.8;
    else s += clamp((r.pos.x - p.pos.x) * d, -20, 40) * .03 + (r.id === M.st.humanId && !M.auto ? .5 : 0);
    r.openness = open;
    if (s > bs) { bs = s; best = r; }
  }
  return best;
}

// Steal attempt by p. Returns true if an attempt was made.
export function tackle(M, p) {
  if (p.tackleCd > 0 || p.hasQuaffle || p.stun > 0) return false;
  const q = M.q, fx = Math.cos(p.yaw), fz = Math.sin(p.yaw), hum = p.human && !M.auto; let t = null, bd = hum ? M.A.steal : 4.4;
  for (let i = 0; i < 4; i++) {
    const o = M.P[(1 - p.team) * 7 + i]; if (o.hidden) continue; let d = dist(p.pos, o.pos); if (d > (hum ? bd : 8)) continue;
    const dot = ((o.pos.x - p.pos.x) * fx + (o.pos.z - p.pos.z) * fz) / (d + .01);
    if (dot < -.1) continue; if (!o.hasQuaffle) d += 2.5;
    if (d < bd) { bd = d; t = o; }
  }
  if (!t) return false;
  p.tackleCd = p.human && !M.auto ? 1 : 1.5; setAnim(p, 'tackle'); M.ev('tackle', { id: p.id, target: t.id }); M.stats.tackles++;
  const d = dist(p.pos, t.pos) + .1, lunge = p.human && !M.auto ? 13 : 7; p.knock.x += (t.pos.x - p.pos.x) / d * lunge; p.knock.y += (t.pos.y - p.pos.y) / d * lunge; p.knock.z += (t.pos.z - p.pos.z) / d * lunge;
  t.knock.x += (t.pos.x - p.pos.x) / d * 3; t.knock.z += (t.pos.z - p.pos.z) / d * 3;
  if (!t.hasQuaffle) { if (M.R() < .15) M.foul('cobbing', p); return true; }
  // how square the challenge is: 1 = head-on, -1 = straight from behind
  const square = -(fx * Math.cos(t.yaw) + fz * Math.sin(t.yaw));
  if (t.dodgeT > 0 || M.shield > 0) return true;
  if (square < -.9 && d < 3.2 && M.R() < (p.human ? .12 : .06) && M.foul('blagging', p)) return true;
  const isH = p.human && !M.auto, vsH = t.human && !M.auto;
  let ch = .5 + square * .12 + (isH ? .28 : 0) - (vsH ? .12 : 0); if (t.role === 'keeper') ch -= .15;
  if (M.R() < ch * M.D[p.team].steal) {
    M.ev('steal', { id: p.id, target: t.id }); M.stats.steals++;
    if (M.R() < .55) { drop(M, t); give(M, p, true); t.tackleCd = 1.6; } else { drop(M, t); M.q.noT = .9; }
  }
  return true;
}

function goalHoop(y, z, r) { for (let i = 0; i < 3; i++) if (Math.hypot(y - HOOPS[i].y, z - HOOPS[i].z) < r) return i; return -1; }

export function stepQuaffle(M, dt) {
  const q = M.q, P = M.P, st = M.st; M.shield -= dt; q.modeT += dt; q.noT -= dt; M.holdT += dt;
  if (q.off || (M.hold && q.holder === null)) return;
  if (q.mode === 'dead') { q.vel.y = Math.max(-7, q.vel.y - 6 * dt); q.vel.x *= 1 - dt; q.vel.z *= 1 - dt; move(q, dt); if (q.pos.y < .4) { q.pos.y = .4; set(q.vel, 0, 0, 0); } return; }
  if (q.holder !== null) {
    const p = P[q.holder], cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    const s = .42, u = .18;   // tucked under the right arm
    const rr = s * cr + u * sr, uu = u * cr - s * sr;
    set(q.pos, p.pos.x + cy * .25 - sy * rr, p.pos.y + uu + Math.sin(p.pitch) * .25, p.pos.z + sy * .25 + cy * rr); copy(q.vel, p.vel);
    // a Keeper may only hold the ball in their own scoring area
    if (p.role === 'keeper' && st.phase === 'play' && Math.hypot(p.pos.x + dirOf(p.team) * HOOP_X, p.pos.z) > SCORING_AREA_R + 3) {
      const m = bestPass(M, p, false); if (m) passTo(M, p, m); else drop(M, p); return;
    }
    // flying through the enemy hoop with the ball in hand: haversacking
    const hx = dirOf(p.team) * HOOP_X;
    if (p.role === 'chaser' && st.phase === 'play' && (q.prev.x - hx) * (q.pos.x - hx) < 0 && goalHoop(q.pos.y, q.pos.z, HOOP_R) >= 0) {
      if (!M.foul('haversacking', p, true)) drop(M, p);
    }
    return;
  }
  // free flight
  const v = q.vel;
  if (q.mode !== 'loose' && (q.modeT > 2.4 || q.rim)) q.mode = 'loose';
  if (q.mode === 'loose') { const k = Math.exp(-.8 * dt); v.x *= k; v.z *= k; v.y = Math.max(-4.5, v.y - G * dt); }
  else v.y -= G * dt;
  move(q, dt);
  const pos = q.pos;
  if (pos.y < 2.2 && v.y < 0) { v.y *= q.mode === 'loose' ? -.2 : -.5; if (pos.y < .4) pos.y = .4; q.mode = 'loose'; v.y = Math.max(v.y, 1); }
  if (pos.y > PITCH.ceiling + 4) v.y = Math.min(v.y, -1);
  const e = Math.hypot(pos.x / A, pos.z / B);
  if (q.mode === 'loose' && e > .85) { v.x -= pos.x / A * 7 * dt; v.z -= pos.z / B * 7 * dt; }   // drifts back into play
  if (e > 1) { let gx = pos.x / (A * A), gz = pos.z / (B * B); const l = Math.hypot(gx, gz); gx /= l; gz /= l; const vn = v.x * gx + v.z * gz;
    if (vn > 0) { v.x -= gx * vn * 1.5; v.z -= gz * vn * 1.5; } pos.x /= e; pos.z /= e; q.mode = 'loose'; }
  // rings, rims and poles
  if (st.phase === 'play' || st.phase === 'penalty') {
    const hx = pos.x > 0 ? HOOP_X : -HOOP_X;
    if ((q.prev.x - hx) * (pos.x - hx) <= 0 && q.prev.x !== pos.x) {
      const t = (hx - q.prev.x) / (pos.x - q.prev.x), y = q.prev.y + (pos.y - q.prev.y) * t, z = q.prev.z + (pos.z - q.prev.z) * t;
      const thrower = P[q.by];
      for (let i = 0; i < 3; i++) {
        const dy = y - HOOPS[i].y, dz = z - HOOPS[i].z, r = Math.hypot(dy, dz);
        if (r < HOOP_R - .12) { if (thrower && thrower.role !== 'keeper') { M.goal(hx > 0 ? 0 : 1, q.by, i); return; } }
        else if (r < HOOP_R + .42) { // rim
          set(pos, hx + (q.prev.x - hx > 0 ? .4 : -.4), y, z); v.x *= -.45;
          const s = r > HOOP_R ? 6 : -4; v.y = v.y * .5 + dy / r * s; v.z = v.z * .5 + dz / r * s; q.rim = true; q.mode = 'loose'; M.ev('rim', { hoop: i }); break;
        } else if (y < HOOPS[i].y - HOOP_R && Math.abs(dz) < .55) { pos.x = hx + (q.prev.x - hx > 0 ? .4 : -.4); v.x *= -.45; v.z += dz * 6; q.mode = 'loose'; M.ev('rim', { hoop: i }); break; }
      }
    }
  }
  // keepers, then chasers
  for (let k = 0; k < 2; k++) {
    const p = P[k * 7 + 3]; if (p.stun > 0 || p.hidden || (q.noT > 0 && q.noId === p.id)) continue;
    if (!inArea(p.pos, -dirOf(k) * HOOP_X)) continue;
    const hum = p.human && !M.auto, reaching = p.anim === 'reach' || p.diveT > 0;
    let r = hum ? (reaching ? 3.1 : 2) + M.A.save : M.D[k].kReach + (reaching ? .5 : 0);
    const sp = Math.hypot(v.x, v.y, v.z); if (q.tgt === p.id) r = 3;
    const d = segDist(q.prev, pos, p.pos);
    if (d < r && q.saver !== q.throwId * 2 + k) {
      q.saver = q.throwId * 2 + k;  // one decision per throw
      const shot = q.mode === 'shot' && P[q.by].team !== k;
      const clean = !shot || d < r * .72 || sp < 30;
      if (shot && !hum && M.R() > .92) continue;
      if (shot) { M.ev('save', { id: p.id }); M.stats.saves[k]++; p.saves = (p.saves || 0) + 1; }
      if (clean) { give(M, p, shot); if (shot) setAnim(p, 'catch'); }
      else { setAnim(p, 'reach'); v.x = -v.x * .35; v.y = 3 + M.R() * 3; v.z += (M.R() - .5) * 14; q.mode = 'loose'; q.by = p.id; q.noId = -1; }
      return;
    }
  }
  if (st.phase === 'penalty') return;
  let best = null, bd = 99;
  for (let i = 0; i < 14; i++) {
    const p = P[i]; if (p.role !== 'chaser' || p.stun > 0 || p.hidden || (q.noT > 0 && q.noId === p.id)) continue;
    const hum = p.human && !M.auto, d = segDist(q.prev, pos, p.pos); if (d > (hum ? 5 + M.A.catchR : 5)) continue;
    const own = P[q.by].team === p.team; let r = 2.3;
    if (q.mode === 'shot') r = own ? 0 : 1.2; else if (q.mode === 'pass') r = own ? (q.tgt === p.id ? 3.4 : 2) : 2.1;
    if (hum) r += r ? M.A.catchR : 0;
    if (d < r) {
      if (q.mode !== 'loose' && !own && !hum) { if (p.rollId === q.throwId) continue; p.rollId = q.throwId; if (M.R() > M.D[p.team].intercept) continue; }
      if (d < bd) { bd = d; best = p; }
    }
  }
  if (best) { if (q.mode === 'pass' && P[q.by].team !== best.team) M.stats.intercepts++; give(M, best); }
}
function move(b, dt) { b.pos.x += b.vel.x * dt; b.pos.y += b.vel.y * dt; b.pos.z += b.vel.z * dt; }

// ---------- Bludgers ----------
function steerVel(b, tx, ty, tz, speed, turn, dt) {
  const v = b.vel, s = Math.hypot(v.x, v.y, v.z) || 1, d = Math.hypot(tx, ty, tz) || 1;
  let ax = v.x / s, ay = v.y / s, az = v.z / s; tx /= d; ty /= d; tz /= d;
  const dot = clamp(ax * tx + ay * ty + az * tz, -1, 1), ang = Math.acos(dot), f = ang > 1e-4 ? Math.min(1, turn * dt / ang) : 1;
  ax += (tx - ax) * f; ay += (ty - ay) * f; az += (tz - az) * f; const l = Math.hypot(ax, ay, az) || 1, ns = s + (speed - s) * damp(2, dt);
  set(v, ax / l * ns, ay / l * ns, az / l * ns);
}
function keepIn(b, lim, lo, hi) {
  const p = b.pos, v = b.vel, e = Math.hypot(p.x / A, p.z / B);
  if (e > lim) { let gx = p.x / (A * A), gz = p.z / (B * B); const l = Math.hypot(gx, gz); gx /= l; gz /= l; const vn = v.x * gx + v.z * gz; if (vn > 0) { v.x -= gx * vn * 1.7; v.z -= gz * vn * 1.7; } p.x *= lim / e; p.z *= lim / e; }
  if (p.y < lo) { p.y = lo; v.y = Math.abs(v.y); } if (p.y > hi) { p.y = hi; v.y = -Math.abs(v.y); }
}
function retarget(M, b) {
  let best = 0, bs = 1e9; const human = M.auto ? null : M.st.humanId;
  for (const p of M.P) {
    if (p.hidden || p.stun > 0 || p.hitCd > 0 || (p.role === 'keeper' && M.R() < .7)) continue;
    let s = dist(p.pos, b.pos) * (.5 + M.R()) + (p.hasQuaffle ? 6 : 0) + (b.target === p.id ? 15 : 0);
    if (human !== null && M.P[human].role === 'beater' && p.team === M.P[human].team) s -= 14;   // a human Beater gets work to do
    if (s < bs) { bs = s; best = p.id; }
  }
  b.target = best; b.chaseT = 5 + M.R() * 4;
}
export function stepBludgers(M, dt) {
  for (let bi = 0; bi < 2; bi++) {
    const b = M.st.bludgers[bi]; copy(b.prev, b.pos); if (b.off || M.hold) continue; b.modeT -= dt; b.chaseT -= dt;
    if (M.st.phase === 'countdown') { b.pos.y = 7 + Math.sin(M.st.t * 3 + bi) * .6; continue; }
    if (b.mode === 'batted' && b.modeT <= 0) { b.mode = 'chase'; b.by = -1; retarget(M, b); }
    if (b.mode === 'cool' && b.modeT <= 0) { b.mode = 'chase'; retarget(M, b); }
    if (b.mode === 'chase' && (b.chaseT <= 0 || M.P[b.target].hitCd > 0)) { if (M.R() < .4) { b.mode = 'cool'; b.modeT = 2; } else retarget(M, b); }
    const tp = b.target === null ? null : M.P[b.target];
    if (b.mode === 'cool' || !tp) steerVel(b, b.vel.x + Math.sin(M.st.t * 1.3 + bi * 3) * 8, (22 - b.pos.y), b.vel.z + Math.cos(M.st.t + bi * 2) * 8, 20, 1.2, dt);
    else {
      const d = dist(tp.pos, b.pos), lt = d / 55;
      const tx = tp.pos.x + tp.vel.x * lt - b.pos.x, ty = tp.pos.y + tp.vel.y * lt - b.pos.y, tz = tp.pos.z + tp.vel.z * lt - b.pos.z;
      if (b.mode === 'batted') steerVel(b, tx, ty, tz, SPEED.bludger + 8, b.home, dt); else steerVel(b, tx, ty, tz, 29 * (b.spd || 1), 1.15, dt);
    }
    move(b, dt); keepIn(b, .97, 1, 58);
    for (const p of M.P) {
      if (p.hidden) continue; const d = segDist(b.prev, b.pos, p.pos); if (d > 4) { if (p.human && d > 9) b.near = false; continue; }
      if (p.stun > 0) continue;
      if (p.role === 'beater' && p.swingCd <= 0 && d < 3.2 && !(p.human && !M.auto) && !p.script && b.by !== p.team && M.st.phase !== 'ended') { p.swingCd = .5; if (M.R() < M.D[p.team].bat) { bat(M, p, b, aiBatTarget(M, p)); break; } }
      if (p.human && d < 3.5 && d > 1.3 && !b.near) { b.near = true; M.ev('nearMiss', { id: p.id }); }
      if (d < 3.6 && p.dodgeCd <= 0 && p.hitCd <= 0 && b.by !== p.team && b.mode !== 'cool' && (M.auto || !p.human) && !p.script) { p.dodgeCd = 2.5; if (M.R() < .4) { p.dodgeT = .55; p.dodgeDir = M.R() < .5 ? -1 : 1; p.knock.x -= Math.sin(p.yaw) * 14 * p.dodgeDir; p.knock.z += Math.cos(p.yaw) * 14 * p.dodgeDir; } }
      if (d < 1.25 && p.hitCd <= 0 && p.dodgeT <= 0 && M.st.phase === 'play' && b.mode !== 'cool' && !(b.mode === 'batted' && b.by === p.team)) {
        const own = p.anim === 'swing' && p.animT < .3; if (own) continue;
        M.ev('bludgerHit', { id: p.id, ball: bi }); M.stats.hits++;
        p.stun = b.mode === 'batted' ? 2 : 1.5; p.hitCd = 14; p.knock.x += b.vel.x * .3; p.knock.y += b.vel.y * .2; p.knock.z += b.vel.z * .3; p.eng *= .4;
        if (p.hasQuaffle) drop(M, p); setAnim(p, 'stunned');
        b.vel.x *= -.5; b.vel.z *= -.5; b.vel.y = 6; b.mode = 'cool'; b.modeT = 6; b.by = -1; break;
      }
    }
  }
}
export function aiBatTarget(M, p) {
  let best = null, bs = 1e9;
  for (let i = 0; i < 7; i++) { const o = M.P[(1 - p.team) * 7 + i]; if (o.stun > 0 || o.hidden) continue; const s = dist(o.pos, p.pos) + (o.hasQuaffle ? -8 : 0) + (o.hitCd > 0 ? 60 : 0) + (o.role === 'keeper' ? 20 : 0); if (s < bs) { bs = s; best = o; } }
  return best;
}
export function bat(M, p, b, target) {
  setAnim(p, 'swing'); p.swingCd = 1; b.mode = 'batted'; b.modeT = 2.6; b.by = p.team;
  const hum = p.human && !M.auto, sp = hum ? 52 : 46; b.home = hum ? 1.5 : .35;
  if (target) { const t = dist(target.pos, b.pos) / sp; b.target = target.id; solve(b.pos, target.pos.x + target.vel.x * t, target.pos.y + target.vel.y * t, target.pos.z + target.vel.z * t, sp, b.vel); }
  else { const c = Math.cos(p.aimPitch); b.target = null; set(b.vel, Math.cos(p.aimYaw) * c * sp, Math.sin(p.aimPitch) * sp, Math.sin(p.aimYaw) * c * sp); }
  if (!hum) { b.vel.x += (M.R() - .5) * 9; b.vel.y += (M.R() - .5) * 6; b.vel.z += (M.R() - .5) * 9; }
  M.ev('bat', { id: p.id, ball: M.st.bludgers.indexOf(b) }); M.stats.bats++;
}

// ---------- Snitch ----------
export function releaseSnitch(M) {
  const s = M.st.snitch, R = M.R; s.active = true; M.st.snitchReleased = true; M.sn.rel = M.st.clock;
  set(s.pos, (R() - .5) * 60, 30, (R() - .5) * 40); copy(s.prev, s.pos); set(s.vel, 0, 8, 0); pick(M); M.ev('snitchReleased');
}
function pick(M) { const R = M.R, n = M.sn, a = R() * 6.283, e = R() < .55 ? .86 : .3 + R() * .5; set(n.way, Math.cos(a) * A * e, 4 + R() * R() * 40, Math.sin(a) * B * e); n.wayT = 2 + R() * 4; n.dart = R() < .4; }
export const snitchPower = M => clamp(1.04 - (M.st.clock - M.sn.rel - 20) / 170, .42, 1);  // it tires, so a match always ends
// Round 5 for a human Seeker: darts are telegraphed (snitch.tell, ~0.4 s ahead), flight stays within a cone in front of the Seeker on
// easy / normal / Arcade / lessons, and snitch.path shows where it means to be over the next second or so. Spectating is unchanged.
const pb = { pos: v3(), vel: v3() };
export function stepSnitch(M, dt) {
  const s = M.st.snitch, n = M.sn; copy(s.prev, s.pos); if (!s.path) { s.path = []; s.tell = null; n.tellT = 0; n.tellD = v3(); n.tellO = { dir: n.tellD, t: 0 }; }
  if (!s.active) { s.path.length = 0; s.tell = null; return; }
  if (M.hold) return;
  const R = M.R, pw = snitchPower(M); n.wayT -= dt; n.panic -= dt; n.jinkT -= dt;
  let near = null, nd = 1e9;
  for (let k = 0; k < 2; k++) { const p = M.P[k * 7 + 6], d = dist(p.pos, s.pos); if (d < nd && p.stun <= 0 && !p.hidden) { nd = d; near = p; } }
  const E = M.snE, AS = M.A, hs = M.st.humanId !== null && !M.auto ? M.P[M.st.humanId] : null;
  // the cone is about the human Seeker whenever they are close, even if the rival is nearer
  const ref = hs && hs.role === 'seeker' && hs.stun <= 0 && dist(hs.pos, s.pos) < 35 ? hs : near && near.human && !M.auto ? near : null, hum = !!near && near.human && !M.auto;   // E: easier Snitch for a human on easy / Arcade (all 1 when spectating)
  const picked = n.wayT <= 0 || dist(n.way, s.pos) < 5; if (picked) pick(M);
  let dx = n.way.x - s.pos.x, dy = n.way.y - s.pos.y, dz = n.way.z - s.pos.z, sp = (n.dart ? 26 : 8) * E.snSpd, turn = 2.2; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  if (near && nd < 17) { // flee: away from the Seeker, with a sideways jink that changes every second or so
    if (n.jinkT <= 0) { n.jinkT = (.9 + R() * 1.1) / pw * E.snJink; n.jx = R() * 2 - 1; n.jy = (R() - .5) * 1.1; if (nd < 9 && R() < .18) { if (hum) { n.tellT = AS.tell; n.tellP = .4; } else n.panic = .4; } }
    const ax = (s.pos.x - near.pos.x) / nd, ay = (s.pos.y - near.pos.y) / nd, az = (s.pos.z - near.pos.z) / nd, w = 1 - nd / 22;
    const vl = Math.hypot(s.vel.x, s.vel.y, s.vel.z) || 1, vx = s.vel.x / vl, vy = s.vel.y / vl, vz = s.vel.z / vl;   // mostly straight on, so it can be tailed
    dx = dx * .25 + vx + ax * w * .7 - vz * n.jx * .75; dy = dy * .25 + vy * .7 + ay * w * .5 + n.jy * .6; dz = dz * .25 + vz + az * w * .7 + vx * n.jx * .75;
    sp = (23 + 9 * (1 - nd / 17)) * pw * E.snSpd; turn = (1.5 * pw + .3) * E.snTurn;
  }
  if (picked && n.dart && ref && n.tellT <= 0) { n.tellT = AS.tell; n.tellP = 0; }   // a sudden dash to a new spot is flagged too (no extra burst)
  if (n.tellT > 0) { n.tellT -= dt; if (n.tellT <= 0) { n.tellT = 0; if (n.tellP > 0) n.panic = n.tellP; } }
  if (n.panic > 0) { sp = SPEED.snitch * pw * E.snSpd; turn = 2.4 * E.snTurn; }
  // lean away from the walls, floor and roof so it skims the stands rather than hitting them
  const e = Math.hypot(s.pos.x / A, s.pos.z / B); if (e > .84) { const f = (e - .84) * 9; dx -= s.pos.x / A * f; dz -= s.pos.z / B * f; }
  if (s.pos.y < 4) dy += (4 - s.pos.y) * .6; if (s.pos.y > 48) dy -= (s.pos.y - 48) * .4;
  if (ref && AS.cone > -1) { // after the wall lean, so a wall can't turn it back past you either; never doubles back past the human: keep its heading within ~70 degrees of the Seeker's nose
    const cp = Math.cos(ref.pitch), fx = Math.cos(ref.yaw) * cp, fy = Math.sin(ref.pitch), fz = Math.sin(ref.yaw) * cp, L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    const c = dx * fx + dy * fy + dz * fz;
    if (c < AS.cone) { let px = dx - fx * c, py = dy - fy * c, pz = dz - fz * c, pl = Math.hypot(px, py, pz); if (pl < 1e-3) { px = -fz; py = 0; pz = fx; pl = Math.hypot(px, pz) || 1; }
      const k = Math.sqrt(1 - AS.cone * AS.cone) / pl; dx = fx * AS.cone + px * k; dy = fy * AS.cone + py * k; dz = fz * AS.cone + pz * k; }
    if (dist(ref.pos, s.pos) < 14) sp = Math.max(sp, Math.min(SPEED.snitch * pw, ref.speed * .95));   // keeps ahead rather than being overflown
  }
  if (n.tellT > 0) { const L = Math.hypot(dx, dy, dz) || 1; set(n.tellD, dx / L, dy / L, dz / L); n.tellO.t = n.tellT; s.tell = n.tellO; } else s.tell = null;
  // where it means to be: its current intent flown forward in 0.2 s steps (3 points on hard)
  const N = M.st.humanId !== null ? AS.pathN : 6, pz0 = n.tellT > 0 && n.tellP > 0, ps = pz0 ? SPEED.snitch * pw * E.snSpd : sp, pt = pz0 ? 2.4 * E.snTurn : turn; copy(pb.pos, s.pos); copy(pb.vel, s.vel);
  while (s.path.length < N) s.path.push(v3()); s.path.length = N;
  for (let k = 0; k < N; k++) { steerVel(pb, dx, dy, dz, ps, pt, .2); pb.pos.x += pb.vel.x * .2; pb.pos.y += pb.vel.y * .2; pb.pos.z += pb.vel.z * .2; copy(s.path[k], pb.pos); }
  steerVel(s, dx, dy, dz, sp, turn, dt); move(s, dt); keepIn(s, .96, 1.5, 56);
}
