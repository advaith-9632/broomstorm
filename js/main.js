// Boots the view, owns the game state machine and the fixed-step loop.
import { createMatch, DEFAULTS, ARCADE_DEFAULTS } from './sim/index.js';
import { createCameraRig } from './sim/camera.js';
import { createInput } from './sim/input.js';

const url = new URLSearchParams(location.search), AUTO = url.get('auto') === '1', STEP = 1 / 60, errors = [];
const note = e => { if (errors.length < 30) errors.push(String(e && e.stack || e && e.message || e)); console.error(e); };
addEventListener('error', e => note(e.error || e.message)); addEventListener('unhandledrejection', e => note(e.reason));

const canvas = document.getElementById('view') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'view' }));
const uiRoot = document.getElementById('ui') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ui' }));
const store = { get(k) { try { return JSON.parse(localStorage.getItem('broomstorm') || '{}')[k]; } catch (e) { return undefined; } },
  set(k, v) { try { const o = JSON.parse(localStorage.getItem('broomstorm') || '{}'); o[k] = v; localStorage.setItem('broomstorm', JSON.stringify(o)); } catch (e) { /* private mode */ } } };

const rig = createCameraRig();
let view = null, match = null, mode = 'menu', lastOpts = { ...DEFAULTS }, lesson = null, lessonDone = false, acc = 0, last = 0, endT = 0, override = null, manual = false, unlocked = false, lostAt = -999;
const NONE = [];

const input = createInput(canvas, {
  gesture() { if (!unlocked && view) { unlocked = true; safe(() => view.audio.unlock()); } },
  pause() { if (performance.now() - lostAt < 300) return; if (mode === 'play') pause(); else if (mode === 'pause' && !['settings', 'howto'].includes(view.ui.current)) resume(); },
  lostLock() { lostAt = performance.now(); if (!AUTO) pause(); },
  blur() { if (!AUTO && mode === 'play' && match && match.state.humanId != null && !lesson) pause(); },  // spectating and lessons never pause themselves
  ballLook() { rig.ballLook = !rig.ballLook; },
});
function blurUi() { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }
function safe(fn) { try { return fn(); } catch (e) { note(e); } }

function start(opts, quiet) {
  if (opts && opts.tutorial) return startLesson(opts, quiet);
  lastOpts = { ...DEFAULTS, ...lastOpts, ...(opts || {}) }; delete lastOpts.tutorial; if (!opts || opts.seed === undefined) lastOpts.seed = (Math.random() * 1e9) | 0;
  // Arcade fills in its friendlier defaults for anything the caller did not choose
  if (opts && opts.mode === 'arcade') for (const k in ARCADE_DEFAULTS) if (opts[k] === undefined || opts[k] === null) lastOpts[k] = ARCADE_DEFAULTS[k];
  lesson = null; return begin(createMatch(lastOpts), quiet);
}
// A lesson is a normal match built by the sim's tutorial module; it never reaches the results screen.
function startLesson(o, quiet) {
  lesson = { lesson: o.tutorial || o.lesson, mode: o.mode === 'arcade' ? 'arcade' : 'classic' };
  return begin(createMatch({ home: lastOpts.home, away: lastOpts.away, tutorial: lesson.lesson, mode: lesson.mode, seed: 1 }), quiet);
}
function begin(m, quiet) {
  match = m; mode = 'play'; acc = 0; endT = 0; rig.reset(); rig.ballLook = false; manual = false; lessonDone = false; input.mode = m.state.opts.mode;
  safe(() => view.setMatch(match)); safe(() => view.ui.show('hud')); input.enable(true); blurUi(); if (!quiet) input.lock();
  return match;
}
function pause() { if (mode !== 'play' || match.state.phase === 'ended' || lessonDone) return; mode = 'pause'; input.enable(false); safe(() => view.ui.show('pause')); }
function resume() { if (mode !== 'pause') return; mode = 'play'; acc = 0; safe(() => view.ui.show('hud')); input.enable(true); blurUi(); input.lock(); }
function quit() { mode = 'menu'; match = null; lesson = null; lessonDone = false; input.enable(false); safe(() => view.setMatch(null)); safe(() => view.ui.show('menu')); }
function setting({ key, value }) {
  if (key === 'quality') safe(() => view.setQuality(value)); else if (key === 'sensitivity') input.sensitivity = +value || 1; else if (key === 'invertY') input.invertY = !!value;
  else if (key === 'volume') safe(() => view.audio.setVolume(+value)); else if (key === 'fov') rig.baseFov = +value || 70;
  store.set(key, value);
}

function simStep() {
  const st = match.state;
  match.step(override === 'ai' || st.humanId === null ? null : override ? override : input.sample(STEP));
  if (override && override.tab) override.tab = false;
}
function pushView(a, dt) {
  const st = match.state, ev = match.drainEvents(); st.ui.ballLook = rig.ballLook;
  if (!AUTO && input.wantsClick && st.humanId !== null && st.t > 1.5 && st.phase !== 'ended') st.ui.prompt = 'Left click to steer with the mouse';
  for (let i = 0; i < ev.length; i++) { const e = ev[i]; rig.event(e, st); if (e.type === 'roleChanged') rig.reset(); }
  rig.update(view.camera, st, a, dt); view.update(st, ev, a, dt); if (ev.length) view.audio.handle(ev, st); view.ui.hud(st, view.camera);
}
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000 || 0, dt = Math.min(.1, real); last = now;
  try {
    input.poll();
    if (mode === 'play') {
      if (!manual) {
        acc += dt; let n = 0; while (acc >= STEP && n < 6) { simStep(); acc -= STEP; n++; } if (acc > STEP) acc = 0;
        pushView(acc / STEP, dt);
        // lesson finished: free the mouse and the keys so the completion card can be used; keep the scene running
        if (lesson && !lessonDone && match.state.tutorial && match.state.tutorial.complete) { lessonDone = true; input.enable(false); }
        if (match.state.phase === 'ended') { endT += Math.min(1, real); if (endT > 5) { mode = 'results'; input.enable(false); view.ui.show('results', match.state); } }
      }
    } else if (mode === 'results' && match) { acc += dt; let n = 0; while (acc >= STEP && n < 6) { match.step(null); acc -= STEP; n++; } if (acc > STEP) acc = 0; match.drainEvents(); rig.update(view.camera, match.state, acc / STEP, dt); view.update(match.state, NONE, acc / STEP, dt); }
    else if (mode === 'menu') view.update(null, NONE, 1, dt);
    if (!manual) view.render(dt);
  } catch (e) { note(e); }
}

const q = window.__q = {
  get match() { return match; }, get view() { return view; }, get mode() { return mode; }, get camera() { return rig; }, input, errors, createMatch,
  start: o => start(o, true), tutorial: (l, m) => startLesson({ tutorial: l, mode: m }, true), get lesson() { return lesson; },
  // step(n): advance exactly n fixed steps and freeze real time until play(); ff(s): the same, in seconds. Both redraw nothing.
  step(n = 1) { manual = true; for (let i = 0; i < n; i++) { simStep(); if (i % 10 === 9 || i === n - 1) pushView(1, STEP * 10); } return match.state.phase; },
  ff(s) { manual = true; const n = Math.round(s * 60); for (let i = 0; i < n && match.state.phase !== 'ended'; i++) simStep(); rig.reset(); pushView(1, STEP); return match.state.phase; },
  play() { manual = false; acc = 0; },
  // setInput(obj) drives the human seat with a fixed input; setInput('ai') hands it to the computer; setInput(null) returns to the real devices.
  setInput(o) { override = o || null; },
  renderOnce() { if (match) { rig.update(view.camera, match.state, 1, STEP); view.update(match.state, NONE, 1, STEP); view.ui.hud(match.state, view.camera); } view.render(STEP); },
  pause(b = true) { if (b) pause(); else resume(); }, setRole(r) { match.setRole(r); }, quit,
};

(async () => {
  const quality = url.get('quality') || store.get('quality') || 'high';
  try {
    const mod = await import('./view/index.js'); view = await mod.createView({ canvas, uiRoot, quality });
  } catch (e) {
    // A dropped request while loading is usually transient: reload once before giving up.
    try { if (!sessionStorage.getItem('qRetry')) { sessionStorage.setItem('qRetry', '1'); location.reload(); return; } sessionStorage.removeItem('qRetry'); } catch { /* storage blocked */ }
    note(e); const d = document.createElement('p'); d.style.cssText = 'position:fixed;inset:0;margin:auto;height:4em;text-align:center;font:18px Georgia,serif'; d.textContent = 'The game could not start its 3D view. Try reloading, or use a recent version of Chrome, Edge or Safari.'; document.body.append(d); return; }
  try { sessionStorage.removeItem('qRetry'); } catch { /* storage blocked */ }
  for (const k of ['sensitivity', 'invertY', 'volume', 'fov']) { const v = store.get(k); if (v !== undefined) setting({ key: k, value: v }); }
  view.ui.on('start', o => start(o)); view.ui.on('resume', resume); view.ui.on('restart', () => lesson ? startLesson({ tutorial: lesson.lesson, mode: lesson.mode }) : start({}));
  view.ui.on('tutorial', o => { if (o && o.lesson) startLesson({ tutorial: o.lesson, mode: o.mode }); }); view.ui.on('quit', quit); view.ui.on('setting', setting);
  const o = {}; for (const k of ['home', 'away', 'role', 'difficulty', 'length', 'mode', 'tutorial']) if (url.get(k)) o[k] = url.get(k); if (url.get('seed')) o.seed = +url.get('seed'); if (url.get('snitch')) o.snitchPoints = +url.get('snitch'); if (url.get('fouls')) o.fouls = url.get('fouls') !== '0';
  if (AUTO || o.tutorial) start(o, true); else { safe(() => view.setMatch(null)); safe(() => view.ui.show('menu')); }
  requestAnimationFrame(t => { last = t; frame(t); });
})();
