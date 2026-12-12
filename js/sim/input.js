// Mouse (pointer lock), keyboard and gamepad, folded into the plain input object that match.step() takes.
import { clamp, damp } from './math.js';
const GAME_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'KeyC', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyV', 'KeyX']);
export function createInput(canvas, hooks) {
  const keys = new Set(), out = { mx: 0, my: 0, steerX: 0, steerY: 0, thr: 0, strafe: 0, climb: 0, boost: false, fire: false, pass: false, act: false, tab: false, dodge: 0, level: false, one: false, tap: false };
  let px = 0, py = 0, lmb = false, rmb = false, tab = false, free = false, retry = 0, clicked = false, keySteer = false, fx = 0, fy = 0, active = false, wantLock = false, locked = false, padPrev = [], dodge = 0, lastMouse = -9, tapped = false, quietUntil = 0, exitAt = -1e4, tries = 0;
  // mode 'arcade': arrows steer, Space is the one context action (never climb), mouse and other keys do nothing
  const inp = { out, sensitivity: 1, invertY: false, mode: 'classic', get locked() { return locked; }, get usingPad() { return pad !== null; },
    enable(on) { active = on; wantLock = on; px = py = fx = fy = 0; tries = 0; clearTimeout(retry); if (!on) { keys.clear(); lmb = rmb = tab = false; px = py = fx = fy = 0; if (document.pointerLockElement) { quietUntil = performance.now() + 400; document.exitPointerLock(); } } },
    get wantsClick() { return active && wantLock && !locked && !free && pad === null && !keySteer && inp.mode !== 'arcade'; },
    lock(click) { // call from a click; falls back to steering by cursor position if the browser refuses
      // a refusal straight after Escape is normal: wait and try once more, and only give up on the mouse if a real click is refused
      if (inp.mode === 'arcade') return;
      wantLock = true; clicked = !!click; if (locked) return; if (!canvas.requestPointerLock) { free = true; return; }
      try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(refused); } catch (e) { refused(); }
    },
    // sample once per simulation step
    sample(dt) {
      const k = 1 - Math.exp(-34 * dt); out.mx = px * k; out.my = py * k; px -= out.mx; py -= out.my;
      const K = c => keys.has(c); out.tap = tapped; tapped = false;   // tap: any click since the last step, even the one that took pointer lock
      if (inp.mode === 'arcade') {
        out.mx = out.my = out.thr = out.strafe = out.climb = 0; out.boost = out.fire = out.pass = out.act = out.level = false; out.dodge = 0; out.tab = tab = false; dodge = 0;
        out.steerX = (K('ArrowRight') ? 1 : 0) - (K('ArrowLeft') ? 1 : 0); out.steerY = (K('ArrowUp') ? 1 : 0) - (K('ArrowDown') ? 1 : 0); out.one = K('Space') || K('Enter');
        if (pad) { out.steerX = clamp(out.steerX + pad.x * 1.1, -1.2, 1.2); out.steerY = clamp(out.steerY - pad.y, -1.2, 1.2); out.one = out.one || pad.a || pad.xb; }
        return out;
      }
      out.one = false;
      out.steerX = (K('ArrowRight') ? 1 : 0) - (K('ArrowLeft') ? 1 : 0);
      let up = (K('ArrowUp') ? 1 : 0) - (K('ArrowDown') ? 1 : 0); out.steerY = up;
      if (free && !locked) { out.steerX += dead(fx, .12) * 1.1; out.steerY += dead(-fy, .12) * 1.1 * (inp.invertY ? -1 : 1); }
      out.thr = (K('KeyW') ? 1 : 0) - (K('KeyS') ? 1 : 0); out.strafe = (K('KeyD') ? 1 : 0) - (K('KeyA') ? 1 : 0);
      out.climb = (K('Space') ? 1 : 0) - (K('KeyC') || K('KeyX') ? 1 : 0);
      out.boost = K('ShiftLeft') || K('ShiftRight'); out.fire = lmb || K('KeyF') || K('Enter'); out.pass = rmb || K('KeyQ'); out.act = K('KeyE');
      out.level = performance.now() - lastMouse > 1500 && !locked; out.tab = tab; tab = false; out.dodge = dodge; dodge = 0;
      if (pad) {
        out.steerX = clamp(out.steerX + pad.x * 1.1, -1.2, 1.2); out.steerY = clamp(out.steerY - pad.y * (inp.invertY ? -1 : 1), -1.2, 1.2); out.strafe = clamp(out.strafe + pad.rx, -1, 1); out.climb = clamp(out.climb - pad.ry, -1, 1);
        out.thr = clamp(out.thr + pad.rt - pad.lt, -1, 1); out.boost = out.boost || pad.a; out.fire = out.fire || pad.xb; out.pass = out.pass || pad.b; out.act = out.act || pad.yb;
      }
      out.steerX = clamp(out.steerX, -1.2, 1.2); out.steerY = clamp(out.steerY, -1.2, 1.2);
      return out;
    },
    // once per drawn frame
    poll() {
      pad = null; if (!navigator.getGamepads) return; let g = null; for (const x of navigator.getGamepads()) if (x && x.connected && x.mapping === 'standard') { g = x; break; } if (!g) return;
      const b = i => g.buttons[i] ? g.buttons[i].value : 0, hit = i => { const d = b(i) > .5, e = d && !padPrev[i]; padPrev[i] = d; return e; };
      P.x = curve(g.axes[0]); P.y = curve(g.axes[1]); P.rx = dead(g.axes[2], .2); P.ry = dead(g.axes[3], .2); P.lt = b(6); P.rt = b(7); P.a = b(0) > .5; P.b = b(1) > .5; P.xb = b(2) > .5; P.yb = b(3) > .5; pad = P;
      if (hit(4)) dodge = -1; if (hit(5)) dodge = 1; if (hit(8)) tab = true; if (hit(11)) hooks.ballLook(); if (hit(9)) hooks.pause();
      if (!active) { P.x = P.y = 0; }
    },
  };
  const P = {}; let pad = null;
  function refused() { if (locked || !active) return; if (clicked && performance.now() > exitAt + 2500) { free = true; return; } clicked = false; if (tries++ > 0) return; clearTimeout(retry); retry = setTimeout(() => { if (active && wantLock && !locked) inp.lock(); }, 1350); }
  function dead(v, d) { v = v || 0; const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * Math.min(1, (a - d) / (1 - d)); }
  function curve(v) { v = dead(v, .14); return v * (.45 + .55 * Math.abs(v)); }

  addEventListener('keydown', e => {
    hooks.gesture();
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) hooks.pause(); return; }
    if (e.metaKey) { keys.clear(); return; } if (!active) return;   // macOS drops key-up events while Cmd is down
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code.startsWith('Arrow')) keySteer = true;
    if (e.code === 'Tab') tab = true; else if (e.code === 'KeyV') hooks.ballLook(); else keys.add(e.code);
  });
  addEventListener('keyup', e => { if (e.key === 'Meta') keys.clear(); else keys.delete(e.code); });
  addEventListener('mousemove', e => {
    if (!active) return;
    if (locked) { // ignore the odd huge jump some browsers report just after locking
      const mx = e.movementX, my = e.movementY; if (Math.abs(mx) > 400 || Math.abs(my) > 400) return;
      const s = .0021 * inp.sensitivity; px += mx * s; py -= my * s * (inp.invertY ? -1 : 1); lastMouse = performance.now();
    } else if (free) { fx = clamp((e.clientX / innerWidth - .5) * 2.2, -1, 1); fy = clamp((e.clientY / innerHeight - .5) * 2.2, -1, 1); }
  });
  addEventListener('mousedown', e => {
    hooks.gesture(); if (!active) return; tapped = true;
    if (!locked && wantLock && (e.target === canvas || e.target === document.body)) { inp.lock(true); if (!free) return; }
    if (e.button === 0) lmb = true; else if (e.button === 2) rmb = true;
  });
  addEventListener('mouseup', e => { if (e.button === 0) lmb = false; else if (e.button === 2) rmb = false; });
  addEventListener('contextmenu', e => { if (active) e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === canvas; if (locked) { free = false; px = py = 0; }
    if (was && !locked) exitAt = performance.now();
    if (was && !locked && active && performance.now() > quietUntil) hooks.lostLock();
  });
  document.addEventListener('pointerlockerror', refused);
  addEventListener('blur', () => { keys.clear(); lmb = rmb = false; hooks.blur(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) hooks.blur(); });
  return inp;
}
