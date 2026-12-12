// The view: owns the renderer, world, riders, effects, UI and sound. See SPEC.md for the API.
import { THREE, U, QUALITY, texturesReady, setAniso, clamp, lerp, sstep } from './core.js';
import { buildSky, buildLights } from './sky.js';
import { buildPost } from './post.js';
import { buildTerrain, CASTLE } from './terrain.js';
import { buildCastle } from './castle.js';
import { buildStadium } from './stadium.js';
import { HOUSES } from './heraldry.js';
import { buildRiders } from './riders.js';
import { buildBalls } from './balls.js';
import { buildFx } from './fx.js';
import { buildUI } from './ui.js';
import { buildAudio } from './audio.js';
import { buildTutorial } from './tutorial.js';

export async function createView({ canvas, uiRoot, quality = 'high', onProgress }) {
  const boot = document.getElementById('boot'), bar = boot?.querySelector('i'); const prog = p => { if (bar) bar.style.width = (p * 100).toFixed(0) + '%'; onProgress?.(p); };
  const tick = () => new Promise(r => setTimeout(r, 0));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#b8c4d0', .0004);
  const camera = new THREE.PerspectiveCamera(68, 1, .2, 12000); camera.position.set(-165, 46, 120); scene.add(camera);
  prog(.04); await buildSky(renderer, scene); prog(.3); await tick();
  const lights = buildLights(scene), post = buildPost(renderer);
  const terrain = buildTerrain(scene); prog(.45); await tick();
  buildCastle(scene); prog(.55); await tick();
  const stadium = buildStadium(scene); prog(.65); await tick();
  await texturesReady(p => prog(.65 + p * .25));

  let Q = QUALITY[quality] || QUALITY.high, qName = quality, baked = false, time = 0, match = null, shotName = null;
  const size = () => [Math.max(2, canvas.clientWidth || innerWidth), Math.max(2, canvas.clientHeight || innerHeight)];
  function resize() { const [w, h] = size(); const pr = Math.min(devicePixelRatio || 1, Q.pr); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.setSize(Math.round(w * pr), Math.round(h * pr), Q); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function setQuality(n) { qName = QUALITY[n] ? n : 'high'; Q = QUALITY[qName]; lights.setQuality(Q); terrain.setQuality(Q); stadium.setQuality(Q); setAniso(Q.aniso); resize(); fx?.setQuality(Q, renderer.domElement.height); baked = false; }
  addEventListener('resize', resize);
  function bake() { const dynCast = []; scene.traverse(o => { if (o.isMesh && o.castShadow && !stadium.statics.includes(o)) { o.castShadow = false; dynCast.push(o); } });
    stadium.castStatic(true); lights.key.shadow.needsUpdate = true; lights.dyn.shadow.autoUpdate = false; renderer.setRenderTarget(post.target()); renderer.render(scene, camera); renderer.setRenderTarget(null); stadium.castStatic(false); lights.dyn.shadow.autoUpdate = true; dynCast.forEach(o => o.castShadow = true); baked = true; }

  const riders = buildRiders(scene), balls = buildBalls(scene), fx = buildFx(scene, camera), ui = buildUI(uiRoot), audio = buildAudio(camera), tut = buildTutorial(scene, camera);

  setQuality(quality);
  const SHOTS = { menu: [[-172, 44, 118], [70, 20, -70], 60], stadium: [[-250, 95, 190], [20, 0, -10], 55], hoops: [[84, 15, 20], [124, 18, -2], 60], castle: [[150, 44, -30], [CASTLE.x, CASTLE.y + 30, CASTLE.z], 34], crowd: [[8, 10, 44], [-14, 10, 80], 55], pitch: [[-70, 6, 14], [60, 12, -8], 70], play: [[-40, 26, 12], [122, 18, -6], 70], loch: [[120, 60, -90], [330, -5, -420], 60], back: [[60, 30, -10], [-122, 16, 0], 70], rider: null };
  let lastState = null, fps = 60, last = performance.now(), calls = 0, tris = 0;
  const V = new THREE.Vector3(), look = new THREE.Vector3();
  function place([p, l, f]) { camera.position.set(...p); camera.fov = f; camera.up.set(0, 1, 0); camera.lookAt(...l); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
  function riderCam() { const st = lastState; if (!st) return; const id = st.humanId ?? view.shotId ?? 0, r = riders.list[id], p = st.players[id]; if (!r) return; const a = view.shotAngle ?? 0; V.set(Math.cos(p.yaw + Math.PI + a), 0, Math.sin(p.yaw + Math.PI + a)); camera.position.copy(r.pos).addScaledVector(V, view.shotDist ?? 5).add(look.set(0, view.shotUp ?? 1.6, 0)); camera.up.set(0, 1, 0); camera.fov = 60; camera.lookAt(look.copy(r.pos).add(V.set(0, .3, 0))); camera.updateProjectionMatrix(); }
  function menuOrbit() { const a = 2.48 + Math.sin(time * .045) * .42; camera.fov = 58; camera.position.set(Math.cos(a) * 205, 40 + Math.sin(time * .06) * 9, Math.sin(a) * 150); camera.up.set(0, 1, 0); look.set(60, 22, -60); camera.lookAt(look); camera.updateProjectionMatrix(); }

  let flash = 0, boostK = 0, hadMatch = false, fxDone = false; const flashCol = new THREE.Color(), cheer = U.uCheer.value, want = [.12, .12, .12, .12];
  function crowd(st, dt) { for (let i = 0; i < 4; i++) { want[i] = Math.max(st ? .16 + .05 * Math.sin(time * .6 + i * 2) : .12, want[i] - dt * .22); const c = cheer.getComponent(i); cheer.setComponent(i, c + (Math.min(1, want[i]) - c) * (1 - Math.exp(-dt * 5))); } }
  function react(ev, st, me) { for (const e of ev) { const up = (t, v) => { const h = HOUSES.indexOf(st.teams[t]); want[h] = Math.max(want[h], v); }; const others = v => HOUSES.forEach((h, i) => { if (!st.teams.includes(h)) want[i] = Math.max(want[i], v); });
      if (e.type === 'goal') { up(e.team, 1.5); others(.6); want[HOUSES.indexOf(st.teams[1 - e.team])] = 0; } else if (e.type === 'snitchCaught') { up(e.team, 2.6); others(1.2); } else if (e.type === 'kickoff' || e.type === 'snitchReleased') { up(0, .7); up(1, .7); others(.5); } else if (e.type === 'save' && st.players[e.id]) up(st.players[e.id].team, .8); else if (e.type === 'shot' && st.players[e.id]) up(st.players[e.id].team, .55);
      if (me && e.type === 'bludgerHit' && e.id === me.id) { flash = .8; flashCol.set('#b03020'); } else if (me && e.type === 'snitchCaught') { flash = .5; flashCol.set('#ffce70'); } } }
  const view = { camera, scene, renderer, ui, post, lights, riders,
    setMatch(m) { match = m; lastState = null; riders.set(m); fx.reset(); balls.hide(); tut.reset(); flash = 0; boostK = 0; hadMatch = false; cheer.set(.12, .12, .12, .12); if (!m) audio.tick(null, 0, null); },
    update(st, ev, a = 1, dt = 1 / 60) {
      if (!st || !match) { audio.tick(null, dt, null); crowd(null, dt); return; }
      if (!hadMatch) { hadMatch = true; lastState = st; }
      lastState = st; ui.alpha = a; riders.update(st, a, dt, time); const me = st.humanId != null ? st.players[st.humanId] : null;
      balls.update(st, a, dt, time, camera.position, riders); if (ev.length) { fx.events(ev, st, riders, balls); ui.events(ev, st); react(ev, st, me); }
      U.uFade.value = me && me.role === 'keeper' ? 1 : 0;
      const k = me && me.anim !== 'stunned' ? (me.boosting ? 1 : clamp((me.speed - 33) / 22)) : 0; boostK = lerp(boostK, k, 1 - Math.exp(-dt * 5)); flash = Math.max(0, flash - dt * 1.8);
      fx.update(st, dt, time, riders, balls, boostK); tut.update(st, dt, time); audio.tick(st, dt, me); crowd(st, dt); fxDone = true; },
    render(dt = 1 / 60) {
      const now = performance.now(); fps = lerp(fps, 1000 / Math.max(1, now - last), .05); last = now; time += dt; U.uTime.value = time;
      if (!match && !shotName) menuOrbit(); else if (shotName === 'rider') riderCam(); else if (shotName && SHOTS[shotName]) place(SHOTS[shotName]);
      camera.updateMatrixWorld(); renderer.info.reset(); if (!baked) bake();
      if (!fxDone) fx.update(null, dt, time, riders, balls, 0); fxDone = false; const fu = post.final.uniforms; fu.boost.value = boostK; fu.flash.value = flash; fu.flashCol.value.copy(flashCol);
      // in play, flying at the sun should not cost you sight of the rider: ease the glare and lift the riders
      const sf = match ? sstep(.25, .9, look.set(0, 0, -1).applyQuaternion(camera.quaternion).dot(U.uSun.value)) : 0; fu.calm.value = sf; U.uGlare.value = match ? .4 : 1; U.uFill.value = sf * 1.35;
      lights.follow(camera); stadium.update(camera); terrain.reflect(renderer, scene, camera);
      renderer.setRenderTarget(post.target()); renderer.render(scene, camera); post.render(camera, time);
      calls = renderer.info.render.calls; tris = renderer.info.render.triangles; },
    setQuality, shot(n) { shotName = n || null; if (n && SHOTS[n]) place(SHOTS[n]); },
    audio, stats: () => ({ fps: Math.round(fps), calls, triangles: tris, quality: qName }) };
  view.render(0); prog(1); boot?.remove();
  return view;
}
