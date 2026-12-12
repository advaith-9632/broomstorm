// Interactive lessons (Round 4). createMatch({ tutorial: lesson, mode }) builds a normal match and hands it to this module,
// which hides the riders a lesson does not need, scripts the rest and checks each step's goal. All instruction text lives here.
// Keys use '|' between separate key chips; [Key] inside text is drawn as a chip by the view.
import { HOOPS, HOOP_X } from '../config.js';
import { clamp, v3, set, copy, dist } from './math.js';
import { give, passTo, release, solve } from './balls.js';
import { setAnim } from './flight.js';
import { hover, LEVELS } from './ai.js';

export const LESSONS = {
  flying: { role: 'chaser', title: 'Flying' }, chaser: { role: 'chaser', title: 'Chaser' }, keeper: { role: 'keeper', title: 'Keeper' },
  beater: { role: 'beater', title: 'Beater' }, seeker: { role: 'seeker', title: 'Seeker' },
};
const INTRO = { flying: 'Turning, climbing, diving, boosting and stopping.', chaser: 'Catching, passing and scoring with the Quaffle.', keeper: 'Getting in front of shots and diving to save them.',
  beater: 'Hitting Bludgers away from your team and at the other team.', seeker: 'Finding, chasing and catching the Golden Snitch.' };
export const LESSON_ORDER = ['flying', 'chaser', 'keeper', 'beater', 'seeker'];

const FLY_C = [['Mouse ←→', 'Turn'], ['Mouse ↑↓', 'Climb / dive'], ['W|Shift', 'Speed / boost']], FLY_A = [['←|→', 'Turn'], ['↑|↓', 'Climb / dive']];
const KEEP_C = [['A|D', 'Slide'], ['Space|C', 'Up / down'], ['Left click', 'Dive']], KEEP_A = [['←|→', 'Slide'], ['↑|↓', 'Up / down'], ['Space', 'Dive']];
const STEPS = {
  flying: [
    { c: 'Move the mouse left or right to turn through the three glowing rings. [W] flies faster, [S] slower.', a: 'Steer through the three glowing rings with [←] and [→]. Let go of the arrows and the broom heads for the next ring by itself.',
      kc: [['Mouse ←→', 'Turn'], ['W', 'Faster'], ['S', 'Slower']], ka: [['←|→', 'Turn']] },
    { c: 'Move the mouse up to climb to the high ring, then down to dive through the low one.', a: 'Climb to the high ring with [↑], then dive through the low one with [↓].',
      kc: [['Mouse ↑↓', 'Climb / dive'], ['Mouse ←→', 'Turn']], ka: [['↑|↓', 'Climb / dive']] },
    { c: 'Fly the long line of rings and hold [Shift] to boost. The boost bar refills by itself.', a: 'Fly the long line of rings. On long straights the broom boosts by itself.',
      kc: [['Shift', 'Boost'], ['Mouse ←→', 'Turn']], ka: FLY_A },
    { c: 'Brake with [S] and come to a stop on the marker.', a: 'Let go of the arrows: the broom glides to the marker and stops on it.',
      kc: [['S', 'Brake'], ['Mouse ←→', 'Turn']], ka: [['←|→', 'Turn']] },
  ],
  chaser: [
    { c: 'Your team-mate is passing you the Quaffle. Fly at the ball: you catch it just by touching it.', a: 'Your team-mate is passing you the Quaffle. Fly at the ball: you catch it just by touching it.', kc: FLY_C, ka: FLY_A },
    { c: 'Pass it back: [Right click] throws to the team-mate nearest the middle of your view.', a: 'Pass it back: tap [Space] to throw to your team-mate.',
      kc: [['Right click|Q', 'Pass']], ka: [['Space', 'Tap to pass']] },
    { c: 'Score past the Keeper: fly at the hoops, hold [Left click] to wind up, aim at a ring with the mouse and let go.', a: 'Score past the Keeper: fly at the hoops, hold [Space] and let go. The ball goes for the ring furthest from the Keeper.',
      kc: [['Left click', 'Hold, release to shoot'], ['Mouse ←→', 'Aim']], ka: [['Space', 'Hold, release to shoot']] },
  ],
  keeper: [
    { c: 'Block the shot! Slide in front of the ball with [A] [D] and [Space] [C]. [Left click] dives at it.', a: 'Block the shot! Slide with [←] [→], rise and drop with [↑] [↓]. [Space] dives at the ball.', kc: KEEP_C, ka: KEEP_A },
    { c: 'Another slow one, at a different ring. Watch the ring around the ball.', a: 'Another slow one, at a different ring. Watch the ring around the ball.', kc: KEEP_C, ka: KEEP_A },
    { c: 'Now a shot at full speed. Get in line early and dive with [Left click].', a: 'Now a shot at full speed. Get in line early and dive with [Space].', kc: KEEP_C, ka: KEEP_A },
  ],
  beater: [
    { c: 'A Bludger is after your team-mate. Turn with the mouse to face it and press [Left click] to hit it when its ring lights up.', a: 'A Bludger is after your team-mate. Get in its way and press [Space] when its ring lights up.',
      kc: [['Mouse ←→', 'Turn'], ['Left click', 'Hit']], ka: [['←|→', 'Turn'], ['Space', 'Hit']] },
    { c: 'This one is coming for you. Face the other team\'s Chaser and hit it: your swing aims at whoever is in front of you.', a: 'This one is coming for you. Face the other team\'s Chaser and press [Space]: your swing aims at whoever is in front of you.',
      kc: [['Mouse ←→', 'Face the target'], ['Left click', 'Hit']], ka: [['←|→', 'Face the target'], ['Space', 'Hit']] },
  ],
  seeker: [
    { c: 'Find the Snitch: move the mouse to turn until its gold ring is in front of you.', a: 'Find the Snitch: turn with the arrows until its gold ring is in front of you.', kc: [['Mouse ←→', 'Turn'], ['Mouse ↑↓', 'Climb / dive']], ka: FLY_A },
    { c: 'Chase it. Get close behind it and your broom locks on: it matches the Snitch\'s speed and the grab meter fills.', a: 'Chase it. Get close behind it and your broom locks on and follows it. The grab meter fills while you are locked on.', kc: FLY_C, ka: FLY_A },
    { c: 'Meter full! Get close and press [Left click] to grab it.', a: 'Meter full! Get close and press [Space] to grab it.', kc: [['Left click', 'Grab'], ['W|Shift', 'Speed / boost']], ka: [['Space', 'Grab']] },
  ],
};
const AGAIN = { goal: 'It went in. Here comes another one.', hit: 'Ouch! Try that again.', miss: 'Missed. Here it comes again.' };

export function createTutorial(M, lesson, api) {
  const st = M.st, P = M.P, q = M.q, arcade = st.opts.mode === 'arcade', me = P[st.humanId], list = STEPS[lesson], tmp = v3(), aim = v3();
  const S = st.tutorial = { lesson, title: LESSONS[lesson].title, step: 0, steps: list.length, text: '', keys: [], progress: 0, stepDone: false, complete: false, gates: [], marker: null, note: null,
    ready: false, armed: false, beat: 0, intro: INTRO[lesson] };
  const T = { stop: false, steerTo: () => null, pre, post, frozen, goal: () => {}, caught: () => {}, onEvent: () => {} };
  let doneT = 0, t = 0, armT = 0, beatLen = 2, acted = false;   // t: seconds since the step was armed
  // Pacing (Round 5): frozen until the player presses Space or clicks; then each step has a read beat (scene holds, nothing counts);
  // a step can only be ticked once armed, and in its first 1.5 s only if the player has done something.
  const pressed = i => !!i && !!(i.one || i.fire || i.tap || i.pass || (i.climb || 0) > 0);
  const moved = i => !!i && (pressed(i) || i.act || i.boost || Math.abs(i.mx || 0) + Math.abs(i.my || 0) > .002 || Math.abs(i.steerX || 0) + Math.abs(i.steerY || 0) + Math.abs(i.thr || 0) + Math.abs(i.strafe || 0) + Math.abs(i.climb || 0) > .1);
  function frozen(i) { if (S.ready) return false; if (pressed(i)) { S.ready = true; startBeat(); } return true; }
  function startBeat() { S.armed = false; S.beat = 0; M.hold = true; beatLen = clamp(1.6 + S.text.length * .018, 2, 4); armT = -beatLen; }
  const say = i => { const s = list[i]; S.text = arcade ? s.a : s.c; S.keys = arcade ? s.ka : s.kc; };
  function done() { if (S.stepDone || S.complete || !S.armed || !(acted || armT >= 1.5)) return; S.stepDone = true; S.progress = 1; S.note = null; doneT = 0; M.ev('tutStep', { step: S.step }); }
  const hideBall = b => { b.off = b.hidden = true; set(b.pos, 0, -60, 0); copy(b.prev, b.pos); set(b.vel, 0, 0, 0); };
  const place = (p, x, y, z, yaw) => { api.place(p, x, y, z, yaw); p.boost = 1; p.hitCd = 0; p.anim = 'fly'; p.animT = 0; };
  const keepAt = (p, x, y, z, fx, fz, max = 14) => { hover(p, x, y, z, max, fx, fz); p.dodgeCd = 9; };
  const flyTo = (p, x, y, z, sp) => { const dx = x - p.pos.x, dy = y - p.pos.y, dz = z - p.pos.z; p.aimYaw = Math.atan2(dz, dx); p.aimPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -.8, .8); p.ctrl.speed = sp; p.dodgeCd = 9; };
  const giveBall = p => { copy(q.pos, p.pos); copy(q.prev, p.pos); set(q.vel, 0, 0, 0); give(M, p, true); };

  // only the riders a lesson uses are shown; the rest are parked and skipped by every system
  const use = { flying: [], chaser: [0, 10], keeper: [7], beater: [0, 7], seeker: [] }[lesson];
  for (const p of P) if (p !== me && !use.includes(p.id)) { p.hidden = true; place(p, -100, 1.2, (p.id - 7) * 3, 0); }   // parked well inside the pitch so the bounds never nudge them
  for (const id of use) if (id !== 10) P[id].script = true;
  if (lesson !== 'chaser' && lesson !== 'keeper') hideBall(q);
  if (lesson !== 'beater') hideBall(st.bludgers[0]); hideBall(st.bludgers[1]);
  M.snE = { snSpd: .45, snTurn: .55, snJink: 2.2 };
  M.D[1] = LEVELS.lazy;
  st.snitchIn = 0;

  const L = { flying, chaser, keeper, beater, seeker }[lesson]();
  say(0); L.enter(0);

  function pre(dt, inp) {
    st.clock = 0;
    if (!S.armed) { // read beat: the scripted riders hover where they are
      armT += dt; S.beat = clamp(1 + armT / beatLen, 0, 1);
      for (const p of P) if (p.script) keepAt(p, p.pos.x, p.pos.y, p.pos.z, me.pos.x, me.pos.z, 4);
      if (armT >= 0) { S.armed = true; S.beat = 1; M.hold = false; armT = 0; t = 0; acted = false; if (L.arm) L.arm(S.step); }
      return;
    }
    armT += dt; t += dt; if (moved(inp)) acted = true; L.pre(dt);
  }
  function post(dt) {
    if (!S.stepDone && !S.complete && S.armed) L.post(dt);
    if (S.stepDone) {
      doneT += dt;
      if (doneT >= 1.2) {
        S.stepDone = false;
        if (S.step + 1 >= S.steps) { S.complete = true; M.ev('tutComplete', { lesson }); }
        else { S.step++; S.progress = 0; t = 0; say(S.step); L.enter(S.step); startBeat(); }
      }
    }
  }

  // ---------- 1. Flying: rings, a boost, then stop on a marker ----------
  function flying() {
    const G = [[-45, 18, 0], [-12, 18, 12], [18, 18, -6], [48, 30, -8], [76, 15, 4], [70, 18, 38], [30, 18, 42], [-20, 18, 40]], GROUP = [[0, 1, 2], [3, 4], [5, 6, 7]];
    const start = [-75, 18, 0], MK = v3(-62, 18, 40); let boostT = 0, nagged = false;
    S.gates = G.map((g, i) => { const a = i ? G[i - 1] : start, b = G[i + 1] || g, c = G[i + 1] ? a : G[i - 1]; return { pos: v3(g[0], g[1], g[2]), yaw: Math.atan2(b[2] - c[2], b[0] - c[0]), r: 4.5, state: 'later' }; });
    place(me, start[0], start[1], start[2], 0); me.eng = 10; set(me.vel, 10, 0, 0);
    const group = () => GROUP[S.step] || [];
    const next = () => { for (const i of group()) if (S.gates[i].state !== 'done') return i; return -1; };
    const mark = () => { const n = next(); for (let i = 0; i < S.gates.length; i++) if (S.gates[i].state !== 'done') S.gates[i].state = i === n ? 'next' : 'later'; };
    T.steerTo = () => { const n = next(); return n >= 0 ? S.gates[n].pos : S.marker ? S.marker.pos : null; };
    function crossed(g) {
      const nx = Math.cos(g.yaw), nz = Math.sin(g.yaw), a = (me.prev.x - g.pos.x) * nx + (me.prev.z - g.pos.z) * nz, b = (me.pos.x - g.pos.x) * nx + (me.pos.z - g.pos.z) * nz;
      if (dist(me.pos, g.pos) < g.r * .8) return true;
      if (a * b > 0 || a === b) return false; const f = a / (a - b);
      return Math.hypot(me.prev.x + (me.pos.x - me.prev.x) * f - g.pos.x, me.prev.y + (me.pos.y - me.prev.y) * f - g.pos.y, me.prev.z + (me.pos.z - me.prev.z) * f - g.pos.z) < g.r + 1.5;
    }
    return {
      enter(i) { boostT = 0; nagged = false; T.stop = i === 3; S.marker = i === 3 ? { pos: MK } : null; mark(); },
      pre() {},
      post(dt) {
        const gr = group();
        if (gr.length) {
          // passing a later ring of the same step counts the ones before it too
          for (let k = 0; k < gr.length; k++) if (S.gates[gr[k]].state !== 'done' && crossed(S.gates[gr[k]])) for (let j = 0; j <= k; j++) S.gates[gr[j]].state = 'done';
          mark(); const n = gr.filter(i => S.gates[i].state === 'done').length;
          if (me.boosting) boostT += dt;
          const needBoost = S.step === 2 && !arcade && boostT < .4;
          S.progress = n / gr.length * (needBoost ? .9 : 1);
          if (n === gr.length) { if (!needBoost) done(); else if (!nagged) { nagged = true; S.note = 'Now hold [Shift] to boost!'; S.text = 'Now hold [Shift] to boost!'; } }
        } else {
          const d = dist(me.pos, MK); S.progress = clamp(1 - d / 60, 0, .95);
          if (d < 7 && me.speed < 3.5) done();
        }
      },
    };
  }

  // ---------- 2. Chaser: catch a pass, pass back, score ----------
  function chaser() {
    const mate = P[0], keeper = P[10]; let pt = 0, looseT = 0, keepT = 0;
    place(me, -30, 18, 0, 0); place(mate, -5, 19, -16, Math.PI * .8); place(keeper, HOOP_X - 3.5, 19, 0, Math.PI);
    T.onEvent = e => { if (e.type === 'save' && e.id === keeper.id) S.note = 'Saved! Aim for a ring away from the Keeper.'; };
    T.goal = (team, id) => { if (S.step === 2 && id === me.id && !S.stepDone) { done(); S.note = null; } };
    const reclaim = (to, dt) => { // a stray ball comes back after a moment
      looseT = q.holder === null && q.mode === 'loose' ? looseT + dt : 0; keepT = q.holder === keeper.id ? keepT + dt : 0;
      if (looseT > 2.5 || keepT > 1.5 || (q.holder === null && q.modeT > 4)) { giveBall(to); pt = 0; looseT = keepT = 0; }
    };
    return {
      enter(i) { pt = 0; if (i === 0) giveBall(mate); },
      pre(dt) {
        pt += dt;
        // the team-mate shadows you a little ahead and to the side, facing you
        const d = 1, sx = clamp(me.pos.x + 12 * d, -100, 100), sz = clamp(me.pos.z - 16, -42, 42);
        keepAt(mate, sx, clamp(me.pos.y + 1, 8, 40), sz, me.pos.x, me.pos.z, 30);
        if (q.holder === mate.id && pt > (S.step === 0 ? 1.6 : .6) && !S.stepDone && S.step !== 1) { passTo(M, mate, me); pt = 0; }
      },
      post(dt) {
        if (S.step === 0) { S.progress = q.holder === me.id ? 1 : .3; if (q.holder === me.id) done(); else reclaim(mate, dt); }
        else if (S.step === 1) { if (q.holder === mate.id) done(); else if (q.holder !== me.id) reclaim(me, dt); }
        else { S.progress = q.holder === me.id ? .5 : S.progress; reclaim(me, dt); }
      },
    };
  }

  // ---------- 3. Keeper: three shots, slow then normal ----------
  function keeper() {
    const sh = P[7], Z = [0, -12, 8], HO = [1, 2, 0], SP = [19, 22, 31], X0 = -60, SHOOT_X = -HOOP_X + 28; let state = 'wait', st0 = 0, saves = 0, resetT = -1;
    place(me, -HOOP_X + 3.6, 19, 0, 0);
    const reset = () => { const i = S.step; place(sh, X0, 19, Z[i], Math.PI); giveBall(sh); state = 'wait'; st0 = 0; resetT = -1; };
    T.onEvent = e => { if (e.type === 'save' && e.id === me.id && !S.stepDone && state === 'shot') { saves++; done(); state = 'over'; } };
    T.goal = () => { if (!S.stepDone && state === 'shot') { S.note = AGAIN.goal; state = 'over'; resetT = 1.6; } };
    return {
      enter() { reset(); S.note = null; },
      pre(dt) {
        st0 += dt; const i = S.step, h = HOOPS[HO[i]];
        if (state === 'wait') { keepAt(sh, X0, 19, Z[i], -HOOP_X, h.z); if (st0 > 1.4) { state = 'run'; st0 = 0; } }
        else if (state === 'run') {
          flyTo(sh, SHOOT_X - 4, h.y, h.z * .5 + Z[i] * .5, 14);
          if (sh.pos.x < SHOOT_X && q.holder === sh.id) { const tt = solve(q.pos, -HOOP_X, h.y, h.z, SP[i], tmp); release(M, sh, tmp.x, tmp.y, tmp.z, 'shot'); setAnim(sh, 'throw'); M.ev('shot', { id: sh.id }); state = 'shot'; st0 = 0; sh.t0 = tt; }
        } else flyTo(sh, X0, 24, Z[i] + 14, 16);
      },
      post(dt) {
        S.progress = state === 'shot' ? .5 : .1;
        if (state === 'shot' && q.holder === null && (q.mode === 'loose' && q.modeT > .9 || q.modeT > 3.5)) { S.note = AGAIN.miss; state = 'over'; resetT = 1.2; }
        if (resetT >= 0) { resetT -= dt; if (resetT < 0) reset(); }
      },
    };
  }

  // ---------- 4. Beater: save your team-mate, then hit a target ----------
  function beater() {
    const mate = P[0], target = P[7], b = st.bludgers[0]; let resetT = -1, batT = -1;
    place(me, -20, 20, 0, 0); place(mate, -40, 20, 3, 0); place(target, 30, 22, -10, Math.PI);
    const launch = i => {
      if (i === 0) { set(b.pos, 55, 21, 2); set(b.vel, -16, 0, 0); b.target = mate.id; } else { set(b.pos, -8, 23, 48); set(b.vel, 0, 0, -16); b.target = me.id; }
      copy(b.prev, b.pos); b.mode = 'chase'; b.modeT = 99; b.chaseT = 99; b.by = -1; b.spd = .55; b.off = b.hidden = false;
      for (const p of [me, mate, target]) { p.hitCd = 0; p.stun = 0; } resetT = batT = -1; S.note = null;
    };
    T.onEvent = e => {
      if (S.stepDone) return;
      if (e.type === 'bat' && e.id === me.id) { if (S.step === 0) done(); else batT = 0; }
      else if (e.type === 'bludgerHit') {
        if (S.step === 1 && e.id === target.id) done();
        else if (e.id === mate.id || e.id === me.id) { S.note = AGAIN.hit; resetT = 1.6; }
      }
    };
    return {
      enter(i) { launch(i); },
      pre(dt) {
        keepAt(mate, -40, 20 + Math.sin(st.t) * .5, 3, 0, 0, 6); keepAt(target, 30, 22 + Math.sin(st.t * 1.3) * .5, -10, me.pos.x, me.pos.z, 6);
        if (b.mode === 'chase' && resetT < 0) { b.chaseT = 99; b.target = S.step === 0 ? mate.id : me.id; }
      },
      post(dt) {
        S.progress = batT >= 0 ? .6 : .2;
        if (batT >= 0) { batT += dt; if (batT > 3) { S.note = AGAIN.miss; batT = -1; resetT = .4; } }
        if (resetT >= 0) { resetT -= dt; if (resetT < 0) launch(S.step); }
      },
    };
  }

  // ---------- 5. Seeker: spot, chase, catch a slow and lazy Snitch ----------
  function seeker() {
    const s = st.snitch, g = M.seek[me.team];
    place(me, -10, 26, 0, 0);
    T.caught = p => { if (p === me) done(); };
    let wasOff = false;
    return {
      arm(i) { wasOff = false; if (i === 0) { s.active = true; st.snitchReleased = true; M.sn.rel = st.clock; M.sn.wayT = 0; } },
      enter(i) {
        if (i === 0) { s.active = false; st.snitchReleased = true; set(s.pos, -50, 24, 22); copy(s.prev, s.pos); set(s.vel, 0, 0, 0); M.sn.rel = st.clock; M.sn.wayT = 0; }
      },
      pre() { if (!s.active && S.step < 2) s.active = true; },
      post() {
        if (S.step === 0) { S.progress = clamp((g.cos - .3) / .6, 0, .9); if (g.cos < .8) wasOff = true; if (wasOff && g.cos > .9 && g.d < 80) done(); }
        else if (S.step === 1) { S.progress = Math.min(.95, g.meter); if (g.meter >= 1) done(); }
        else { S.progress = g.meter >= 1 ? .7 : .4; if (!s.active) done(); }
      },
    };
  }
  return T;
}
