// Round 5 lesson pacing check. Written by the Engineer (the Reviewer owns js/test). In the page:
//   (await import('/js/test/round5.js')).run() -> { pass, fail, failures[], log[] }
// For all 10 lesson/scheme pairs: a lesson stays frozen until Space/click; after that, every step is played by the devbots solver
// except for the first 1.5 s after it is armed, when there is no input at all, and no step may tick in that window. Every lesson must finish.
import { createMatch } from '../sim/index.js';
import { rbot } from '../sim/devbots.js';
export function run() {
  const failures = [], log = []; let pass = 0, fail = 0;
  for (const mode of ['classic', 'arcade']) for (const lesson of ['flying', 'chaser', 'keeper', 'beater', 'seeker']) {
    const name = lesson + '/' + mode, m = createMatch({ tutorial: lesson, mode, seed: 1 }), st = m.state, T = st.tutorial, b = rbot(m, { react: .15, wobble: .08 }), bad = [];
    const p = st.players[st.humanId], x0 = p.pos.x, z0 = p.pos.z;
    for (let i = 0; i < 180; i++) m.step({});
    if (T.ready || p.pos.x !== x0 || p.pos.z !== z0) bad.push('moved or started before Space/click');
    m.drainEvents(); m.step({ one: true, fire: true }); if (!T.ready) bad.push('did not start on Space/click');
    let armedAt = -1, i = 0;
    for (; i < 60 * 300 && !T.complete; i++) {
      const was = T.armed, quiet = armedAt >= 0 && i - armedAt < 90;
      m.step(quiet ? {} : b());
      if (!was && T.armed) armedAt = i;
      for (const e of m.drainEvents()) if (e.type === 'tutStep' && armedAt >= 0 && i - armedAt < 90) bad.push(`step ${e.step} ticked ${((i - armedAt) / 60).toFixed(2)} s after arming with no input`);
    }
    if (!T.complete) bad.push(`not finished in 300 s (step ${T.step})`);
    if (bad.length) { fail++; failures.push(name + ': ' + bad.join(' | ')); } else pass++;
    log.push(`${name} ${T.complete ? 'done' : 'stuck'} in ${(i / 60).toFixed(1)} s`);
  }
  return { pass, fail, failures, log };
}
