// Round 4 tests (Reviewer): lessons, Arcade matches, ui.focus validity, hidden entities, determinism.
// runRound4() -> { pass, fail, failures[], log[] }. Called from suite.js runAll().
import { createMatch } from '../sim/index.js';
import { solveLesson } from '../sim/devbots.js';

const fin3 = (o) => !!o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
function prng(s) { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KINDS = { seeker: ['snitch'], keeper: ['quaffle', 'player'], beater: ['bludger', 'player'], chaser: ['quaffle', 'hoop', 'player'] };
const INRANGE_MAX = { snitch: 30, bludger: 30, quaffle: 60, hoop: 1e9, player: 1e9 }; // an inRange focus farther than this (m) is suspect; hoop = Shoot from range, focus2 victims are a Beater's aim target, so exempt

// Arcade-style random input: arrows steer, Space taps/holds.
function arcadeInput(seed) {
  const r = prng(seed); let n = 0, sx = 0, sy = 0, one = false;
  return () => { if (n-- <= 0) { n = 10 + r() * 60 | 0; sx = r() < .3 ? 0 : r() * 2 - 1; sy = r() < .4 ? 0 : r() * 2 - 1; } if (r() < .08) one = !one; return { steerX: sx, steerY: sy, one, mx: 0, my: 0, thr: 0, strafe: 0, climb: 0, boost: false, fire: false, pass: false, act: false, tab: false, dodge: 0, level: false }; };
}

// Arcade match to the end, checking focus every step.
export function arcadeRun(role, seed, difficulty) {
  const fails = [], m = createMatch({ role, mode: 'arcade', seed, ...(difficulty ? { difficulty } : {}) }), st = m.state, inp = arcadeInput(seed + 5);
  let steps = 0, withFocus = 0, maxIn = 0; const bad = (s) => { if (fails.length < 5) fails.push(`arcade/${role}/s${seed} step${steps}: ${s}`); };
  if (st.opts.mode !== 'arcade') bad('opts.mode=' + st.opts.mode);
  try {
    while (steps < 60 * 60 * 25 && st.phase !== 'ended') {
      m.step(inp()); steps++; m.drainEvents();
      const F = st.ui.focus, F2 = st.ui.focus2;
      for (const [nm, f] of [['focus', F], ['focus2', F2]]) if (f) {
        if (!fin3(f.pos)) bad(nm + ' pos not finite'); if (!Number.isFinite(f.dist)) bad(nm + ' dist ' + f.dist);
        if (nm === 'focus' && !KINDS[role].includes(f.kind)) bad(`focus kind ${f.kind} for ${role}`);
        if (f.inRange && nm === 'focus' && f.dist > INRANGE_MAX[f.kind]) bad(`${nm} inRange at ${f.dist.toFixed(0)} m`);
        if (f.inRange && f.dist < 1e9) maxIn = Math.max(maxIn, f.dist);
        if (f.kind === 'bludger' && ![0, 1].includes(f.idx)) bad('bludger idx ' + f.idx);
        if (f.kind === 'hoop' && ![0, 1, 2].includes(f.idx)) bad('hoop idx ' + f.idx);
        if (f.kind === 'player' && !st.players[f.idx]) bad('player idx ' + f.idx);
        if (f.kind === 'player' && st.players[f.idx] && st.players[f.idx].hidden) bad('focus on hidden player');
      }
      if (F) withFocus++;
      if (fails.length > 4) break;
    }
  } catch (e) { bad('threw ' + e.message); }
  if (st.phase !== 'ended') bad('never ended');
  if (role === 'seeker' && st.phase === 'ended' && !withFocus) bad('seeker never had a focus');
  return { fails, steps, withFocus, maxIn: Math.round(maxIn), score: st.score.join('-'), hash: (steps * 31 + st.score[0] * 7 + st.score[1]) | 0 };
}

// Lesson run with a random flailing input: hidden riders/balls must never interact; focus valid.
export function hiddenRun(lesson, mode, seed) {
  const fails = [], m = createMatch({ tutorial: lesson, mode, seed }), st = m.state, inp = arcadeInput(seed + 9), P = st.players;
  m.step({}); m.drainEvents(); const hp = P.filter(p => p.hidden).map(p => ({ p, x: p.pos.x, y: p.pos.y, z: p.pos.z })); let steps = 0;
  const bad = (s) => { if (fails.length < 4) fails.push(`hidden/${lesson}/${mode} step${steps}: ${s}`); };
  const I = () => { const i = inp(); if (mode === 'classic') { i.fire = i.one; i.mx = (i.steerX || 0) * .03; i.my = (i.steerY || 0) * .02; i.thr = 1; } return i; };
  for (; steps < 60 * 90 && !st.tutorial.complete; steps++) {
    m.step(I()); m.drainEvents();
    for (const h of hp) { const p = h.p; if (p.hasQuaffle) bad(`hidden ${p.id} holds quaffle`); if (p.stun > 0) bad(`hidden ${p.id} stunned`); if (Math.hypot(p.pos.x - h.x, p.pos.y - h.y, p.pos.z - h.z) > .5) bad(`hidden ${p.id} moved`); if (st.quaffle.holder === p.id) bad('holder hidden'); }
    if (st.quaffle.hidden && (st.quaffle.holder !== null)) bad('hidden quaffle held');
    for (const b of st.bludgers) if (b.hidden) { if (b.pos.y > -1) bad('hidden bludger visible-position y=' + b.pos.y.toFixed(1)); if (b.near) bad('hidden bludger near'); }
    const f = st.ui.focus; if (f && !fin3(f.pos)) bad('lesson focus pos'); if (f && f.kind === 'player' && P[f.idx].hidden) bad('lesson focus on hidden player');
    if (st.tutorial.gates) for (const g of st.tutorial.gates) if (!fin3(g.pos)) bad('gate pos');
    if (fails.length > 3) break;
  }
  return { fails, steps };
}

export async function runRound4() {
  const failures = [], log = []; let pass = 0, fail = 0;
  const chk = (name, fs, info) => { if (fs.length) { fail++; failures.push(name + ': ' + fs.join(' | ')); } else pass++; if (info) log.push(name + ' ' + info); };
  // 1. every lesson, both schemes
  for (const mode of ['classic', 'arcade']) for (const l of ['flying', 'chaser', 'keeper', 'beater', 'seeker']) {
    const r = await solveLesson(l, mode); chk(`lesson/${l}/${mode}`, r.complete ? [] : [`not complete at step ${r.step} after ${r.seconds}s`], `${r.seconds}s`);
  }
  // 2. Arcade matches for every role (two seeds, one at normal difficulty)
  const roles = ['seeker', 'keeper', 'beater', 'chaser', 'spectate'];
  for (const role of roles) for (const [seed, d] of [[3, null], [8, 'normal']]) { const r = arcadeRun(role, seed, d); chk(`arcade/${role}/s${seed}${d ? '/' + d : ''}`, r.fails, `steps=${r.steps} focusSteps=${r.withFocus} maxInRange=${r.maxIn}m score=${r.score}`); }
  // 3. hidden things never interact, in every lesson
  for (const mode of ['classic', 'arcade']) for (const l of ['flying', 'chaser', 'keeper', 'beater', 'seeker']) { const r = hiddenRun(l, mode, 4); chk(`hidden/${l}/${mode}`, r.fails); }
  // 4. determinism (Arcade match and a lesson)
  const a = arcadeRun('seeker', 11), b = arcadeRun('seeker', 11); chk('determinism/arcade', a.hash === b.hash ? [] : [`${a.hash} vs ${b.hash}`]);
  const s1 = await solveLesson('beater', 'arcade'), s2 = await solveLesson('beater', 'arcade'); chk('determinism/lesson', s1.seconds === s2.seconds && s1.step === s2.step ? [] : [JSON.stringify([s1, s2])]);
  return { pass, fail, failures, log };
}
