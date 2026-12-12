// Broom flight model, shared by the human and the AI. Both steer by setting p.aimYaw / p.aimPitch; the broom chases that aim.
import { PITCH, SPEED, HOOPS, HOOP_X, HOOP_R } from '../config.js';
import { clamp, damp, wrap } from './math.js';
const A = PITCH.halfLength, B = PITCH.halfWidth;
export const ANIM_LEN = { throw: .5, catch: .4, tackle: .5, swing: .45, reach: .6, celebrate: 2.4 };
export const MAX_PITCH = 1.05;

export const newCtrl = () => ({ speed: -1, thr: 0, strafe: 0, climb: 0, boost: false, hover: false, wx: 0, wy: 0, wz: 0, turn: 1 });
export function resetCtrl(c) { c.speed = -1; c.thr = c.strafe = c.climb = c.wx = c.wy = c.wz = 0; c.boost = c.hover = false; c.turn = 1; }
export const setAnim = (p, a) => { p.anim = a; p.animT = 0; };

// Gentle turn-back at the edge, floor and ceiling. Moves heading and aim together so it reads as the broom leaning away.
function soften(p, dt) {
  const px = p.pos.x + p.vel.x * .9, pz = p.pos.z + p.vel.z * .9, e = Math.hypot(px / A, pz / B);
  if (e > .88) {
    const d = wrap(p.yaw - Math.atan2(pz / (B * B), px / (A * A)));
    if (Math.abs(d) < 1.75) {
      if (Math.abs(d) > .15 || !p.edge) p.edge = d >= 0 ? 1 : -1;
      const r = p.edge * clamp((e - .88) / .16, 0, 1.3) * 2.6 * dt;
      p.yaw += r; p.aimYaw += r;
    }
  } else p.edge = 0;
  const yp = p.pos.y + p.vel.y * .6;
  if (yp < 2.6 && p.pitch < .06) { const r = clamp((2.6 - yp) / 4, 0, 1) * 2.8 * dt; p.pitch += r; p.aimPitch = Math.min(.1, p.aimPitch + r); }
  const top = PITCH.ceiling - 2;
  if (yp > top && p.pitch > -.06) { const r = clamp((yp - top) / 5, 0, 1) * 2.4 * dt; p.pitch -= r; p.aimPitch = Math.max(-.1, p.aimPitch - r); }
}

export function fly(p, c, dt) {
  const stunned = p.stun > 0;
  if (stunned) { p.stun = Math.max(0, p.stun - dt); c.speed = 8; c.strafe = 0; c.climb = -.25; c.boost = false; c.hover = false; }
  p.dodgeT = Math.max(0, p.dodgeT - dt); p.dodgeCd -= dt; p.tackleCd -= dt; p.swingCd -= dt; p.hitCd -= dt; p.bumpCd -= dt; p.diveT -= dt;
  p.animT += dt;
  if (stunned) { if (p.anim !== 'stunned') setAnim(p, 'stunned'); }
  else if (p.anim !== 'fly' && p.animT > (ANIM_LEN[p.anim] || 0)) setAnim(p, 'fly');

  if (!c.hover) soften(p, dt);
  // boost meter
  p.boosting = c.boost && (p.boosting ? p.boost > 0 : p.boost > .15);
  p.boost = clamp(p.boost + (p.boosting ? -dt / 3.4 : dt / 7), 0, 1);
  p.braking = !c.hover && c.thr < 0;

  // steering
  const eng = p.eng;
  let maxTurn = c.hover ? 4.5 : Math.max(1.3, 2.95 - eng * .035) * (p.braking ? 1.35 : 1);
  maxTurn *= c.turn;   // the human Seeker's quick-turn assist; 1 for everyone else
  if (stunned) maxTurn = .45;
  const yr = clamp(wrap(p.aimYaw - p.yaw) * 5.5, -maxTurn, maxTurn);
  p.yawRate += (yr - p.yawRate) * damp(stunned ? 3 : 10, dt);
  p.yaw = wrap(p.yaw + p.yawRate * dt);
  const pm = stunned ? .5 : 1.9, pr = clamp((p.aimPitch * (c.hover ? .25 : 1) - p.pitch) * 5.5, -pm, pm);
  p.pitchRate += (pr - p.pitchRate) * damp(10, dt);
  p.pitch = clamp(p.pitch + p.pitchRate * dt, -MAX_PITCH, MAX_PITCH);

  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), v = p.vel;
  let bankT;
  if (c.hover) {
    const k = damp(6, dt); v.x += (c.wx - v.x) * k; v.y += (c.wy - v.y) * k; v.z += (c.wz - v.z) * k;
    p.eng = v.x * cy + v.z * sy; bankT = clamp((-v.x * sy + v.z * cy) * .045, -.9, .9);
  } else {
    // engine speed: cruise / fast / boost / brake, with gravity helping dives and costing climbs
    let want = c.speed >= 0 ? c.speed : c.thr > 0 ? SPEED.cruise + (SPEED.max - SPEED.cruise) * c.thr : SPEED.cruise * (1 + c.thr);
    if (p.boosting) want = SPEED.boost;
    if (p.hasQuaffle) want *= .95;
    want += (sp < 0 ? -sp * 10 : -sp * 7) * Math.min(1, want / 20);
    want = Math.max(0, want - Math.abs(p.yawRate) * 2.6 * Math.min(1, want / 25));
    const diff = want - eng, acc = diff > 0 ? (p.boosting ? 30 : 15) : (p.braking || c.speed >= 0 ? 32 : 9);
    p.eng += clamp(diff * 3, -acc, acc) * dt;
    const st = c.strafe * 11, cl = c.climb * 12;
    const wx = cy * cp * p.eng - sy * st, wy = sp * p.eng + cl, wz = sy * cp * p.eng + cy * st;
    const k = damp(stunned ? 1.6 : p.braking ? 6 : p.boosting ? 3.4 : 4.4, dt);
    v.x += (wx - v.x) * k; v.y += (wy - v.y) * k; v.z += (wz - v.z) * k;
    bankT = 1.25 * Math.tanh(p.yawRate * Math.max(4, p.eng) * .022) + c.strafe * .38;
  }
  p.bank += (bankT - p.bank) * damp(7, dt);
  p.roll = p.bank;
  if (p.dodgeT > 0) { const u = 1 - p.dodgeT / .55; p.roll += p.dodgeDir * Math.PI * 2 * (u * u * (3 - 2 * u)); }
  if (stunned) p.roll += Math.sin(p.stun * 8) * Math.min(.9, p.stun * .6);

  // knock impulse (hits, dodges, dives) decays on its own
  const k = p.knock, kd = Math.exp(-4 * dt); k.x *= kd; k.y *= kd; k.z *= kd;
  const pos = p.pos; pos.x += (v.x + k.x) * dt; pos.y += (v.y + k.y) * dt; pos.z += (v.z + k.z) * dt;

  // hard limits behind the soft ones
  const e = Math.hypot(pos.x / A, pos.z / B);
  if (e > .94) {
    let gx = pos.x / (A * A), gz = pos.z / (B * B); const l = Math.hypot(gx, gz); gx /= l; gz /= l;
    const vn = v.x * gx + v.z * gz;
    if (vn > 0) { const f = vn * clamp((e - .94) / .06, 0, 1) * (e >= 1 ? 1 : .25); v.x -= gx * f; v.z -= gz * f; }
    if (e > 1) { pos.x /= e; pos.z /= e; }
  }
  if (pos.y < PITCH.floor) { pos.y = PITCH.floor; if (v.y < 0) v.y = 0; if (k.y < 0) k.y = 0; }
  if (pos.y > PITCH.ceiling) { pos.y = PITCH.ceiling; if (v.y > 0) v.y = 0; }
  let hit = 0;
  if (Math.abs(Math.abs(pos.x) - HOOP_X) < 4) hit = hoopPush(p);
  p.speed = Math.hypot(v.x, v.y, v.z);
  return hit;
}

// Poles and ring rims: push out and slide round. Returns the impact speed.
function hoopPush(p) {
  const pos = p.pos, v = p.vel, hx = pos.x > 0 ? HOOP_X : -HOOP_X, dx = pos.x - hx; let hit = 0;
  for (let i = 0; i < 3; i++) {
    const h = HOOPS[i], dz = pos.z - h.z, dy = pos.y - h.y; let nx = 0, ny = 0, nz = 0, d = 9;
    if (dy < -HOOP_R) { d = Math.hypot(dx, dz) || .01; nx = dx / d; nz = dz / d; }
    else { const r = Math.hypot(dy, dz) || .01, q = r - HOOP_R; d = Math.hypot(dx, q) || .01; nx = dx / d; ny = q / d * dy / r; nz = q / d * dz / r; }
    if (d < .95) {
      const o = .95 - d; pos.x += nx * o; pos.y += ny * o; pos.z += nz * o;
      const vn = v.x * nx + v.y * ny + v.z * nz;
      if (vn < 0) { hit = Math.max(hit, -vn); v.x -= nx * vn * 1.25; v.y -= ny * vn * 1.25; v.z -= nz * vn * 1.25; p.eng *= .85; }
    }
  }
  return hit;
}
