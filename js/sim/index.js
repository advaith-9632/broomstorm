// Match simulation: rules, phases and human control. No DOM, no three.js, deterministic for a given seed and inputs.
//
// step(input): input = null (AI plays every seat) or any of
//   { mx, my        mouse steering this step, radians (+mx = right, +my = up)
//     steerX, steerY  -1..1 steering rate (keys, stick)      level  true = drift back to level flight (keys)
//     thr, strafe, climb  -1..1      boost, fire, pass, act  held booleans
//     tab  true on the step the player asks to switch Chaser  dodge  -1 | 1 on the step of a dodge-roll }
import { PITCH, HOOPS, HOOP_X, LINEUP, SPEED } from '../config.js';
import { clamp, damp, wrap, v3, set, copy, dist, rng, smooth, lerp } from './math.js';
import { fly, newCtrl, resetCtrl, setAnim, MAX_PITCH } from './flight.js';
import { give, release, shoot, passTo, bestPass, tackle, bat, stepQuaffle, stepBludgers, stepSnitch, releaseSnitch, snitchPower, crossing, solve, dirOf, inArea } from './balls.js';
import { think, tail, hover, LEVELS } from './ai.js';
import { createTutorial, LESSONS } from './tutorial.js';

const DT = 1 / 60, BLANK = { mx: 0, my: 0, steerX: 0, steerY: 0, thr: 0, strafe: 0, climb: 0, boost: false, fire: false, pass: false, act: false, tab: false, dodge: 0, level: false };
const NAMES = [['Ashdown', 'Pell', 'Hartley', 'Brock', 'Tarrant', 'Quill', 'Merrow'], ['Vane', 'Crale', 'Selwyn', 'Dunmore', 'Grist', 'Harrow', 'Sable']];
const NUMS = [7, 11, 14, 1, 4, 5, 9];
const RELEASE = { short: 120, normal: 240, long: 420 };
export const DEFAULTS = { home: 'emberfell', away: 'mosswood', humanTeam: 0, role: 'chaser', difficulty: 'normal', length: 'normal', snitchPoints: 150, fouls: true, seed: 1, mode: 'classic' };
// Arcade fills in these when the caller does not say otherwise.
export const ARCADE_DEFAULTS = { fouls: false, length: 'short', difficulty: 'easy' };
// Help for the human seat, by difficulty (Round 4). Arcade gets the most. Spectating uses none of it.
//   buf: a press stays live this long (s)   snReach/snCos: Snitch grab reach (m) and how square to it   tailD/tailCos/meter: grab meter fill
//   miss: meter lost on a missed grab   bat/batCone: Bludger reach (m) and auto-aim cone (rad)   save: extra Keeper reach (m)
//   catchR: extra pass-catch reach (m)   steal: steal reach (m)   aim: aim-assist strength   auto: Arcade autopilot strength   magnet: Keeper pull
//   lock/lockD/lockAng: Snitch tail-lock strength, range (m) and cone (rad)   cone: cos of the widest flee angle from the Seeker's nose (-2 = off)
//   tell: seconds of warning before a dart   pathN: predicted Snitch points shown   qturn: quick-turn multiplier when it is behind you
//   sn*: Snitch speed, turn rate and jink interval multipliers   rival: how keen the opposing Seeker is when the human is the Seeker
export const ASSIST = {
  easy:   { lock: 1, lockD: 15, lockAng: .65, cone: .64, tell: .4, pathN: 6, qturn: 1.8, rival: 2.4, buf: .45, snReach: 7, snCos: .3, tailD: 22, tailCos: .68, meter: 1.9, miss: 0, bat: 9.5, batCone: 1.3, save: 1.6, catchR: 2.4, steal: 10, aim: 3, auto: 2.4, magnet: 1.4, snSpd: .8, snTurn: .75, snJink: 1.5 },
  normal: { lock: .85, lockD: 14, lockAng: .61, cone: .58, tell: .4, pathN: 6, qturn: 1.6, rival: 1.52, buf: .4, snReach: 6.5, snCos: .45, tailD: 19.5, tailCos: .76, meter: 1.7, miss: .15, bat: 9.2, batCone: 1, save: 1.2, catchR: 1.8, steal: 9, aim: 1.8, auto: 2.4, magnet: 1, snSpd: .96, snTurn: .95, snJink: 1.08 },
  hard:   { lock: .5, lockD: 12, lockAng: .5, cone: -2, tell: .4, pathN: 3, qturn: 1.3, rival: 1, buf: .3, snReach: 6.2, snCos: .48, tailD: 19, tailCos: .78, meter: 1.6, miss: .3, bat: 7.8, batCone: .7, save: .5, catchR: 1.2, steal: 8, aim: 1.5, auto: 2.4, magnet: .4, snSpd: 1, snTurn: 1, snJink: 1 },
};
ASSIST.arcade = { ...ASSIST.easy, rival: 1.5, lock: 1, lockD: 16, lockAng: .7, cone: .66, tell: .45, qturn: 2, buf: .5, snReach: 7.5, snCos: .25, tailD: 24, tailCos: .62, meter: 2.6, bat: 10.5, batCone: 1.5, save: 1.9, catchR: 2.8, steal: 11, aim: 3.5, auto: 2.4, magnet: 1.6, snSpd: .74, snTurn: .7, snJink: 1.7 };
const NONE_EASE = { snSpd: 1, snTurn: 1, snJink: 1 };
// Arcade opponents play a notch below the chosen difficulty.
const DOWN = { easy: 'novice', normal: 'easy', hard: 'normal' };

export function createMatch(options) {
  options = options || {};
  const opts = Object.assign({}, DEFAULTS); for (const k in options) if (options[k] !== undefined && options[k] !== null) opts[k] = options[k];
  opts.mode = opts.mode === 'arcade' ? 'arcade' : 'classic'; const arcade = opts.mode === 'arcade';
  if (arcade) for (const k in ARCADE_DEFAULTS) if (options[k] === undefined || options[k] === null) opts[k] = ARCADE_DEFAULTS[k];
  const lesson = LESSONS[opts.tutorial] ? opts.tutorial : null;
  if (lesson) { opts.role = LESSONS[lesson].role; opts.humanTeam = 0; opts.fouls = false; opts.length = 'short'; } else delete opts.tutorial;
  if (!RELEASE[opts.length]) opts.length = opts.matchLength && RELEASE[opts.matchLength] ? opts.matchLength : 'normal';
  if (!LEVELS[opts.difficulty] || !ASSIST[opts.difficulty]) opts.difficulty = 'normal';
  opts.humanTeam = +opts.humanTeam === 1 ? 1 : 0; opts.snitchPoints = +opts.snitchPoints || 150; opts.seed = (+opts.seed | 0) || 1;
  const spectate = opts.role === 'spectate';
  // a human Seeker would otherwise wait most of the match for something to do
  const relTime = RELEASE[opts.length] * (opts.role === 'seeker' ? .4 : 1);
  const R = rng(opts.seed); let events = [];

  const P = [];
  for (let id = 0; id < 14; id++) {
    const team = id < 7 ? 0 : 1, n = id % 7, d = dirOf(team), role = LINEUP[n];
    const x = -d * (n < 3 ? 15 : n === 3 ? HOOP_X - 4 : n < 6 ? 34 : 26), z = n < 3 ? (n - 1) * 13 : n === 4 ? -20 : n === 5 ? 20 : 0, y = n === 3 ? 18 : n === 6 ? 27 : n < 3 ? 14 : 18;
    const yaw = team === 0 ? 0 : Math.PI;
    P.push({ id, team, role, num: NUMS[n], name: NAMES[team][n], human: false, pos: v3(x, y, z), vel: v3(), prev: v3(x, y, z), home: v3(x, y, z), yaw, pitch: 0, roll: 0, bank: 0, speed: 0,
      boost: 1, boosting: false, braking: false, anim: 'fly', animT: 0, stun: 0, hasQuaffle: false, saves: 0, goals: 0,
      aimYaw: yaw, aimPitch: 0, yawRate: 0, pitchRate: 0, eng: 0, knock: v3(), ctrl: newCtrl(), dodgeT: 0, dodgeDir: 1, dodgeCd: 0, tackleCd: 0, swingCd: 0, hitCd: 6, bumpCd: 0, diveT: 0, edge: 0, aiCharge: 0, aiLane: null });
  }
  const st = { t: 0, clock: 0, phase: 'countdown', phaseT: 0, score: [0, 0], teams: [opts.home, opts.away], opts, humanId: null, winner: null, snitchReleased: false, snitchIn: relTime,
    players: P, quaffle: { pos: v3(0, 4, 0), prev: v3(0, 4, 0), vel: v3(), holder: null, mode: 'dead', modeT: 0, by: 0, throwId: 0, noId: -1, noT: 0, tgt: null },
    bludgers: [0, 1].map(i => ({ pos: v3(0, 7, i ? 14 : -14), prev: v3(0, 7, i ? 14 : -14), vel: v3(0, 4, i ? 12 : -12), target: null, mode: 'cool', modeT: 5, chaseT: 0, by: -1, home: 1, near: false })),
    snitch: { pos: v3(0, 20, 0), prev: v3(0, 20, 0), vel: v3(), active: false }, penalty: null,
    ui: { charge: 0, lockId: null, aimHoop: null, prompt: null, snitchGrab: 0, snitchSeen: false, passTargetId: null, role: opts.role, grabNow: false, rivalGrab: 0, shotIn: false, focus: null, focus2: null, lock: 0, turnTo: false } };
  const q = st.quaffle;

  const ht = opts.humanTeam, M = { st, P, q, R, auto: true, brainT: 0, job: [], side: [], holdT: 0, shield: 0, lastTeam: 0, callT: 0, nerve: [1, 1], penLive: false, penT: 0, foulAt: -20, fouls: 0,
    D: spectate ? [LEVELS[opts.difficulty], LEVELS[opts.difficulty]] : [0, 1].map(t => t === ht ? LEVELS.mates : LEVELS[arcade ? DOWN[opts.difficulty] : opts.difficulty]),
    A: lesson ? (arcade ? ASSIST.arcade : ASSIST.easy) : arcade ? ASSIST.arcade : ASSIST[opts.difficulty], snE: NONE_EASE, tut: null,
    sn: { way: v3(), wayT: 0, dart: false, panic: 0, jinkT: 0, jx: 0, jy: 0, rel: 0 }, seek: [0, 1].map(() => ({ seen: false, look: 3, meter: 0, t: 0, t2: 0, d: 999, cos: 0 })),
    stats: { shots: [0, 0], saves: [0, 0], goals: [0, 0], passes: 0, intercepts: 0, tackles: 0, steals: 0, hits: 0, bats: 0, fouls: 0, pens: 0 },
    ev(type, o) { const e = o || {}; e.type = type; e.t = st.t; events.push(e); if (M.tut) M.tut.onEvent(e); return e; }, goal, foul, caught };
  if (!spectate) M.snE = M.A;   // an easier Snitch only when someone is playing
  M.releaseLoose = (p, v) => { release(M, p, v.x, v.y, v.z, 'loose'); setAnim(p, 'throw'); };

  // human controller state
  const H = { sx: 0, sy: 0, fire: false, pass: false, act: false, one: false, oneT: 0, tapT: 9, tapS: 0, lastS: 0, charge: 0, seenT: 0, grabT: 0, swingT: 0, warnT: 0, everShot: false,
    bf: 0, bfLive: false, ba: 0, kb: 0, apW: 0, hoop: 1, curl: 0, lock: 0 };
  function setHuman(id, quiet) {
    if (st.humanId !== null) P[st.humanId].human = false;
    st.humanId = id; st.ui.lockId = st.ui.aimHoop = st.ui.passTargetId = null; st.ui.charge = H.charge = 0;
    if (id === null) { st.ui.role = 'spectate'; return; }
    const p = P[id]; p.human = true; p.aimYaw = p.yaw; p.aimPitch = p.pitch; st.ui.role = p.role; if (!quiet) M.ev('roleChanged', { id });
  }
  function setRole(role) { opts.role = role; if (role === 'spectate') return setHuman(null); const i = LINEUP.indexOf(role); if (i >= 0) setHuman(ht * 7 + (role === 'chaser' ? 1 : i)); }
  if (spectate) setHuman(null); else setHuman(ht * 7 + (opts.role === 'chaser' ? 1 : Math.max(0, LINEUP.indexOf(opts.role))), true);
  if (lesson) { M.tut = createTutorial(M, lesson, { place }); st.phase = 'play'; st.snitchIn = 0; }

  const go = ph => { st.phase = ph; st.phaseT = 0; };
  function place(p, x, y, z, yaw) { set(p.pos, x, y, z); copy(p.prev, p.pos); set(p.vel, 0, 0, 0); set(p.knock, 0, 0, 0); p.yaw = p.aimYaw = yaw; p.pitch = p.aimPitch = p.bank = p.roll = p.yawRate = p.pitchRate = p.eng = 0; p.stun = 0; }
  function goal(team, id, hoop) {
    if (st.phase !== 'play' && st.phase !== 'penalty') return;
    if (M.tut) { M.ev('goal', { team, id, hoop }); M.tut.goal(team, id, hoop); return; }
    const p = P[id]; st.score[team] += 10; M.stats.goals[team]++; if (p.team === team) { p.goals++; setAnim(p, 'celebrate'); }
    M.ev('goal', { team, id, hoop }); if (st.phase === 'penalty') { M.ev('penaltyResult', { scored: true }); endPenalty(); }
    q.mode = 'dead'; q.holder = null; q.rim = false; q.vel.x *= .3; q.vel.z *= .3; M.conceded = 1 - team; go('goal');
  }
  function foul(kind, p, sure) {
    if (!opts.fouls || st.phase !== 'play' || st.clock - M.foulAt < (sure ? 8 : 50) || (!sure && M.fouls >= 3)) return false;
    M.foulAt = st.clock; M.fouls++; M.stats.fouls++; M.ev('foul', { id: p.id, kind, team: p.team });
    const t = 1 - p.team, h = st.humanId !== null && !M.auto ? P[st.humanId] : null;
    const shooter = h && h.team === t && h.role === 'chaser' ? h : P[t * 7 + (R() * 3 | 0)];
    st.penalty = { shooterId: shooter.id, keeperId: p.team * 7 + 3, team: t, foul: kind };
    M.penLive = false; shooter.stun = 0; give(M, shooter, true); go('penalty'); return true;
  }
  function endPenalty() { st.penalty = null; M.penLive = false; }
  function penaltyOver() { M.ev('penaltyResult', { scored: false }); const k = P[st.penalty.keeperId]; endPenalty(); k.stun = 0; if (!k.hasQuaffle) give(M, k, true); go('play'); }
  function caught(p) { if (st.phase === 'ended') return; if (M.tut) { st.snitch.active = false; M.ev('snitchCaught', { id: p.id, team: p.team }); M.tut.caught(p); return; } st.score[p.team] += opts.snitchPoints; st.snitch.active = false; M.ev('snitchCaught', { id: p.id, team: p.team }); finish(); for (const o of P) if (o.team === p.team) setAnim(o, 'celebrate'); }
  function finish() { endPenalty(); st.winner = st.score[0] > st.score[1] ? 0 : st.score[1] > st.score[0] ? 1 : -1; go('ended'); M.ev('matchEnd', { winner: st.winner }); }

  function phases(dt) {
    const ph = st.phase;
    if (ph === 'countdown') {
      const n = Math.ceil(3 - st.phaseT); if (n !== M.lastN && n > 0) { M.lastN = n; M.ev('countdown', { n }); }
      if (st.phaseT >= 3) { go('play'); q.mode = 'loose'; q.by = 0; set(q.pos, 0, 8, 0); set(q.vel, 0, 14, 0); q.noT = 1.1; q.noId = -1; M.ev('kickoff'); for (const p of P) if (p.role !== 'keeper') p.eng = 6; }
    } else if (ph === 'goal') {
      const k = P[M.conceded * 7 + 3]; if (st.phaseT > 1.2 && !k.hasQuaffle) { k.stun = 0; give(M, k, true); copy(q.prev, k.pos); copy(q.pos, k.pos); }
      if (st.phaseT > 2.2) { go('play'); M.holdT = .6; }
    } else if (ph === 'penalty') {
      const pen = st.penalty, s = P[pen.shooterId], d = dirOf(s.team);
      if (!M.penLive && st.phaseT > 1.7) {
        M.penLive = M.penNew = true; M.penT = 0; place(s, d * (HOOP_X - 50), 18, 0, d > 0 ? 0 : Math.PI); const k = P[pen.keeperId]; place(k, d * (HOOP_X - 3.5), 19, 0, d > 0 ? Math.PI : 0); k.stun = 0; give(M, s, true); copy(q.prev, s.pos);
        // clear everyone else out of the way
        for (const p of P) if (p !== s && p !== k && p.pos.x * d > 55) { p.pos.x = d * 50; copy(p.prev, p.pos); }
        M.stats.pens++; M.ev('penaltyStart');
      } else if (M.penLive) {
        M.penT += dt; const held = q.holder === s.id;
        if (q.holder === pen.keeperId || M.penT > 10 || (!held && q.modeT > 2.2) || (!held && q.mode === 'loose' && q.modeT > 1.2)) penaltyOver();
      }
    }
    if (ph === 'play' || ph === 'goal') {
      st.clock += dt; st.snitchIn = Math.max(0, relTime - st.clock);
      if (!st.snitchReleased && st.clock >= relTime && ph === 'play') releaseSnitch(M);
      if (st.clock > 1200) finish();
    }
  }

  // ---------- human ----------
  const hp = v3(), AP = v3(), KT = { on: false, y: 0, z: 0, t: 0 };
  const newF = () => ({ kind: null, idx: null, dist: 0, inRange: false, action: null, key: null, locked: false, pos: v3() });
  const F = newF(), F2 = newF();
  const keyFor = (a, hold) => arcade ? (a === 'Shoot' && hold ? 'Hold Space' : a === 'Pass' && hold ? 'Tap Space' : 'Space') : a === 'Pass' ? 'Right click' : a === 'Steal' ? 'E' : 'Left click';
  function setF(f, kind, idx, pos, action) { f.kind = kind; f.idx = idx; copy(f.pos, pos); f.action = action; f.key = action ? keyFor(action, f === F2 || p0role() === 'chaser') : null; f.inRange = false; }
  const p0role = () => st.humanId !== null ? P[st.humanId].role : null;
  // Arcade's Chaser shoots at the ring furthest from the Keeper; sticky so the target does not flicker.
  function arcadeHoop(p) {
    const k = P[(1 - p.team) * 7 + 3]; let b = H.hoop, bs = -1e9;
    for (let i = 0; i < 3; i++) { const h = HOOPS[i], s = Math.hypot(k.pos.y - h.y, k.pos.z - h.z) - Math.abs(p.pos.z - h.z) * .15 + (i === H.hoop ? 2 : 0); if (s > bs) { bs = s; b = i; } }
    return (H.hoop = b);
  }
  // What the human is after right now, and the point the assists steer towards (the focus with a little lead).
  function pickFocus(p) {
    const ui = st.ui, hold = q.holder !== null ? P[q.holder] : null, d = dirOf(p.team); F.kind = F2.kind = null; KT.on = false;
    const lead = (o, s) => { const t = clamp(dist(o.pos, p.pos) / s, 0, 1.2); set(AP, o.pos.x + o.vel.x * t, o.pos.y + o.vel.y * t, o.pos.z + o.vel.z * t); };
    if (p.role === 'seeker') { const s = st.snitch; if (s.active) { setF(F, 'snitch', null, s.pos, 'Grab'); lead(s, 60); } }
    else if (p.role === 'keeper') {
      const opp = hold ? hold.team !== p.team : P[q.by].team !== p.team;
      if (!hold && opp && q.mode === 'shot' && !q.off) { const t = crossing(q, p.pos.x, hp); if (t >= 0 && Math.abs(hp.z) < 16 && hp.y > 2 && hp.y < 40) { KT.on = true; KT.y = hp.y; KT.z = hp.z; KT.t = t; } }
      if (p.hasQuaffle) { const m = bestPass(M, p, false); if (m) { setF(F, 'player', m.id, m.pos, 'Pass'); F.inRange = true; } }
      else if (hold && opp) setF(F, 'player', hold.id, hold.pos, 'Save');
      else if (!q.off) setF(F, 'quaffle', null, q.pos, hold ? null : opp && q.mode === 'shot' ? 'Save' : 'Catch');
      copy(AP, q.pos);
    } else if (p.role === 'beater') {
      let bi = -1, bs = 1e9;
      for (let i = 0; i < 2; i++) { const b = st.bludgers[i]; if (b.off) continue; const tp = b.target !== null ? P[b.target] : null;
        const s = dist(b.pos, p.pos) + (b.by === p.team ? 40 : 0) + (b.mode === 'cool' ? 8 : 0) - (b.mode === 'chase' && tp && tp.team === p.team ? 10 : 0); if (s < bs) { bs = s; bi = i; } }
      if (bi >= 0) { const b = st.bludgers[bi]; setF(F, 'bludger', bi, b.pos, 'Hit'); lead(b, 50); }
    } else if (!q.off) { // chaser
      if (p.hasQuaffle) {
        const gx = d * HOOP_X; let hi = 1;
        if (arcade) hi = arcadeHoop(p); else { let ba = 9; const cp = Math.cos(p.aimPitch), ax = Math.cos(p.aimYaw) * cp, ay = Math.sin(p.aimPitch), az = Math.sin(p.aimYaw) * cp;
          for (let i = 0; i < 3; i++) { const h = HOOPS[i], x = gx - p.pos.x, y = h.y - p.pos.y, z = h.z - p.pos.z, a = Math.acos(clamp((x * ax + y * ay + z * az) / (Math.hypot(x, y, z) || 1), -1, 1)); if (a < ba) { ba = a; hi = i; } } }
        set(hp, gx, HOOPS[hi].y, HOOPS[hi].z); setF(F, 'hoop', hi, hp, 'Shoot');
        const dx = (gx - p.pos.x) * d;   // too close or past the rings: curl round and come again
        if (dx < 10 || H.curl > 0) { H.curl = dx < 10 ? 1.4 : H.curl - DT; set(AP, gx - d * 40, 22, p.pos.z > 0 ? 26 : -26); } else copy(AP, hp);
        const m = st.phase === 'penalty' ? null : bestPass(M, p, true); if (m) { setF(F2, 'player', m.id, m.pos, 'Pass'); F2.inRange = true; F2.dist = dist(m.pos, p.pos); }
      } else if (hold && hold.team !== p.team) { setF(F, 'player', hold.id, hold.pos, 'Steal'); lead(hold, 40); }
      else if (hold) { setF(F, 'player', hold.id, hold.pos, 'Pass'); const s = p.pos.z >= hold.pos.z ? 1 : -1; set(AP, hold.pos.x + d * 14, hold.pos.y + 2, clamp(hold.pos.z + s * 14, -45, 45)); }
      else { setF(F, 'quaffle', null, q.pos, 'Catch'); lead(q, 40); }
    }
    if (F.kind) F.dist = dist(F.pos, p.pos);
    ui.focus = F.kind ? F : null; ui.focus2 = F2.kind ? F2 : null;
  }

  const TAP = .22;
  function human(p, inp, dt) {
    const c = p.ctrl, ui = st.ui, A = M.A, play = st.phase === 'play' || (st.phase === 'goal' && (p.role === 'seeker' || p.role === 'beater')) || (st.phase === 'penalty' && M.penLive && (p.id === st.penalty.shooterId || p.id === st.penalty.keeperId));
    const beat = !!M.tut && !st.tutorial.armed;   // a lesson's read beat: slow to a hover, look around, nothing counts
    let fireIn = !!inp.fire, passIn = !!inp.pass, actIn = !!inp.act, mx = inp.mx || 0, my = inp.my || 0;
    const steerX = inp.steerX || 0, steerY = inp.steerY || 0;
    if (arcade) { // one button, chosen by context. Chaser with the ball: tap = pass, hold and release = shoot.
      const one = !!(inp.one || inp.fire); mx = my = 0;
      if (one && !H.one) H.oneT = 0; if (one) H.oneT += dt;
      if (p.hasQuaffle && p.role === 'chaser') { const pen = st.phase === 'penalty'; fireIn = one && (H.oneT > TAP || pen); passIn = !one && H.one && H.oneT <= TAP && !pen; actIn = false; }
      else fireIn = passIn = actIn = one;
      H.one = one;
    }
    H.bf = Math.max(0, H.bf - dt); H.ba = Math.max(0, H.ba - dt); H.kb = Math.max(0, H.kb - dt); H.swingT -= dt;
    const k = damp(9, dt); H.sx += (steerX - H.sx) * k; H.sy += (steerY - H.sy) * k;
    const akeep = arcade && p.role === 'keeper';
    if (!akeep) { p.aimYaw += mx + H.sx * 2 * dt; p.aimPitch += my + H.sy * 1.5 * dt; }
    if (inp.level && Math.abs(H.sy) < .1) p.aimPitch *= 1 - Math.min(1, .9 * dt);

    // ---- focus, aim assist and the Arcade autopilot ----
    pickFocus(p);
    const live = play && !beat && p.stun <= 0 && st.phase !== 'countdown', tutT = M.tut ? M.tut.steerTo(p) : null;
    const tgt = tutT || (F.kind ? AP : null), idle = Math.abs(steerX) < .1 && Math.abs(steerY) < .1;
    H.apW = arcade && idle ? Math.min(1, H.apW + dt / .35) : 0;
    let ey = 0, ep = 0, td = 0, eh = 0;
    if (tgt && !akeep && p.role !== 'keeper') {
      const dx = tgt.x - p.pos.x, dy = tgt.y - p.pos.y, dz = tgt.z - p.pos.z, h = Math.hypot(dx, dz) || 1e-6; td = Math.hypot(h, dy);
      ey = wrap(Math.atan2(dz, dx) - p.aimYaw); eh = wrap(Math.atan2(dz, dx) - p.yaw); ep = clamp(Math.atan2(dy, h), -MAX_PITCH, MAX_PITCH) - p.aimPitch;
      if (live) {
        const cp = Math.cos(p.aimPitch), ang = Math.acos(clamp((dx * Math.cos(p.aimYaw) * cp + dy * Math.sin(p.aimPitch) + dz * Math.sin(p.aimYaw) * cp) / (td || 1), -1, 1));
        // fades out as the player steers harder, so it never fights a deliberate turn
        const light = clamp(1 - (Math.abs(mx) + Math.abs(my)) / .07, 0, 1) * (Math.abs(H.sx) < .5 && Math.abs(H.sy) < .5 ? 1 : 0);
        if (light > 0 && ang < .44) { const w = damp(A.aim, dt) * (1 - smooth(.26, .44, ang)) * light; p.aimYaw += ey * w; p.aimPitch += ep * w; }
        if (H.apW > 0) { const w = damp(A.auto, dt) * H.apW; p.aimYaw += ey * w; p.aimPitch += ep * w; }
      }
    } else if (arcade && idle && !akeep) p.aimPitch *= 1 - Math.min(1, .9 * dt);
    p.aimPitch = clamp(p.aimPitch, -MAX_PITCH, MAX_PITCH);
    const off = wrap(p.aimYaw - p.yaw); p.aimYaw = p.yaw + clamp(off, -1.3, 1.3);

    // ---- Seeker: tail lock and the quick turn ----
    let L = 0, appr = false; ui.turnTo = false;
    if (p.role === 'seeker' && st.snitch.active && live) {
      const s = st.snitch, dx = s.pos.x - p.pos.x, dy = s.pos.y - p.pos.y, dz = s.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz) || 1, cp = Math.cos(p.pitch);
      const nose = (dx * Math.cos(p.yaw) * cp + dy * Math.sin(p.pitch) + dz * Math.sin(p.yaw) * cp) / d, ang = Math.acos(clamp(nose, -1, 1));
      const sy = wrap(Math.atan2(dz, dx) - p.aimYaw), away = arcade ? (Math.abs(steerX) > .1 && Math.sign(steerX) !== Math.sign(sy) && Math.abs(sy) > .15) || (Math.abs(steerY) > .1 && Math.sign(steerY) !== Math.sign(Math.atan2(dy, Math.hypot(dx, dz)) - p.aimPitch)) : (mx * sy < 0 && Math.abs(mx) > .045) || (inp.thr || 0) < -.3;   // steering hard away or braking breaks it
      const want = (H.lock > .3 ? d < A.lockD * 1.5 && ang < A.lockAng * 1.7 : d < A.lockD && ang < A.lockAng) && !away;   // easier to keep than to get appr = d < 30 && ang < 1.6;
      H.lock = want ? Math.min(1, H.lock + dt / .35) : Math.max(0, H.lock - dt / .25); L = H.lock * A.lock;
      if (L > 0) { // heading follows its jinks with a slight lag; speed matches it, boost held back
        const t = .15, tx = s.pos.x + s.vel.x * t - p.pos.x, ty = s.pos.y + s.vel.y * t - p.pos.y, tz = s.pos.z + s.vel.z * t - p.pos.z, w = damp(8, dt) * L;
        c.turn = 1 + .8 * L; p.aimYaw += wrap(Math.atan2(tz, tx) - p.aimYaw) * w; p.aimPitch += (clamp(Math.atan2(ty, Math.hypot(tx, tz)), -MAX_PITCH, MAX_PITCH) - p.aimPitch) * w;
      }
      if (d < 25 && nose < -.17) { // well behind and close: swing round fast, the camera leads the turn
        ui.turnTo = true; p.aimYaw += sy * damp(6, dt); c.turn = A.qturn;
      }
    } else H.lock = 0;
    M.lockL = L; ui.lock = L; F.locked = L > .5;
    p.aimPitch = clamp(p.aimPitch, -MAX_PITCH, MAX_PITCH); { const o = wrap(p.aimYaw - p.yaw); p.aimYaw = p.yaw + clamp(o, -1.3, 1.3); }

    if (beat) { c.hover = true; c.wx = c.wy = c.wz = 0; }
    else if (st.phase === 'countdown') { c.hover = true; c.wy = (p.home.y + Math.sin(st.t * 1.6) * .4 - p.pos.y) * 3; c.wx = (p.home.x - p.pos.x) * 2; c.wz = (p.home.z - p.pos.z) * 2; }
    else if (st.phase === 'penalty' && !M.penLive) { c.hover = true; c.wx = p.vel.x * .5; c.wz = p.vel.z * .5; }
    else if (akeep) { // Arcade Keeper: arrows slide and lift, it always faces the ball and drifts to cover it
      const d = dirOf(p.team), gx = -d * HOOP_X + d * 3.6; c.hover = true;
      p.aimYaw += wrap(Math.atan2(q.pos.z - p.pos.z, q.pos.x - p.pos.x) - p.aimYaw) * damp(6, dt); p.aimPitch = 0;
      const near = Math.hypot(p.pos.x - gx, p.pos.z) < 30, gz = clamp(q.pos.z * .14, -6, 6), gy = clamp(19 + (q.pos.y - 19) * .2, 14, 24);
      c.wx = clamp((gx - p.pos.x) * 3, -16, 16) * (near ? 1 : .8); c.wz = Math.abs(steerX) > .1 ? steerX * d * 15 : clamp((gz - p.pos.z) * 2, -7, 7) * H.apW;
      c.wy = Math.abs(steerY) > .1 ? steerY * 14 : clamp((gy - p.pos.y) * 2, -7, 7) * H.apW;
    } else if (p.role === 'keeper') { // hover and strafe, always facing where you look
      const cy = Math.cos(p.aimYaw), sy = Math.sin(p.aimYaw), f = (inp.thr || 0) * (inp.boost ? 26 : 16), s = (inp.strafe || 0) * (inp.boost ? 23 : 17), bo = inp.boost;
      c.hover = true; c.boost = !!bo; c.wx = cy * f - sy * s; c.wz = sy * f + cy * s; c.wy = (inp.climb || 0) * (bo ? 18 : 14) + (inp.thr || 0) * Math.sin(p.aimPitch) * 12;
      // guard line: settle 3.6 m off the hoop plane, clear of posts and rings
      if (Math.abs(p.pos.z) < 15 && p.pos.y < 28) { const x = p.pos.x - (p.pos.x > 0 ? HOOP_X : -HOOP_X), s = x >= 0 ? 1 : -1, g = 3.6 - x * s; if (g > -1.5) c.wx = s * Math.max(c.wx * s, g * 4); }
      if (bo && p.boost <= 0) { c.wx *= .7; c.wz *= .7; }
    } else if (arcade) { // auto-throttle: cruise, boost when the target is far ahead, match speed when close
      c.strafe = c.climb = 0;
      if (!tgt) c.thr = .3;
      else if (M.tut && M.tut.stop) c.speed = clamp((td - .5) * 1.1, 0, 30);
      else if (Math.abs(eh) > .5 && td < 26) c.speed = 10;   // close and off to the side: slow down to turn inside it rather than circle
      else if (Math.abs(eh) > 1.2) c.speed = 17;
      else if (F.kind === 'snitch' && td < 26 && !tutT) { const s = st.snitch.vel; c.speed = clamp(Math.hypot(s.x, s.y, s.z) + (td - 2.5) * 1.1, 8, SPEED.max); }
      else { c.thr = .55; c.boost = td > 40 && Math.abs(ey) < .45 && Math.abs(ep) < .5 && (p.boosting || p.boost > .3); }
    } else { c.thr = inp.thr || 0; c.strafe = inp.strafe || 0; c.climb = inp.climb || 0; c.boost = !!inp.boost; }
    // closing on the Snitch: the closing speed shrinks with distance so you arrive behind it instead of flying past; locked = matched
    if ((L > .3 || appr) && !beat) {
      // cap by how fast it is going your way, so a Snitch cutting sideways makes you slow down and turn rather than overshoot
      const s = st.snitch, sv = Math.hypot(s.vel.x, s.vel.y, s.vel.z), d = dist(s.pos, p.pos), cpi = Math.cos(p.pitch), vf = s.vel.x * Math.cos(p.yaw) * cpi + s.vel.y * Math.sin(p.pitch) + s.vel.z * Math.sin(p.yaw) * cpi;
      const cap = Math.max(8, vf) + Math.max(0, d - 3) * (A.lock >= .8 ? 1.3 : 2.6);
      const meant = c.speed >= 0 ? c.speed : c.boost ? SPEED.boost : c.thr > 0 ? SPEED.cruise + (SPEED.max - SPEED.cruise) * c.thr : SPEED.cruise * (1 + c.thr);
      if (L > .3) c.speed = clamp(sv + (d - 4) * 1.3, 6, SPEED.boost); else if (meant > cap) c.speed = cap;
      if (c.speed >= 0 && c.speed < SPEED.boost - 1) c.boost = false;
    }
    else if (ui.turnTo && !beat) c.speed = Math.min(c.speed >= 0 ? c.speed : 99, 15);
    // Keeper magnetism: a gentle pull towards where an incoming shot will cross
    if (p.role === 'keeper' && c.hover && KT.on && live) { c.wy += clamp((KT.y - p.pos.y) * 3, -9, 9) * A.magnet; c.wz += clamp((KT.z - p.pos.z) * 3, -9, 9) * A.magnet; }

    // double-tap strafe = dodge-roll
    H.tapT += dt; const sg = Math.sign(Math.abs(inp.strafe || 0) > .5 ? inp.strafe : 0); let dodge = inp.dodge || 0;
    if (sg && sg !== H.lastS) { if (sg === H.tapS && H.tapT < .28) dodge = sg; H.tapS = sg; H.tapT = 0; } H.lastS = sg;
    if (dodge && p.dodgeCd <= 0 && p.stun <= 0 && st.phase !== 'countdown') {
      p.dodgeT = .55; p.dodgeCd = 1.1; p.dodgeDir = Math.sign(dodge); p.knock.x += -Math.sin(p.yaw) * 20 * p.dodgeDir; p.knock.z += Math.cos(p.yaw) * 20 * p.dodgeDir;
      if (p.role === 'keeper') dive(p, -Math.sin(p.yaw) * p.dodgeDir, 0, Math.cos(p.yaw) * p.dodgeDir);
    }
    const fire = fireIn, pass = passIn, act = actIn, fireE = fire && !H.fire, passE = pass && !H.pass, actE = act && !H.act, fireUp = !fire && H.fire;
    H.fire = fire; H.pass = pass; H.act = act; M.callT -= dt;
    if (inp.tab && p.role === 'chaser' && st.phase !== 'penalty') cycle();
    ui.prompt = null; ui.lockId = null; ui.aimHoop = null; ui.passTargetId = null; ui.shotIn = false; ui.grabNow = false;
    // aim point of view: the camera sits behind and above the rider
    const cp = Math.cos(p.aimPitch), ax = Math.cos(p.aimYaw) * cp, ay = Math.sin(p.aimPitch), az = Math.sin(p.aimYaw) * cp;
    if (p.stun > 0 || !play || beat) { H.charge = ui.charge = 0; H.bf = H.ba = H.kb = 0; F.inRange = F2.inRange = false; if (st.penalty && M.penLive && p.id !== st.penalty.shooterId) ui.prompt = p.id === st.penalty.keeperId ? null : 'Penalty shot'; return; }
    const KEY = arcade ? 'Space' : 'Left click';

    if (p.hasQuaffle) {
      // aimed hoop: the one nearest the centre of the screen (Arcade: the one furthest from the Keeper)
      const d = dirOf(p.team), gx = d * HOOP_X; let best = -1, ba = .34;
      if (p.role === 'chaser') for (let i = 0; i < 3; i++) {
        const h = HOOPS[i], x = gx - (p.pos.x - ax * 7), y = h.y - (p.pos.y - ay * 7 + 2), z = h.z - (p.pos.z - az * 7), l = Math.hypot(x, y, z), a = Math.acos(clamp((x * ax + y * ay + z * az) / l, -1, 1));
        if (l < 110 && a < ba) { ba = a; best = i; }
      }
      const dg = Math.hypot(gx - p.pos.x, p.pos.z);
      if (arcade && p.role === 'chaser') { const fx = Math.cos(wrap(Math.atan2(HOOPS[H.hoop].z - p.pos.z, gx - p.pos.x) - p.yaw)); best = dg < 75 && fx > .2 && (gx - p.pos.x) * d > 3 ? F.idx : -1; ba = 0; }
      const penal = st.phase === 'penalty'; if (best >= 0) ui.aimHoop = best;
      const m = penal ? null : bestPass(M, p, true); if (m) ui.passTargetId = m.id;
      if (p.role === 'chaser') F.inRange = best >= 0 && dg < (arcade ? 55 : 45);
      if (p.role === 'keeper') ui.prompt = penal ? null : Math.hypot(p.pos.x + d * HOOP_X, p.pos.z) > 28 ? 'Throw it out now' : `${KEY} to throw out`;
      else if (penal) ui.prompt = 'Penalty: beat the Keeper';
      else if (best >= 0 && dg < 45) ui.prompt = H.charge > 0 ? 'Release to shoot' : arcade ? 'Hold Space to shoot' : 'Hold left click to shoot';
      else if (Math.abs(p.pos.x - gx) < 7) ui.prompt = 'Throw it, don\'t carry it through';
      if (p.role === 'keeper' && !penal) { if ((fireE || passE || M.holdT > 6) && m) passTo(M, p, m); else if (fireE) { solve(q.pos, p.pos.x + ax * 50, p.pos.y + ay * 50 + 2, p.pos.z + az * 50, 36, hp); M.releaseLoose(p, hp); } }
      else if (passE && m) { passTo(M, p, m); H.charge = 0; }
      else if (fire && (H.charge > 0 || fireE)) H.charge = Math.min(1, H.charge + dt / .75);
      else if (fireUp && H.charge > 0) {
        const sp = 31 + H.charge * 17; let dx = ax, dy = ay, dz = az;
        if (best >= 0) { // pull the throw towards the aimed hoop: full help near the middle, none at the edge (Arcade: always full)
          const h = HOOPS[best]; solve(q.pos, gx, h.y, h.z, sp, hp); const l = Math.hypot(hp.x, hp.y, hp.z), w = arcade ? 1 : (1 - smooth(.07, .34, ba)) * .96;
          dx = lerp(dx, hp.x / l, w); dy = lerp(dy, hp.y / l, w); dz = lerp(dz, hp.z / l, w); const n = Math.hypot(dx, dy, dz); dx /= n; dy /= n; dz /= n;
        }
        // shoot() adds a share of your own speed, so a fast run-up throws harder
        shoot(M, p, dx, dy, dz, sp); H.charge = 0; H.everShot = true;
      }
    } else {
      H.charge = 0; const hold = q.holder !== null ? P[q.holder] : null;
      if (p.role === 'chaser') {
        const opp = hold && hold.team !== p.team, dd = opp ? dist(hold.pos, p.pos) : 99;
        const front = opp && ((hold.pos.x - p.pos.x) * Math.cos(p.yaw) + (hold.pos.z - p.pos.z) * Math.sin(p.yaw)) / (dd + .01) > -.1, reach = opp && dd < A.steal && front;
        if (reach) { ui.lockId = hold.id; ui.prompt = arcade ? 'Space to steal' : 'E to steal'; }
        if (opp && (fireE || actE)) H.ba = A.buf;
        if (H.ba > 0 && reach && p.tackleCd <= 0) { H.ba = 0; tackle(M, p); }
        if (F.kind === 'player' && F.action === 'Steal') F.inRange = reach && p.tackleCd <= 0;
        else if (F.kind === 'player') F.inRange = dd > 0 && dist(hold.pos, p.pos) > 5 && dist(hold.pos, p.pos) < 85;
        else if (F.kind === 'quaffle') F.inRange = F.dist < 2.3 + A.catchR;
        if (passE && hold && hold.team === p.team) M.callT = 2.5;
        if (M.callT > 0) ui.prompt = 'Calling for the ball';
      } else if (p.role === 'beater') {
        // bat whichever Bludger is in reach (nearest first); auto-aim at the best opponent in front
        let b = null, bd = 1e9; for (let i = 0; i < 2; i++) { const o = st.bludgers[i]; if (o.off || o.by === p.team) continue; const l = dist(o.pos, p.pos); if (l < bd) { bd = l; b = o; } }
        let best = null, bs = A.batCone; for (let i = 0; i < 7; i++) { const o = P[(1 - p.team) * 7 + i]; if (o.hidden) continue; const x = o.pos.x - p.pos.x, y = o.pos.y - p.pos.y, z = o.pos.z - p.pos.z, l = Math.hypot(x, y, z); if (l > 75 || l < 2) continue;
          const a = Math.acos(clamp((x * ax + y * ay + z * az) / l, -1, 1)) - (o.hasQuaffle ? .12 : 0) - (o.stun > 0 || o.hitCd > 0 ? -.5 : 0); if (a < bs) { bs = a; best = o; } }
        if (best) ui.lockId = best.id;
        const can = !!b && bd < A.bat; if (can) ui.prompt = `${KEY} to bat`;
        if (fireE) { H.bf = A.buf; if (H.swingT <= 0 && p.swingCd <= 0) { setAnim(p, 'swing'); H.swingT = .55; } }
        if (H.bf > 0 && can && p.swingCd <= 0) { H.bf = 0; bat(M, p, b, best); }
        F.inRange = can && p.swingCd <= 0 && F.idx !== null && st.bludgers[F.idx] === b;
        if (best && b && bd < A.bat * 2.5) { setF(F2, 'player', best.id, best.pos, 'Hit'); F2.inRange = can; F2.dist = dist(best.pos, p.pos); st.ui.focus2 = F2; }
      } else if (p.role === 'keeper') {
        const ox = -dirOf(p.team) * HOOP_X, opp = hold ? hold.team !== p.team : P[q.by].team !== p.team;
        let t = -1; if (!hold && opp && q.mode === 'shot') t = crossing(q, ox, hp);
        const threat = t >= 0 && Math.abs(hp.z) < 14;
        if (threat) { ui.aimHoop = near(hp.y, hp.z); ui.shotIn = true; ui.prompt = arcade ? 'Shot! Space to dive' : 'Shot! Dive'; }
        else if (hold && opp && hold.aiCharge > .25) ui.aimHoop = hold.aiHoop;
        if (st.phase === 'penalty' && !threat) ui.prompt = 'Save the penalty';
        const sdive = () => { crossing(q, p.pos.x, hp); const y = hp.y - p.pos.y, z = hp.z - p.pos.z, l = Math.hypot(y, z) || 1; p.knock.y = p.knock.z = 0; dive(p, 0, y / l * Math.min(1, l / 3), z / l * Math.min(1, l / 3)); };
        if (fireE && p.diveT < -.3) {
          if (threat) sdive();
          else { H.kb = A.buf; const s = inp.strafe || (akeep ? steerX * dirOf(p.team) : 0), u = inp.climb || (akeep ? steerY : 0); if (s || u) dive(p, -Math.sin(p.yaw) * s, u, Math.cos(p.yaw) * s); else dive(p, ax * .6, ay, az * .6); }
        } else if (fireE) H.kb = A.buf;
        // pressed a moment early: the dive bends towards the shot once it is on its way
        if (H.kb > 0 && threat && (p.diveT > 0 || p.diveT < -.3)) { H.kb = 0; sdive(); }
        if (KT.on) { const r = (p.diveT > 0 ? 3.1 : 2) + A.save + (p.diveT < -.3 ? 3 : 0); F.inRange = Math.hypot(KT.y - p.pos.y, KT.z - p.pos.z) < r; }
        else if (F.kind === 'quaffle') F.inRange = F.dist < 2 + A.save;
      } else if (p.role === 'seeker') {
        const g = M.seek[p.team], s = st.snitch; H.grabT -= dt;
        if (!s.active) { ui.snitchSeen = false; if (st.snitchIn < 10 && !M.tut) ui.prompt = 'The Snitch is nearly out'; H.bf = 0; }
        else {
          const see = g.d < 18 || (g.d < 60 && g.cos > .88) || (g.d < 35 && g.cos > .6); H.seenT = see ? 1.6 : H.seenT - dt;
          const was = ui.snitchSeen; ui.snitchSeen = H.seenT > 0; if (ui.snitchSeen && !was) M.ev('snitchSpotted', { id: p.id });
          // a fixed, fair reach: no timing lottery
          ui.grabNow = g.meter >= 1 && g.d < A.snReach && g.cos > A.snCos; F.inRange = ui.grabNow;
          if (g.meter >= 1) ui.prompt = ui.grabNow ? 'Grab it!' : 'Close in'; else if (ui.snitchSeen) ui.prompt = g.d < 16 ? null : 'Get on its tail';
          if (fireE) { H.bf = A.buf; H.bfLive = true; if (H.grabT <= 0) { setAnim(p, 'reach'); H.grabT = .5; } }
          if (H.bf > 0 && ui.grabNow) { H.bf = 0; H.bfLive = false; caught(p); }
          else if (H.bfLive && H.bf <= 0) { // the press ran out without a catch
            H.bfLive = false; if (g.d < 14 && g.meter > .2 && A.miss > 0) { g.meter = Math.max(0, g.meter - A.miss); M.sn.tellT = A.tell; M.sn.tellP = .5; M.ev('grabMiss', { id: p.id }); }
          }
        }
      }
    }
    ui.charge = H.charge;
    if (p.role === 'seeker') { ui.snitchGrab = M.seek[p.team].meter; } ui.rivalGrab = M.seek[1 - p.team].meter;
  }
  function near(y, z) { let b = 0, bd = 1e9; for (let i = 0; i < 3; i++) { const r = Math.hypot(y - HOOPS[i].y, z - HOOPS[i].z); if (r < bd) { bd = r; b = i; } } return b; }
  function dive(p, x, y, z) { p.diveT = .6; setAnim(p, 'reach'); p.knock.x += x * 24; p.knock.y += y * 20; p.knock.z += z * 24; }
  function cycle() { const b = ht * 7, i = st.humanId - b; if (i < 0 || i > 2) return; const c = q.holder; let n = b + (i + 1) % 3; if (c !== null && c >= b && c < b + 3 && c !== st.humanId) n = c; setHuman(n); }

  // riders brushing past and crashing into each other
  function contacts() {
    for (let i = 0; i < 14; i++) for (let j = i + 1; j < 14; j++) {
      const a = P[i], b = P[j], dx = b.pos.x - a.pos.x; if (dx > 1.7 || dx < -1.7 || a.hidden || b.hidden) continue; const dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dy, dz); if (d > 1.7 || d < 1e-4) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d, o = (1.7 - d) * .5; a.pos.x -= nx * o; a.pos.y -= ny * o; a.pos.z -= nz * o; b.pos.x += nx * o; b.pos.y += ny * o; b.pos.z += nz * o;
      const va = a.vel.x * nx + a.vel.y * ny + a.vel.z * nz, vb = -(b.vel.x * nx + b.vel.y * ny + b.vel.z * nz), cl = va + vb;
      if (cl > 12 && a.bumpCd <= 0 && b.bumpCd <= 0) {
        a.bumpCd = b.bumpCd = 1.2; const f = Math.min(9, cl * .2); a.knock.x -= nx * f; a.knock.y -= ny * f; a.knock.z -= nz * f; b.knock.x += nx * f; b.knock.y += ny * f; b.knock.z += nz * f; a.eng *= .8; b.eng *= .8;
        M.ev('bump', { id: a.human ? a.id : b.id });
        if (a.team !== b.team && cl > 26) { const at = va > vb ? a : b; if (R() < (at.human && !M.auto ? .25 : .1)) foul('blatching', at); }
      }
    }
  }

  function step(input) {
    if (st.phase === 'penalty' && !st.penalty) go('play');
    if (M.tut && M.tut.frozen(input)) { for (let i = 0; i < 14; i++) copy(P[i].prev, P[i].pos); copy(q.prev, q.pos); copy(st.snitch.prev, st.snitch.pos); for (const b of st.bludgers) copy(b.prev, b.pos); return; }
    const dt = DT; st.t += dt; st.phaseT += dt; M.auto = !input || st.humanId === null;
    for (let i = 0; i < 14; i++) { const p = P[i]; copy(p.prev, p.pos); resetCtrl(p.ctrl); }
    copy(q.prev, q.pos);
    if (!M.tut) phases(dt);
    const inp = input || BLANK;
    think(M, dt);
    if (M.tut) M.tut.pre(dt, input);
    if (!M.auto) human(P[st.humanId], inp, dt);
    for (let i = 0; i < 14; i++) {
      const p = P[i]; if (p.hidden) continue; const was = p.boosting, hit = fly(p, p.ctrl, dt);
      if (p.boosting && !was) M.ev('boostStart', { id: i });
      if (hit > 8) M.ev('bump', { id: i });
    }
    contacts();
    for (let i = 0; i < 14; i++) { const o = P[i].pos, e = Math.hypot(o.x / PITCH.halfLength, o.z / PITCH.halfWidth); if (e > 1) { o.x /= e; o.z /= e; } o.y = clamp(o.y, PITCH.floor, PITCH.ceiling); }
    // a team that is playing well lifts its Seeker, so goals matter to the Snitch race as well
    const edge = clamp((st.score[0] - st.score[1]) / 90, -.45, .45); M.nerve[0] = 1 + edge; M.nerve[1] = 1 - edge;
    stepQuaffle(M, dt); stepBludgers(M, dt); stepSnitch(M, dt); tail(M, dt);
    if (M.tut) M.tut.post(dt);
    // lingering two-up in the scoring area: stooging
    if (st.phase === 'play' && q.holder !== null && P[q.holder].role === 'chaser') {
      const t = P[q.holder].team, gx = dirOf(t) * HOOP_X; let n = 0, w = null; for (let i = t * 7; i < t * 7 + 3; i++) if (inArea(P[i].pos, gx)) { n++; if (!P[i].hasQuaffle) w = P[i]; }
      M.stoogeT = n > 1 ? (M.stoogeT || 0) + dt : 0; if (M.stoogeT > 4) { M.stoogeT = 0; if (R() < .5) foul('stooging', w); }
    } else M.stoogeT = 0;
  }

  return { state: st, step, drainEvents() { const e = events; events = []; return e; }, stats: M.stats, setRole, cycleChaser: cycle, M };
}
