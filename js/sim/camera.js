// Chase camera. It looks where the rider is aiming, so the screen centre is always the aim point and the broom swings into it.
import { HOOP_X } from '../config.js';
import { clamp, damp, wrap, v3, set } from './math.js';
export function createCameraRig() {
  let lift = 0, lead = 0, yaw = 0, pitch = 0, roll = 0, distN = 6, lag = v3(), fov = 70, shake = 0, kick = 0, id = null, time = 0, look = 0, tx = 0, ty = 20, tz = 0, spYaw = .8;
  const rig = {
    ballLook: false, baseFov: 70, follow: null,
    shake(a) { shake = Math.min(1.2, shake + a); },
    event(e, st) {
      const h = st.humanId; if (h === null) return;
      if (e.type === 'bludgerHit' && e.id === h) rig.shake(1); else if (e.type === 'bump' && e.id === h) rig.shake(.4);
      else if ((e.type === 'tackle' || e.type === 'steal') && (e.id === h || e.target === h)) rig.shake(.35); else if (e.type === 'nearMiss' && e.id === h) rig.shake(.15);
      else if (e.type === 'boostStart' && e.id === h) kick = 1; else if (e.type === 'bat' && e.id === h) rig.shake(.25);
    },
    reset() { id = null; },
    update(cam, st, a, dt) {
      time += dt; shake *= Math.exp(-4.5 * dt); kick *= Math.exp(-5 * dt);
      if (st.humanId === null) return spectate(cam, st, a, dt);
      const p = st.players[st.humanId], px = p.prev.x + (p.pos.x - p.prev.x) * a, py = p.prev.y + (p.pos.y - p.prev.y) * a, pz = p.prev.z + (p.pos.z - p.prev.z) * a;
      const far = id !== p.id || Math.hypot(px - rig.lx, py - rig.ly, pz - rig.lz) > 12; rig.lx = px; rig.ly = py; rig.lz = pz;
      if (far) { id = p.id; yaw = p.aimYaw; pitch = p.aimPitch; set(lag, 0, 0, 0); }
      let wy = p.aimYaw, wp = p.aimPitch;
      look += ((rig.ballLook ? 1 : 0) - look) * damp(7, dt);
      if (look > .01) {
        const s = st.snitch, b = p.role === 'seeker' && st.ui.snitchSeen ? s : st.quaffle, dx = b.pos.x - px, dy = b.pos.y - py, dz = b.pos.z - pz;
        if (!p.hasQuaffle) { wy += wrap(Math.atan2(dz, dx) - wy) * look; wp += (clamp(Math.atan2(dy, Math.hypot(dx, dz)), -.8, .8) - wp) * look; }
      }
      // quick-turn assist: lead the swing round towards a Snitch that got behind
      lead += ((st.ui.turnTo ? 1 : 0) - lead) * damp(5, dt);
      if (lead > .01) { const s = st.snitch; wy += wrap(Math.atan2(s.pos.z - pz, s.pos.x - px) - wy) * lead * .45; }
      const k = damp(look > .05 ? 8 : 16, dt); yaw += wrap(wy - yaw) * k; pitch += (wp - pitch) * k;
      roll += (clamp(p.bank, -1.2, 1.2) * .17 - roll) * damp(6, dt);
      const sp = p.speed, keeper = p.role === 'keeper';
      distN += ((keeper ? 7.6 : 5.4 + clamp(sp / 46, 0, 1) * 1.7) - distN) * damp(3, dt);
      // lag: the rider surges ahead and slides outward a little, then the camera catches up
      const kl = damp(4, dt); lag.x += (p.vel.x * .032 - lag.x) * kl; lag.y += (p.vel.y * .032 - lag.y) * kl; lag.z += (p.vel.z * .032 - lag.z) * kl;
      const cp = Math.cos(pitch), fx = Math.cos(yaw) * cp, fy = Math.sin(pitch), fz = Math.sin(yaw) * cp;
      const sideX = Math.sin(yaw) * p.yawRate * -.14, sideZ = Math.cos(yaw) * p.yawRate * .14;
      let cx = px - fx * distN - lag.x * 1.1 + sideX, cyy = py - fy * distN + 1.75 - lag.y * .8, cz = pz - fz * distN - lag.z * 1.1 + sideZ;
      // tail-locked on the Snitch: rise a little so it and its path sit above the rider's head, not behind it
      // Seeker close behind the Snitch: rise (along the camera's own up) just enough that the sight line to it clears the rider's
      // head with a margin, starting before the lock so it is already up when the lock begins; then tilt down a touch to keep the rider in frame.
      // In the camera frame: needs hc > top + d*(top - hs)/ds, ds = how far ahead it is, hs = how far above the rider it is.
      let want = 0; const ux = -Math.sin(pitch) * Math.cos(yaw), uy = Math.cos(pitch), uz = -Math.sin(pitch) * Math.sin(yaw);
      if (p.role === 'seeker' && st.snitch.active) {
        const s = st.snitch, rx = s.pos.x - px, ry = s.pos.y - py, rz = s.pos.z - pz, ds = rx * fx + ry * fy + rz * fz, hs = rx * ux + ry * uy + rz * uz;
        if ((st.ui.focus && st.ui.focus.locked) || (ds > 2 && Math.hypot(rx, ry, rz) < 20)) want = clamp(2.3 + distN * (2.3 - hs) / Math.max(ds, 3) - 1.75 * uy, 1.2, 4.5);
      }
      lift += (want - lift) * damp(4, dt); cx += ux * lift; cyy += uy * lift; cz += uz * lift;
      if (cyy < .9) cyy = .9;
      if (keeper && Math.abs(pz) < 18 && py < 32) { // guarding: stay on the Keeper's side of the hoops, closer in, so no post or ring blocks the view
        const hx = px > 0 ? HOOP_X : -HOOP_X, s = px >= hx ? 1 : -1, lim = hx + s * .8, gap = (px - lim) * s;
        if ((cx - lim) * s < 0 && gap > 0) { const f = gap / ((px - cx) * s); cx = lim; cz = pz + (cz - pz) * f; cyy = py + 1.3 + (cyy - py - 1.3) * f; }
      }
      const ce = Math.hypot(cx / 155, cz / 67); if (ce > 1) { cx /= ce; cz /= ce; }   // the stands begin 7 m outside the pitch
      const q2 = shake * shake * .45, vib = clamp((sp - 33) / 13, 0, 1) * .012;
      cam.position.set(cx + Math.sin(time * 61) * q2, cyy + Math.sin(time * 73 + 1) * q2 + Math.sin(time * 47) * vib, cz + Math.sin(time * 67 + 2) * q2);
      const tilt = Math.atan2(lift * .45, distN + 7);   // keeps the rider on screen while raised
      cam.up.set(0, 1, 0); cam.lookAt(cam.position.x + fx, cam.position.y + fy - tilt, cam.position.z + fz);
      cam.rotateZ(-roll + Math.sin(time * 53) * shake * .05);
      setFov(cam, rig.baseFov + (keeper ? 5 : 0) + clamp((sp - 18) / 28, 0, 1) * 15 + kick * 3 - st.ui.charge * 4, dt);
    },
  };
  function setFov(cam, want, dt) { fov += (want - fov) * damp(4, dt); if (Math.abs(cam.fov - fov) > .02) { cam.fov = fov; cam.updateProjectionMatrix(); } }
  // television-style camera for spectators: drifts along the touchline, framing the Quaffle
  function spectate(cam, st, a, dt) {
    const q = st.phase === 'ended' ? st.snitch : rig.follow !== null ? st.players[rig.follow] : st.quaffle; let x = q.pos.x, y = q.pos.y, z = q.pos.z;
    const first = id !== 'tv'; id = 'tv'; const k = first ? 1 : damp(2.6, dt);
    tx += (x + q.vel.x * .25 - tx) * k; ty += (y - ty) * k; tz += (z - tz) * k;
    let cx = tx * .86, cz = clamp(tz + 34, 20, 60); const ce = Math.hypot(cx / 155, cz / 67); if (ce > 1) { cx /= ce; cz /= ce; } const cy = clamp(ty + 11, 12, 48), kk = first ? 1 : damp(1.5, dt);
    cam.position.x += (cx - cam.position.x) * kk; cam.position.y += (cy - cam.position.y) * kk; cam.position.z += (cz - cam.position.z) * kk;
    cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); setFov(cam, 52, dt);
  }
  return rig;
}
