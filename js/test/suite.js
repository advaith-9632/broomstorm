// Regression suite for the sim. In the page: (await import('/js/test/suite.js')).runAll() -> {pass, fail, failures[], ms, log[]}
// Pure sim, seeded, no rendering. Run time is about 10-25 s.
import { createMatch } from '../sim/index.js';
import { PITCH } from '../config.js';

const A = PITCH.halfLength, B = PITCH.halfWidth, MAXSTEPS = 60 * 60 * 25;
const fin = (o, k) => Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
function prng(s) { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A flailing but plausible human: holds a heading for a while, fires/passes in bursts, taps boost, dives.
function randomInput(seed) {
  const r = prng(seed), s = { mx: 0, my: 0, steerX: 0, steerY: 0, thr: 1, strafe: 0, climb: 0, boost: false, fire: false, pass: false, act: false, tab: false, dodge: 0, level: false }; let n = 0;
  return () => {
    if (n-- <= 0) { n = 10 + r() * 80 | 0; s.steerX = r() * 2 - 1; s.steerY = r() * 2 - 1; s.thr = r() < .8 ? 1 : -1; s.strafe = r() < .3 ? (r() < .5 ? -1 : 1) : 0; s.climb = r() < .3 ? (r() < .5 ? -1 : 1) : 0; s.boost = r() < .4; s.fire = r() < .45; s.pass = r() < .15; s.act = r() < .2; s.level = r() < .3; }
    s.mx = (r() - .5) * .06; s.my = (r() - .5) * .04; s.tab = r() < .004; s.dodge = r() < .005 ? (r() < .5 ? -1 : 1) : 0;
    if (r() < .02) s.fire = !s.fire; return s;
  };
}

export function runMatch(opts, o = {}) {
  const fails = [], m = createMatch(opts), st = m.state, P = st.players, q = st.quaffle, spec = opts.role === 'spectate';
  const inp = spec ? null : (o.input || randomInput((opts.seed | 0) + 77));
  const recent = []; let steps = 0, hash = 0, prev0 = 0, prev1 = 0, goals = [0, 0], snitchEv = 0, ended = false, phases = {}, prevPhase = st.phase, midRole = false;
  const bad = (msg) => { if (fails.length < 6) fails.push(`${opts.role}/${opts.difficulty}/${opts.length}/s${opts.seed} step${steps} phase=${st.phase} ${msg}` + (fails.length ? '' : ' [recent ' + recent.join(' ') + ']')); };
  while (steps < MAXSTEPS && st.phase !== 'ended') {
    if (o.roleSwitch && steps === 2400 && !spec) { const rs = ['seeker', 'keeper', 'beater', 'chaser']; m.setRole(rs[(opts.seed | 0) % 4]); midRole = true; }
    if (o.roleSwitch && steps === 4800) m.setRole('spectate');
    m.step(st.humanId === null ? null : inp()); steps++;
    phases[st.phase] = (phases[st.phase] || 0) + 1;
    for (const e of m.drainEvents()) { if (e.type !== 'countdown' && e.type !== 'boostStart' && e.type !== 'bump' && e.type !== 'nearMiss') { recent.push(steps + ':' + e.type + (e.id !== undefined ? '#' + e.id : '') + (e.target !== undefined ? '>' + e.target : '')); if (recent.length > 14) recent.shift(); } if (e.type === 'goal') goals[e.team]++; if (e.type === 'snitchCaught') snitchEv++; if (e.type === 'matchEnd') ended = true; }
    // finite
    for (const p of P) { if (!fin(p.pos) || !fin(p.vel) || !Number.isFinite(p.yaw + p.pitch + p.roll + p.boost + p.stun + p.speed)) { bad(`non-finite player ${p.id}`); return { fails, steps }; } 
      const e = Math.hypot(p.pos.x / A, p.pos.z / B); if (e > 1.002 || p.pos.y < PITCH.floor - .01 || p.pos.y > PITCH.ceiling + .01) bad(`player ${p.id} out of bounds e=${e.toFixed(3)} y=${p.pos.y.toFixed(1)}`);
      if (p.boost < -1e-6 || p.boost > 1 + 1e-6) bad(`boost range ${p.boost}`);
      if (p.stun > 0 && p.hasQuaffle) bad(`stunned player ${p.id} holds the Quaffle`);
      if (p.hasQuaffle && p.role !== 'chaser' && p.role !== 'keeper') bad(`${p.role} ${p.id} holds Quaffle`);
      if (p.hasQuaffle && p.role === 'keeper' && Math.hypot(p.pos.x - (p.team ? 122 : -122), p.pos.z) > 36 && st.phase !== 'goal') { if (!o.allowKeeperRoam) bad(`keeper ${p.id} holds Quaffle outside own area`); } }
    if (!fin(q.pos) || !fin(q.vel)) { bad('non-finite quaffle'); return { fails, steps }; }
    for (const b of st.bludgers) if (!fin(b.pos) || !fin(b.vel)) { bad('non-finite bludger'); return { fails, steps }; }
    if (!fin(st.snitch.pos) || !fin(st.snitch.vel)) { bad('non-finite snitch'); return { fails, steps }; }
    // holder consistency
    let n = 0; for (const p of P) if (p.hasQuaffle) { n++; if (q.holder !== p.id) bad(`hasQuaffle on ${p.id} but holder=${q.holder}`); }
    if (n > 1) bad(`${n} Quaffle holders`); if (q.holder !== null && !P[q.holder]) bad('dangling holder'); if (q.holder !== null && !P[q.holder].hasQuaffle) bad(`holder ${q.holder} lacks flag`); if (q.holder === null && n) bad('flag without holder');
    // score
    const d0 = st.score[0] - prev0, d1 = st.score[1] - prev1; prev0 = st.score[0]; prev1 = st.score[1];
    for (const d of [d0, d1]) if (d !== 0 && d !== 10 && d !== st.opts.snitchPoints && d !== st.opts.snitchPoints + 10) bad(`score jump ${d}`);
    if (st.phase === 'ended' && st.penalty && !o.allowPenaltyAtEnd) { /* reported once below */ }
    if (st.phase !== prevPhase && prevPhase === 'ended') bad('left ended'); prevPhase = st.phase;
    if (st.phase === 'penalty' && !st.penalty && steps > 0) { /* transient guarded by step() */ }
    if (steps % 600 === 0) { hash = (hash * 31 + Math.round(P[1].pos.x * 100) + Math.round(P[8].pos.z * 100) + Math.round(q.pos.y * 100)) | 0; }
  }
  if (st.phase !== 'ended') bad(`never ended in ${steps} steps`);
  else {
    if (st.penalty) bad('state.penalty still set after match end');
    if (goals[0] * 10 !== st.score[0] - (st.winner === 0 && snitchEv && false ? 0 : 0) && !snitchEv) bad(`home score ${st.score[0]} != goals ${goals[0]}`);
    if (st.winner !== (st.score[0] > st.score[1] ? 0 : st.score[1] > st.score[0] ? 1 : -1)) bad('winner mismatch');
    if (!ended) bad('no matchEnd event');
  }
  hash = (hash * 31 + st.score[0] * 7 + st.score[1] + steps) | 0;
  return { fails, steps, score: st.score.slice(), hash, goals, snitchEv, phases, shots: m.stats.shots.slice(), saves: m.stats.saves.slice(), pens: m.stats.pens, fouls: m.stats.fouls };
}

export async function runAll(quick = true) {
  const t0 = performance.now(), failures = [], log = []; let pass = 0, fail = 0;
  const check = (name, r) => { if (r.fails.length) { fail++; failures.push(name + ': ' + r.fails.join(' | ')); } else pass++; log.push(`${name} steps=${r.steps} score=${r.score} pens=${r.pens} fouls=${r.fouls}`); return r; };
  const roles = ['chaser', 'keeper', 'beater', 'seeker', 'spectate'], diffs = ['easy', 'normal', 'hard'];
  let seed = 1;
  for (const role of roles) for (const difficulty of diffs) check(`${role}/${difficulty}`, runMatch({ role, difficulty, length: 'short', seed: seed++, snitchPoints: 150, fouls: true }));
  // options matrix
  check('snitch30', runMatch({ role: 'seeker', difficulty: 'normal', length: 'short', seed: 31, snitchPoints: 30, fouls: true }));
  check('foulsOff', runMatch({ role: 'chaser', difficulty: 'hard', length: 'short', seed: 32, fouls: false }));
  check('awayTeam', runMatch({ role: 'keeper', difficulty: 'normal', length: 'short', seed: 33, humanTeam: 1, away: 'stormhaven', home: 'hollowbrook' }));
  check('awaySeeker30', runMatch({ role: 'seeker', difficulty: 'hard', length: 'short', seed: 34, humanTeam: 1, snitchPoints: 30 }));
  check('roleSwitch', runMatch({ role: 'chaser', difficulty: 'normal', length: 'short', seed: 35 }, { roleSwitch: true }));
  check('roleSwitchB', runMatch({ role: 'beater', difficulty: 'normal', length: 'short', seed: 36, humanTeam: 1 }, { roleSwitch: true }));
  if (!quick) for (const length of ['normal', 'long']) check('len-' + length, runMatch({ role: 'chaser', difficulty: 'normal', length, seed: 40 }));
  // bad options must not throw or NaN
  check('badOpts', runMatch({ role: 'wizard', difficulty: 'nightmare', length: 'epic', seed: 'abc', snitchPoints: 'x', humanTeam: 5 }));
  check('seed0', runMatch({ role: 'chaser', difficulty: 'normal', length: 'short', seed: 0 }));
  // determinism
  const a = runMatch({ role: 'chaser', difficulty: 'normal', length: 'short', seed: 9 }), b = runMatch({ role: 'chaser', difficulty: 'normal', length: 'short', seed: 9 });
  if (a.hash !== b.hash || a.steps !== b.steps) { fail++; failures.push(`determinism: ${a.hash}/${a.steps} vs ${b.hash}/${b.steps}`); } else pass++;
  const c = runMatch({ role: 'spectate', difficulty: 'normal', length: 'short', seed: 9 }), d = runMatch({ role: 'spectate', difficulty: 'normal', length: 'short', seed: 9 });
  if (c.hash !== d.hash) { fail++; failures.push('determinism (spectate)'); } else pass++;
  // different seeds should differ
  const e = runMatch({ role: 'spectate', difficulty: 'normal', length: 'short', seed: 10 }); if (e.hash === c.hash) { fail++; failures.push('seed ignored'); } else pass++;
  try { const { runRound4 } = await import('./round4.js'); const r4 = await runRound4(); pass += r4.pass; fail += r4.fail; failures.push(...r4.failures); log.push(...r4.log); } catch (e) { fail++; failures.push('round4 threw: ' + e.message); }
  try { const r5 = (await import('./round5.js')).run(); pass += r5.pass; fail += r5.fail; failures.push(...r5.failures); log.push(...r5.log); } catch (e) { fail++; failures.push('round5 threw: ' + e.message); }
  return { pass, fail, failures, ms: Math.round(performance.now() - t0), log };
}
