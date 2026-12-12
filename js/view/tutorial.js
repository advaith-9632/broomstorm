// Lesson props: glowing ring gates to fly through and a column of light to stop at. Reads state.tutorial; nothing here is loaded.
import { THREE, canvasTex, clamp, lerp } from './core.js';

const GOLD = new THREE.Color('#ffd27a'), DIM = new THREE.Color('#fff0cc');
export function buildTutorial(scene, camera) {
  const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
  const add = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c.clone(), transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false });
  const core = new THREE.TorusGeometry(1, .065, 8, 72), glow = new THREE.TorusGeometry(1, .2, 8, 72);
  // a faint film inside the next gate, brighter toward the rim, so "through here" reads from far off
  const film = canvasTex(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,220,150,0)'); g.addColorStop(.72, 'rgba(255,220,150,.10)'); g.addColorStop(.97, 'rgba(255,230,170,.55)'); g.addColorStop(1, 'rgba(255,230,170,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const disc = new THREE.CircleGeometry(1, 48);
  const gates = [];
  function gate(i) { if (gates[i]) return gates[i]; const g = new THREE.Group(), a = new THREE.Mesh(core, add(GOLD)), b = new THREE.Mesh(glow, add(GOLD, .2)), d = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ map: film, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false }));
    a.renderOrder = b.renderOrder = d.renderOrder = 18; g.add(a, b, d); grp.add(g); return gates[i] = { g, a, b, d, st: '', fade: 1, k: 0 }; }
  // stop marker: a slow ring lying flat, a soft column down to the grass, a ripple
  const mk = new THREE.Group(); grp.add(mk);
  const beamTex = canvasTex(8, 128, x => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,225,160,.9)'); g.addColorStop(.25, 'rgba(255,215,140,.35)'); g.addColorStop(1, 'rgba(255,205,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128); });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 1, 20, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false })); beam.renderOrder = 18;
  const flat = new THREE.Mesh(core, add(GOLD)), flatG = new THREE.Mesh(glow, add(GOLD, .22)), rip = new THREE.Mesh(core, add(GOLD, .6)); for (const m of [flat, flatG, rip]) { m.rotation.x = Math.PI / 2; m.renderOrder = 18; } mk.add(beam, flat, flatG, rip);
  let mkA = 0;
  return {
    reset() { grp.visible = false; gates.forEach(g => { g.st = ''; g.fade = 1; g.g.visible = false; }); mkA = 0; },
    update(st, dt, time) {
      const T = st && st.tutorial; if (!T) { if (grp.visible) this.reset(); return; } grp.visible = true;
      const G = T.gates || [];
      for (let i = 0; i < Math.max(G.length, gates.length); i++) { const s = G[i], o = gate(i); if (!s) { o.g.visible = false; o.st = ''; continue; }
        if (s.state === 'done' && o.st && o.st !== 'done') o.fade = 0; else if (s.state !== 'done') o.fade = 1; else if (!o.st) o.fade = 9; o.st = s.state;
        const r = s.r || 4; o.g.position.set(s.pos.x, s.pos.y, s.pos.z); o.g.rotation.set(0, Math.PI / 2 - (s.yaw || 0), 0);
        const next = s.state === 'next'; o.k = lerp(o.k, next ? 1 : 0, 1 - Math.exp(-dt * 6)); let sc = r, a = 1;
        if (s.state === 'done') { o.fade += dt; const f = clamp(o.fade / .7); sc = r * (1 + .4 * (1 - (1 - f) * (1 - f))); a = 1 - f; } else sc = r * (1 + .05 * o.k * Math.sin(time * 4.2));
        if (camera && o.k < .5) a *= clamp((camera.position.distanceTo(o.g.position) - 7) / 16); // a later ring right round the camera only confuses
        o.g.visible = a > .01; if (!o.g.visible) continue; o.g.scale.setScalar(sc);
        const pulse = .8 + .2 * Math.sin(time * 4.2); const lum = lerp(.55, 2.6 * pulse, o.k) * a; o.a.material.color.copy(o.k > .5 ? GOLD : DIM).multiplyScalar(lum); o.a.material.opacity = lerp(.55, 1, o.k) * a;
        o.b.material.color.copy(GOLD).multiplyScalar(lerp(.35, 1.2, o.k)); o.b.material.opacity = lerp(.1, .26 * pulse, o.k) * a; o.d.visible = o.k > .05; o.d.material.opacity = o.k * a; }
      const M = T.marker; mkA = lerp(mkA, M ? 1 : 0, 1 - Math.exp(-dt * 5)); mk.visible = mkA > .01; if (M && M.pos) mk.position.set(M.pos.x, M.pos.y, M.pos.z);
      if (mk.visible) { const y = mk.position.y, h = Math.max(1, y - .2); beam.scale.set(1, h, 1); beam.position.y = -h / 2; beam.material.opacity = .55 * mkA;
        const p = .85 + .15 * Math.sin(time * 3.4); flat.scale.setScalar(3); flatG.scale.setScalar(3); flat.material.color.copy(GOLD).multiplyScalar(2.4 * p * mkA); flatG.material.opacity = .24 * p * mkA; flat.rotation.z = time * .5;
        const rk = (time * .7) % 1; rip.scale.setScalar(3 + rk * 5); rip.material.opacity = (1 - rk) * (1 - rk) * .7 * mkA; rip.material.color.copy(GOLD).multiplyScalar(1.6); }
    } };
}
