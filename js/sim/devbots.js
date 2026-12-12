window.bot=(m,react=1)=>{const st=m.state,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));const mem={f:0,hoop:1,rel:false};
 const H=[[-9,17],[0,22],[9,17]];
 return ()=>{const p=st.players[st.humanId],d=p.team?-1:1,u=st.ui,q=st.quaffle,I={mx:0,my:0,thr:1,strafe:0,climb:0,boost:false,fire:false,pass:false,act:false};mem.f++;
  const aim=(x,y,z,k=.12)=>{const dx=x-p.pos.x,dy=y-p.pos.y,dz=z-p.pos.z,h=Math.hypot(dx,dz);const ey=wrap(Math.atan2(dz,dx)-p.aimYaw),ep=Math.atan2(dy,h)-p.aimPitch;I.mx=Math.max(-.06,Math.min(.06,ey*k));I.my=Math.max(-.05,Math.min(.05,ep*k));return [Math.hypot(h,dy),Math.abs(ey)];};
  const dist=o=>Math.hypot(o.pos.x-p.pos.x,o.pos.y-p.pos.y,o.pos.z-p.pos.z);
  if(p.role==='chaser'){const gx=d*122;
   if(p.hasQuaffle){const k=st.players[(1-p.team)*7+3]; if(mem.f%40===0||!mem.had){let b=0;H.forEach((h,i)=>{if(Math.hypot(k.pos.y-h[1],k.pos.z-h[0])>Math.hypot(k.pos.y-H[b][1],k.pos.z-H[b][0]))b=i});mem.hoop=b;}mem.had=1;
    const dg=Math.hypot(gx-p.pos.x,p.pos.z);const past=(gx-p.pos.x)*d<8; if(past||mem.turn>0){mem.turn=past?120:mem.turn-1;aim(gx-d*60,24,0);return I;}
    const h=H[mem.hoop];aim(gx,h[1],h[0]);I.boost=dg>45; let pr=99;for(let i=0;i<3;i++)pr=Math.min(pr,dist(st.players[(1-p.team)*7+i]));
    if(dg<34&&u.aimHoop===mem.hoop){mem.ch=(mem.ch||0)+1;I.fire=mem.ch<28;if(mem.ch>30)mem.ch=0;}else if(pr<5&&u.passTargetId!==null&&mem.f%20===0&&dg>40)I.pass=true;
   }else{mem.had=0;mem.ch=0;const h=q.holder!==null?st.players[q.holder]:null; if(h&&h.team===p.team){aim(h.pos.x+d*10,h.pos.y,h.pos.z+(h.pos.z>0?-18:18)); if(mem.f%90===0)I.pass=true;}
    else{const t=Math.min(1.2,dist({pos:q.pos})/36);const [dd]=aim(q.pos.x+q.vel.x*t,q.pos.y+q.vel.y*t,q.pos.z+q.vel.z*t);I.boost=dd>15;I.act=dd<5&&mem.f%12<3; if(dd<6&&h)I.thr=.5;}}
  }else if(p.role==='seeker'){const s=st.snitch;I.thr=0; if(!s.active||!(u.snitchSeen||mem.know>0)){mem.wa=(mem.wa||0)+.004;aim(Math.cos(mem.wa)*80,26,Math.sin(mem.wa)*35);if(s.active&&dist(s)<60*react)mem.know=200;return I;}
   mem.know=u.snitchSeen?200:mem.know-1; const dd=dist(s),t=dd/45;const [,ey]=aim(s.pos.x+s.vel.x*t,s.pos.y+s.vel.y*t,s.pos.z+s.vel.z*t,.16);const sv=Math.hypot(s.vel.x,s.vel.y,s.vel.z);const want=sv+(dd-(u.snitchGrab>=1?1:4))*1.2; I.thr=want>26?1:want<p.speed-2?-1:0;I.boost=want>36&&ey<.4;I.fire=u.grabNow&&mem.f%8===0;
  }else if(p.role==='keeper'){const b=q.pos;aim(b.x,b.y,b.z,.1);I.thr=0;let ty=19,tz=Math.max(-5,Math.min(5,b.z*.12)),tx=-d*118; if(u.aimHoop!==null){tz=H[u.aimHoop][0]*.8;ty=H[u.aimHoop][1];}
   // move in world: right = (-sin yaw, cos yaw)
   const rx=-Math.sin(p.aimYaw),rz=Math.cos(p.aimYaw),ex=tx-p.pos.x,ez=tz-p.pos.z;I.strafe=Math.max(-1,Math.min(1,(ex*rx+ez*rz)*.4));I.thr=Math.max(-1,Math.min(1,(ex*Math.cos(p.aimYaw)+ez*Math.sin(p.aimYaw))*.3));I.climb=Math.max(-1,Math.min(1,(ty-p.pos.y)*.4));
   if(u.shotIn){mem.sh=(mem.sh||0)+1;if(mem.sh>14)I.fire=mem.sh%6<3;}else mem.sh=0; if(p.hasQuaffle)I.fire=mem.f%30<3;
  }else{let b=st.bludgers[0];if(dist(st.bludgers[1])<dist(b))b=st.bludgers[1];const t=dist(b)/50;aim(b.pos.x+b.vel.x*t,b.pos.y+b.vel.y*t,b.pos.z+b.vel.z*t);I.fire=dist(b)<5&&mem.f%10<4;}
  return I;};};
window.runH=async(n,opts,per)=>{const {createMatch}=await import('/js/sim/index.js');const T={h:0,a:0,ck:0,hw:0,myCatch:0,myGoals:0,myShots:0,mySteal:0,sv:0,oppSh:0,bat:0,hum_hit:0,pen:0,kf:0,unc:0,loose:0,held:0};const out=[];
 for(let s=1;s<=n;s++){const m=createMatch({seed:s,...opts}),b=bot(m),id=m.state.humanId;let i=0;for(;i<60*1300&&m.state.phase!=='ended';i++){m.step(b());for(const e of m.drainEvents()){if(e.id===id||e.from===id){if(e.type==='goal')T.myGoals++;if(e.type==='shot')T.myShots++;if(e.type==='steal')T.mySteal++;if(e.type==='save')T.sv++;if(e.type==='bat')T.bat++;if(e.type==='bludgerHit')T.hum_hit++;if(e.type==='snitchCaught')T.myCatch++;}if(e.type==='penaltyStart')T.pen++;if(e.type==='foul'&&e.id===id)T.kf++;if(e.type==='bludgerHit')T.loose++;}if(m.state.quaffle.holder===id)T.held++;}
  T.h+=m.stats.goals[0]*10;T.a+=m.stats.goals[1]*10;T.ck+=m.state.clock;if(m.state.winner===0)T.hw++;T.oppSh+=m.stats.shots[1];if(m.state.clock>1199)T.unc++;out.push(m.state.score.join('-')+'@'+Math.round(m.state.clock));}
 for(const k in T)if(k!=='hw'&&k!=='myCatch'&&k!=='unc')T[k]=+(T[k]/n).toFixed(1);T.held=Math.round(T.held/60);return (per?out.join(' '):'')+JSON.stringify(T);};
window.runM = async (n, opts, per) => {
 const {createMatch}=await import('/js/sim/index.js'); const out=[]; let t0=performance.now(), steps=0;const tot={n:0,h:0,a:0,ck:0,sh:0,sv:0,g:0,hit:0,bat:0,pass:0,int:0,tk:0,st:0,f:0,rim:0,bad:0,oob:0,maxPh:0,uncaught:0,hw:0};
 for(let s=1;s<=n;s++){ const m=createMatch({role:'spectate',seed:s,...opts}); const c={};let i=0,mp=0;
  for(;i<60*1300&&m.state.phase!=='ended';i++){ m.step(null); steps++; for(const e of m.drainEvents()) c[e.type]=(c[e.type]||0)+1;
   if(i%7==0){ for(const p of m.state.players){ if(!isFinite(p.pos.x+p.pos.y+p.pos.z+p.yaw+p.roll+p.eng)) {tot.bad++;i=1e9;} if(Math.hypot(p.pos.x/150,p.pos.z/62)>1.001||p.pos.y<1.19||p.pos.y>62.1) tot.oob++; } if(!isFinite(m.state.quaffle.pos.x+m.state.snitch.pos.x+m.state.bludgers[0].pos.x)) {tot.bad++;i=1e9;} if(m.state.phase!=='play') mp=Math.max(mp,m.state.phaseT);} }
  const S=m.stats,k=m.state; tot.n++;tot.h+=S.goals[0]*10;tot.a+=S.goals[1]*10;tot.ck+=k.clock;tot.sh+=S.shots[0]+S.shots[1];tot.sv+=S.saves[0]+S.saves[1];tot.g+=S.goals[0]+S.goals[1];tot.hit+=S.hits;tot.bat+=S.bats;tot.pass+=S.passes;tot.int+=S.intercepts;tot.tk+=S.tackles;tot.st+=S.steals;tot.f+=S.fouls;tot.rim+=c.rim||0;tot.maxPh=Math.max(tot.maxPh,mp);if(!c.snitchCaught)tot.uncaught++;if(k.winner===0)tot.hw++;
  if(per)out.push(k.score.join('-')+'@'+Math.round(k.clock)); }
 for(const k in tot) if(!['n','bad','oob','maxPh','uncaught','hw'].includes(k)) tot[k]=+(tot[k]/n).toFixed(1);
 return out.join(' ')+JSON.stringify(tot)+' ms/step '+((performance.now()-t0)/steps).toFixed(4); };
// Clean-shot probe: an unmarked human Chaser shoots from `dist` metres out. feint = swing to the far hoop just before release.
window.shotProbe=async(n,difficulty,dist,feint,move)=>{const {createMatch}=await import('/js/sim/index.js');let g=0,sv=0;const A=[[-9,17],[0,22],[9,17]];
 for(let s=1;s<=n;s++){const m=createMatch({role:'chaser',seed:s,difficulty}),st=m.state,P=st.players,p=P[st.humanId],q=st.quaffle;for(let i=0;i<190;i++)m.step({thr:-1});
  for(const o of P)if(o!==p&&o.id!==10){o.pos.x=-100;o.prev.x=-100;o.stun=o.team?99:0;o.hasQuaffle=false;}const k=P[10];k.hasQuaffle=false;k.pos.x=118.5;k.pos.y=19;k.pos.z=0;
  const x0=122-dist-(move?19:0);p.pos.x=x0;p.pos.y=20;p.pos.z=0;p.yaw=p.aimYaw=0;p.vel.x=p.eng=move?24:0;p.hitCd=99;q.holder=p.id;p.hasQuaffle=true;q.mode='held';q.by=p.id;
  const first=feint?0:s%3,second=feint?2:first;let done=0;m.drainEvents();
  for(let i=0;i<220&&!done;i++){const h=A[i<48+60-10?first:second],dx=122-p.pos.x+7,dy=h[1]-p.pos.y-2,dz=h[0]-p.pos.z;const ey=Math.atan2(dz,dx)-p.aimYaw,ep=Math.atan2(dy,Math.hypot(dx,dz))-p.aimPitch;
   if(!move){p.pos.x=x0;}const wind=i>=60&&i<108;m.step({mx:ey*.5,my:ep*.5,thr:move?0:-1,fire:wind});if(move&&i<60)p.pos.x=x0;
   for(const e of m.drainEvents()){if(e.type==='goal'){g++;done=1;}if(e.type==='save'){sv++;done=1;}}}}
 return `${difficulty} ${dist}m ${feint?'feint':'straight'}${move?' moving':''}: goal ${Math.round(g/n*100)}% save ${Math.round(sv/n*100)}%`;};
window.probeAll=async()=>{const r=[];for(const d of ['easy','normal','hard'])for(const x of [18,25,40])for(const f of [0,1])r.push(await shotProbe(100,d,x,f,0));for(const f of [0,1])r.push(await shotProbe(100,'normal',25,f,1));return r.join('\n');};

// ---------- Round 4: a "realistic human" bot ----------
// Sees the world (ui.focus and the balls) `react` seconds late, steers with a wandering error of a few degrees, and presses the
// action when the delayed focus says it is in range. Works for every role in both schemes. o: { react=.25, wobble=.15, seed }
import { rng } from './math.js';
export function rbot(m, o = {}) {
  const st = m.state, arcade = st.opts.mode === 'arcade', D = Math.round((o.react ?? .25) * 60), R = rng((o.seed || st.opts.seed) + 991), sg = o.wobble ?? .15;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), cl = (v, a, b) => v < a ? a : v > b ? b : v, buf = [];
  let nY = 0, nP = 0, f = 0, ax = 0, ay = 0, oneT = 0, fireT = 0;
  const gauss = () => (R() + R() + R() - 1.5) * 2;
  const velOf = F => F.kind === 'snitch' ? st.snitch.vel : F.kind === 'quaffle' ? st.quaffle.vel : F.kind === 'bludger' ? st.bludgers[F.idx].vel : F.kind === 'player' ? st.players[F.idx].vel : { x: 0, y: 0, z: 0 };
  return () => {
    const p = st.players[st.humanId], u = st.ui, F = u.focus, q = st.quaffle, T = st.tutorial; f++;
    const v = F ? velOf(F) : null;
    buf.push(F ? { kind: F.kind, idx: F.idx, action: F.action, x: F.pos.x, y: F.pos.y, z: F.pos.z, vx: v.x, vy: v.y, vz: v.z, inR: F.inRange, shot: u.shotIn, qx: q.pos.x, qy: q.pos.y, qz: q.pos.z, qvx: q.vel.x, qvy: q.vel.y, qvz: q.vel.z } : { kind: null, shot: u.shotIn, qx: q.pos.x, qy: q.pos.y, qz: q.pos.z, qvx: q.vel.x, qvy: q.vel.y, qvz: q.vel.z });
    if (buf.length > 240) buf.shift();
    const s = buf.length > D ? buf[buf.length - 1 - D] : buf[0];
    nY += (-nY * 1.5) / 60 + gauss() * sg / 7.7; nP += (-nP * 1.5) / 60 + gauss() * sg / 7.7 * .6;
    const I = { mx: 0, my: 0, steerX: 0, steerY: 0, thr: 0, strafe: 0, climb: 0, boost: false, fire: false, pass: false, act: false, one: false };
    const press = on => { if (on) { fireT++; if (fireT % 14 < 4) { if (arcade) I.one = true; else I.fire = true; } } else fireT = 0; };
    // steer towards a point: mouse in Classic, arrows (only when clearly off) in Arcade
    const steer = (x, y, z) => {
      const dx = x - p.pos.x, dy = y - p.pos.y, dz = z - p.pos.z, h = Math.hypot(dx, dz); const ey = wrap(Math.atan2(dz, dx) - p.aimYaw) + nY, ep = Math.atan2(dy, h) - p.aimPitch + nP;
      if (arcade) { ax = Math.abs(ey) > .35 ? Math.sign(ey) : Math.abs(ey) < .08 ? 0 : ax; ay = Math.abs(ep) > .3 ? Math.sign(ep) : Math.abs(ep) < .08 ? 0 : ay; I.steerX = ax; I.steerY = ay; }
      else { I.mx = cl(ey * .11, -.05, .05); I.my = cl(ep * .11, -.04, .04); }
      return [Math.hypot(h, dy), Math.abs(ey)];
    };
    const lag = D / 60 * .6;   // people extrapolate what they saw, a bit
    const est = (k = 1) => { const d = Math.hypot(s.x - p.pos.x, s.y - p.pos.y, s.z - p.pos.z), t = cl(d / 40, 0, 1) * k + lag; return [s.x + s.vx * t, s.y + s.vy * t, s.z + s.vz * t]; };
    if (T && !T.ready) { I.fire = I.one = true; return I; }   // 'press Space or click to begin'
    // tutorial rings and the marker come first
    if (T && T.gates.length && !T.complete) {
      const g = T.gates.find(x => x.state === 'next'), tg = g ? g.pos : T.marker ? T.marker.pos : null;
      if (tg) { const [d] = steer(tg.x, tg.y, tg.z); if (!arcade) { if (g) { I.thr = .3; I.boost = T.step === 2; } else { const want = cl(d * .7 - 1, 0, 24); I.thr = want < p.speed - 1 ? -1 : cl(want / 24 - 1, -1, 1); } } }
      return I;
    }
    if (p.role === 'keeper') {
      const d = p.team ? -1 : 1, gx = -d * 122 + d * 3.6; let ty = 19, tz = cl(s.qz * .12, -5, 5);
      if (s.shot && s.qvx * d < 0) { const tt = (p.pos.x - s.qx) / (s.qvx || 1e-6); if (tt > 0 && tt < 3) { ty = s.qy + s.qvy * tt - 2 * tt * tt + nP * 8; tz = s.qz + s.qvz * tt + nY * 8; } }
      if (arcade) { const lz = (tz - p.pos.z) * d, ly = ty - p.pos.y; ax = Math.abs(lz) > 1.6 ? Math.sign(lz) : Math.abs(lz) < .5 ? 0 : ax; ay = Math.abs(ly) > 1.6 ? Math.sign(ly) : Math.abs(ly) < .5 ? 0 : ay; I.steerX = ax; I.steerY = ay; }
      else {
        const ey = wrap(Math.atan2(s.qz - p.pos.z, s.qx - p.pos.x) - p.aimYaw); I.mx = cl(ey * .1, -.04, .04); I.my = cl(-p.aimPitch * .1, -.03, .03);
        const rx = -Math.sin(p.aimYaw), rz = Math.cos(p.aimYaw), ex = gx - p.pos.x, ez = tz - p.pos.z;
        I.strafe = cl((ex * rx + ez * rz) * .5, -1, 1); I.thr = cl((ex * Math.cos(p.aimYaw) + ez * Math.sin(p.aimYaw)) * .3, -1, 1); I.climb = cl((ty - p.pos.y) * .5, -1, 1);
      }
      press(s.inR && s.kind !== 'player' || (p.hasQuaffle && f % 90 === 0));
      return I;
    }
    if (!s.kind) { const w = f * .004; steer(Math.cos(w) * 70, 26, Math.sin(w) * 32); if (!arcade) I.thr = 0; return I; }
    if (p.role === 'seeker') {
      const [x, y, z] = est(.8), [d, ey] = steer(x, y, z), sv = Math.hypot(s.vx, s.vy, s.vz);
      // like a person: full speed while it is getting away, boost to close the last metres once the meter is full
      if (!arcade) { const want = sv + (d - 3) * 1.1, full = u.snitchGrab >= 1; I.thr = d > 7 ? 1 : want > p.speed + 2 ? 1 : want < p.speed - 3 ? -1 : 0; I.boost = ey < .35 && (d > 25 || (full && d > 4.5) || (d > 12 && sv > 26)); }
      press(s.inR);
    } else if (p.role === 'beater') {
      const [x, y, z] = est(.9), [d, ey] = steer(x, y, z);
      if (!arcade) { I.thr = d > 25 ? 1 : d < 10 ? -.4 : 0; I.boost = d > 45 && ey < .3; }
      press(s.inR);
    } else { // chaser
      if (p.hasQuaffle) {
        const [d, ey] = steer(s.x, s.y, s.z); if (!arcade) { I.thr = .6; I.boost = d > 60 && ey < .3; }
        if (T && T.step === 1 && T.lesson === 'chaser') { if (f % 30 === 0) { if (arcade) I.one = true; else I.pass = true; } return I; }
        if (s.inR || oneT > 0) { oneT++; if (oneT < 40) { if (arcade) I.one = true; else I.fire = true; } else oneT = 0; }
      } else {
        oneT = 0; const [x, y, z] = est(1), [d, ey] = steer(x, y, z);
        if (!arcade) { I.thr = 1; I.boost = d > 30 && ey < .3; }
        if (s.action === 'Steal') { if (s.inR) { if (arcade) I.one = f % 12 < 3; else I.act = f % 12 < 3; } }
      }
    }
    return I;
  };
}
// Finish a lesson headlessly with the realistic bot (react 0.15 s). Returns { lesson, mode, complete, seconds, step }.
export async function solveLesson(lesson, mode = 'classic', limit = 240) {
  const { createMatch } = await import('./index.js'), m = createMatch({ tutorial: lesson, mode, seed: 1 }), b = rbot(m, { react: .15, wobble: .08 }), st = m.state; let i = 0;
  for (; i < limit * 60 && !st.tutorial.complete; i++) { m.step(b()); m.drainEvents(); }
  return { lesson, mode, complete: st.tutorial.complete, seconds: Math.round(i / 6) / 10, step: st.tutorial.step };
}
export async function solveAll() { const r = []; for (const mode of ['classic', 'arcade']) for (const l of ['flying', 'chaser', 'keeper', 'beater', 'seeker']) r.push(await solveLesson(l, mode)); return r; }
window.rbot = rbot; window.solveLesson = solveLesson; window.solveAll = solveAll;

// Measure the Round 4 targets with the realistic bot. role: 'seeker' | 'beater' | 'keeper'. Returns a short summary string.
export async function measure(role, n = 20, opts = {}, bo = {}) {
  const { createMatch } = await import('./index.js'); let won = 0, ai = 0, att = 0, ok = 0, sv = 0, ga = 0, sh = 0, catchT = 0, aiT = 0, lost = 0, chase = 0;
  for (let k = 1; k <= n; k++) {
    const m = createMatch({ role, length: 'short', seed: k * 7 + 1, ...opts }), st = m.state, b = rbot(m, bo), id = st.humanId; let a = null;
    const lim = role === 'seeker' ? 60 * 900 : 60 * 240; let behind = false;
    for (let i = 0; i < lim && st.phase !== 'ended'; i++) {
      m.step(b());
      for (const e of m.drainEvents()) {
        if (e.type === 'snitchCaught') { if (e.id === id) { won++; catchT += st.clock - m.M.sn.rel; } else { ai++; aiT += st.clock - m.M.sn.rel; } }
        if (e.type === 'bat' && e.id === id && a) { ok++; att++; a = null; }
        if (e.type === 'save' && e.id === id) sv++;
        if (e.type === 'goal' && e.team !== st.players[id].team) ga++;
        if (e.type === 'shot' && st.players[e.id].team !== st.players[id].team) sh++;
      }
      // "lost behind": the Snitch more than 100 degrees off the nose while within 20 m (counted once per occurrence)
      if (role === 'seeker' && st.snitch.active) { const p = st.players[id], s = st.snitch, dx = s.pos.x - p.pos.x, dy = s.pos.y - p.pos.y, dz = s.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz);
        chase++; const c = (dx * Math.cos(p.yaw) * Math.cos(p.pitch) + dy * Math.sin(p.pitch) + dz * Math.sin(p.yaw) * Math.cos(p.pitch)) / (d || 1), now = d < 20 && c < -0.17;
        if (now && !behind) lost++; behind = now; }
      if (role === 'beater' && st.phase === 'play') {
        const p = st.players[id];
        if (!a) { for (const bl of st.bludgers) if (bl.by !== p.team && bl.mode !== 'cool' && Math.hypot(bl.pos.x - p.pos.x, bl.pos.y - p.pos.y, bl.pos.z - p.pos.z) < 15 && p.stun <= 0) { a = { t: st.t }; break; } }
        else if (st.t - a.t > 10) { att++; a = null; }
      }
    }
  }
  if (role === 'seeker') return `seeker ${JSON.stringify(opts)}: human ${won}/${n} (${Math.round(won / n * 100)}%), AI ${ai} (avg ${ai ? Math.round(aiT / ai) : '-'} s), human avg ${won ? Math.round(catchT / won) : '-'} s after release, lost behind ${(lost / Math.max(1, chase / 3600)).toFixed(1)}/chase-min`;
  if (role === 'beater') return `beater ${JSON.stringify(opts)}: hit within 10 s on ${ok}/${att} attempts (${Math.round(ok / Math.max(1, att) * 100)}%)`;
  return `keeper ${JSON.stringify(opts)}: saves ${sv}, goals against ${ga}, shots ${sh}, save rate ${Math.round(sv / Math.max(1, sv + ga) * 100)}%`;
}
window.measure = measure;
