# Broomstorm: shared spec

Single-player 3D Broomstorm in the browser, 7v7 against AI. Target look: a modern fantasy action game at about 60% fidelity, golden hour.
Target speed: 60 fps at the default quality on an Apple M4 laptop; a Low setting for weak machines.

## Environment facts
- No Node, npm or Blender on this Mac. Plain ES modules, no build step. Import map in index.html:
  `"three": "./vendor/three/three.module.js"`, `"three/addons/": "./vendor/three/addons/"`. three.js r187, use `WebGLRenderer`.
- Server: already running at http://localhost:8140 (no-store caching, so a reload is always fresh). Just navigate your tab there; do not start, stop or restart servers. Port 8137 is another project: leave it alone.
- Textures in `assets/tex/<name>_{diffuse,nor_gl,arm}.jpg` (arm = AO/rough/metal in R/G/B). Skies in `assets/hdr/*.hdr` (2k).
  No further downloads of any kind: the user approved only what is already here. All models and sounds are made in code.
- Never touch anything outside this folder. Other projects and another live Claude session sit next to it. No git commits.
- The Browser pane is shared. Make your own tab (`tabs_create`) and pass `tabId` on every call; never close or steer another agent's tab.
  A hidden tab may throttle requestAnimationFrame, so tests use `__q.step()` / `__q.renderOnce()` and never rely on real time.
- Use as few screenshots as you need (scale 0.5 is usually enough) and keep tool output short. Usage is limited.

## Ownership (edit only your own files; ask the owner by message for anything else)
| Files | Owner |
|---|---|
| `js/main.js`, `js/sim/**` | Engineer |
| `index.html`, `css/**`, `js/view/**`, `assets/**` | Artist |
| `TESTS.md`, `js/test/**` | Reviewer |
| `js/config.js`, `SPEC.md`, `PROGRESS.md`, `serve.py` | Lead. Engineer and Artist may edit config.js after messaging each other |

## Rules of the game
- 7 a side: 3 Chasers, Keeper, 2 Beaters, Seeker. Goal = 10. Any Chaser may score through any of the three opposing hoops, from the
  front or back. Catching the Snitch = 150 (or 30, an option) and ends the match. Highest score wins, so a team can catch the Snitch and lose.
- The Snitch is released after a delay (option `matchLength`: short 2 min, normal 4 min, long 7 min). It is fast, evasive, hard to see.
- Quaffle: thrown, passed, carried one-handed. When dropped it falls slowly (it is charmed). Only Chasers handle it, plus the Keeper inside
  their own scoring area.
- Bludgers: two, self-propelled; they chase the nearest players on both teams. A hit stuns the rider and makes them drop the Quaffle.
  Beaters bat them at opponents.
- Fouls (option on/off, sensible leniency): blatching (ramming), cobbing (elbowing a player without the ball), blagging (grabbing a broom
  tail), stooging (more than one attacking Chaser in the scoring area), haversacking (hand still on the ball through the hoop).
  Result: a penalty shot, one Chaser against the Keeper.
- The human picks house, opponent, position, difficulty (easy / normal / hard), length, Snitch value, and fouls. They can also spectate.
  The Keeper is AI unless chosen. Reviewers of the official game liked the flying most and disliked clunky player switching, thin Keeper
  play and a low skill ceiling. Flying feel is the top priority: weighty, banking, fast, readable.

## Orientation convention
forward = (cos yaw · cos pitch, sin pitch, sin yaw · cos pitch). yaw 0 faces +X, right-hand side is +Z.
Rider model faces local +X: `obj.rotation.order='YZX'; rotation.set(roll, -yaw, pitch)`. Positive roll = banking right. Positive pitch = climbing.

## Sim API (Engineer) `js/sim/index.js`
Pure JS, no DOM and no three.js, deterministic (seeded RNG), fixed 1/60 s step.
```
createMatch(opts) -> match
opts = { home:'emberfell', away:'mosswood', humanTeam:0, role:'chaser'|'keeper'|'beater'|'seeker'|'spectate',
         difficulty:'normal', length:'normal', snitchPoints:150, fouls:true, seed:1 }
match.step(input)            // one fixed step; input = null for an all-AI match
match.drainEvents() -> []    // since the last drain
match.state = {
  t, clock, phase:'countdown'|'play'|'goal'|'penalty'|'ended', phaseT, score:[h,a], teams:[homeKey,awayKey], opts, humanId|null, winner,
  snitchReleased, snitchIn,
  players:[14]{ id, team, role, num, name, human, pos{x,y,z}, vel{x,y,z}, prev{x,y,z}, yaw, pitch, roll, speed, boost 0..1, boosting, braking,
                anim:'fly'|'throw'|'catch'|'tackle'|'swing'|'reach'|'stunned'|'celebrate', animT (seconds in anim), stun, hasQuaffle },
  quaffle{ pos, prev, vel, holder }, bludgers:[2]{ pos, prev, vel, target }, snitch{ pos, prev, vel, active },
  penalty: null | { shooterId, keeperId, team, foul },
  ui:{ charge 0..1, lockId|null, aimHoop 0..2|null, prompt string|null, snitchGrab 0..1, snitchSeen bool, passTargetId|null, role }
}
```
Events `{type, t, ...}`: `countdown{n}` `kickoff` `goal{team,id,hoop}` `save{id}` `shot{id}` `pass{from,to}` `catch{id}` `tackle{id,target}`
`steal{id,target}` `bludgerHit{id,ball}` `bat{id,ball}` `foul{id,kind,team}` `penaltyStart` `penaltyResult{scored}` `snitchReleased`
`snitchSpotted{id}` `snitchCaught{id,team}` `nearMiss{id}` `boostStart{id}` `roleChanged{id}` `matchEnd{winner}`.

## View API (Artist) `js/view/index.js`
```
createView({ canvas, uiRoot, quality }) -> Promise<view>     // onProgress(0..1) optional
view.camera                // THREE.PerspectiveCamera; the Engineer's camera code moves it, the view never does during play
view.setMatch(match|null)  // builds riders in house colours; null = menu
view.update(state, events, alpha, dt)  // alpha = interpolation prev->pos
view.render(dt)
view.setQuality('low'|'medium'|'high'|'ultra')
view.ui.show('menu'|'setup'|'hud'|'pause'|'results'|'settings'|'howto'), view.ui.on(name, fn)
   // emits: start(opts) resume restart quit setting{key,value}; keys: quality, sensitivity, invertY, volume, fov
view.ui.hud(state, camera) // each frame: score, clock, boost, reticle, off-screen markers, prompts
view.audio                 // unlock(), handle(events,state), setVolume(); all WebAudio synthesis
view.shot(name)            // camera presets for screenshots: 'menu','stadium','hoops','rider','castle','crowd'
view.stats()               // {fps, calls, triangles}
```

## Debug hooks (Engineer) `window.__q`
`match, view, start(opts), step(n), ff(seconds), setInput(obj), renderOnce(), pause(bool), setRole(role), errors[]`
URL: `?auto=1&role=seeker&seed=3&quality=low&difficulty=hard` skips the menu; `role=spectate` is all-AI.

## Legal line
Private fan project. Original work only: no film logos, film music or ripped assets. House names and colours are fine.

## Round 4: easier to play (2026-12-12). The user's feedback, in their words: "the game is really hard, at least as a seeker to catch the snitch"
Four changes. The user played it with a real mouse and keyboard; treat their complaints as facts.

### A. Target indicators: "when you turn and face it you can't even see where it is"
The off-screen arrows exist; once the target is on screen there is nothing. Fix so the thing you are after is always easy to see.
- Sim (Engineer) adds `state.ui.focus = { kind:'snitch'|'quaffle'|'bludger'|'player'|'hoop', idx (bludger 0/1, player id, hoop 0..2) | null,
  dist m, inRange bool, action 'Grab'|'Catch'|'Save'|'Hit'|'Shoot'|'Pass'|'Steal'|null }` for the human, by role and situation:
  Seeker: the Snitch (once released; before that, null). Keeper: the Quaffle, or its carrier when an opponent holds it. Beater: the
  most threatening/nearest Bludger. Chaser: the Quaffle when your team lacks it; when you hold it, the hoop you would shoot at.
  `inRange` true when pressing the action now would succeed (or very likely). Also `state.ui.focus2` optional secondary (e.g. Beater's
  best victim when a Bludger is in range; Chaser's pass target).
- View (Artist): a screen-space glowing ring around the focus object whenever it is on screen, with a minimum on-screen size (about
  44 px) so a Snitch 80 m away still gets a clear ring; colour by kind (gold Snitch, warm red Quaffle, iron/red Bludger, house colour for
  players/hoops); gentle pulse; distance label; when `inRange` the ring fills/brightens and shows the action key ("Space — Grab" in
  Arcade, "Click — Grab" in Classic). Smooth it so it doesn't jitter. Keep the off-screen arrows. Also make the Snitch itself easier to
  spot in 3D: a small bright glint/halo sprite and a short golden trail, visible against sky and crowd. Must stay cheap.

### B. Generous interactions: "too hard to chase down a small ball and then perfectly time the click"
Engineer. Applies to every mode, scaled by difficulty (easy most generous, hard close to today):
- Input buffer: a press stays "live" for about 0.4 s, so pressing a little early still works when the ball comes into range.
- Bigger reach for the human: Snitch grab, Bludger bat, Keeper save, pass catch, steal. Remove the pulsing 3–6 m Snitch reach window
  as a timing test (keep it fair, no luck). The Seeker grab-meter should fill noticeably faster when you hold the Snitch's tail.
- Aim assist: when the human is roughly facing the focus target (within about 25°) and steering lightly, gently bend their heading toward
  it (stronger on easy). Beater hits auto-aim at the best opponent in front; Keeper gets a little magnetism toward an incoming shot.
- Snitch slower and less twitchy on easy (and in Arcade), unchanged on hard.
- Targets measured headlessly with a "realistic human" bot (reaction delay about 0.25 s, imperfect steering), not a perfect bot:
  human Seeker catches the Snitch before the AI Seeker in roughly 70% (easy), 50% (normal), 30% (hard) of matches; Beater lands a
  hit within 10 s of a Bludger being near on most attempts; Keeper saves ≥ 50% on normal. Keep the existing suite passing.

### C. Arcade mode, one-handed: "a simple just fun way to play the game rather than extremely competitive"
`opts.mode: 'classic' | 'arcade'` (default classic). Picked on the setup screen as its own choice, above difficulty
("Classic" / "Arcade · one hand"); in Arcade the difficulty row can stay but defaults to easy.
- Controls: Left/Right arrows turn (banking), Up/Down arrows climb/dive (Up = climb, no invert). Space = the one action, chosen by
  context: grab the Snitch, catch/save, bat a Bludger, pass, shoot. Chaser: tap Space = pass to the best teammate, hold and release =
  shoot at the best hoop (auto-aimed away from the Keeper). Esc pauses. Nothing else is needed; mouse ignored for steering.
- Auto-throttle: flies at cruise speed and boosts automatically when the target is far. With no arrow held, a soft autopilot steers
  toward the focus target (the arrows override it at once), so a player can relax and still be in the play.
- Forgiving: maximum assists from B, fouls off by default, short match by default, opposing AI a notch below easy.
  Still a real game: the player must steer near things and press Space at roughly the right moment.
- The HUD shows a tiny "Arrows steer · Space = <current action>" hint in Arcade.

### D. Interactive tutorial: "an interactive walk-through ... where it makes you play a very small interaction to teach all the mechanics"
"How to play" opens a lesson list instead of only keybinds (keep the keybind table as a "Controls" tab). Lessons, each 1–2 minutes,
each a tiny scripted scene with only the needed riders shown:
1. Flying: steer through a short line of glowing rings (turn, climb, dive), then boost through one and brake to a stop at a marker.
2. Chaser: catch a pass from a teammate, pass back, then shoot through a hoop past a lazy Keeper.
3. Keeper: block three shots from a Chaser (slow, then normal).
4. Beater: hit an incoming Bludger away from your teammate, then hit one at a target rider.
5. Seeker: spot the Snitch (look for the ring), chase it, catch it (it is slow and lazy here).
Each lesson has steps; each step has a short instruction card with the keys for the chosen scheme, a progress tick, and a little
"Nice!" moment when done. Lesson end: "Next lesson / Replay / Back to menu". The player picks Classic or Arcade controls at the top of
the lesson list, and the cards show that scheme's keys. Mid-match, pause → How to play shows Controls plus "Tutorial (leaves match)".
- Engineer: `js/sim/tutorial.js`. Start with `createMatch({...opts, tutorial:'flying'|'chaser'|'keeper'|'beater'|'seeker', mode})`
  (same match object, so the view, camera and loop just work). The sim scripts the scene and checks goals. It exposes
  `state.tutorial = { lesson, title, step, steps, text, keys:[['Space','Climb'],...], progress 0..1, stepDone bool (true ~1.2 s after a step
  completes, for the "Nice!"), complete bool, gates:[{pos,yaw,r,state:'next'|'later'|'done'}], marker:{pos}|null }`
  and events `tutStep{step}` `tutComplete{lesson}`. Instruction text lives in tutorial.js (one place); the Artist may ask for wording changes.
  Unused riders get `p.hidden = true` (and do nothing). No clock, no score, no Snitch release unless the lesson needs it.
  Provide `devbots` solvers so every lesson can be finished headlessly (both schemes) for the Reviewer.
- Artist: lesson list screen, instruction card, step ticks, "Nice!" flourish, completion card, glowing ring gates and the stop marker
  in 3D, hide `p.hidden` riders. UI emits `tutorial({lesson, mode})`; main.js starts it; on complete the UI emits `start`/`quit` as chosen.
- Remember the finished lessons in localStorage and tick them in the list.

### Hand-offs
Engineer and Artist work in parallel on this contract. Message each other (SendMessage to the agent id you are given) when an interface
detail needs to change, and write it into this section. The Reviewer tests after both report done, and sends bugs straight to the owner.
Agreed 2026-12-12 (Artist ↔ Engineer):
- `ui.focus.pos` / `ui.focus2.pos`: world point, always set (players = rider pos; the view adds a chest offset). focus/focus2 are reused objects, null when nothing.
- `ui.focus.key`: key label for the current scheme ('Space', 'Hold Space', 'Tap Space', 'Click', 'Right click', 'E'); the view falls back to its own mapping.
- `state.opts.mode` always 'classic'|'arcade' (lessons too); `state.opts.tutorial` = lesson key or absent.
- `quaffle.hidden`, `bludgers[i].hidden`, `players[i].hidden`: the view hides the mesh, trail, markers and hum. Snitch uses `snitch.active`.
- UI events: `tutorial({lesson, mode})` from the lesson list, the lesson pause menu ("Start the lesson again") and the completion card ("Next", "Play it again"); `quit` for "Back to the menu" / "All lessons" (then the list). main.js drops any match on `tutorial`, `start` clears `tutorial`.
- On `tutorial.complete` main.js disables input and exits pointer lock, never shows results; the UI waits 1.5 s ("Lesson done!"), then shows the completion card ('tutdone' screen) and focuses "Next" after 0.8 s.
- step = 0-based current step; `stepDone` true ~1.2 s then step advances; `gates` only in flying (r 4.5 m, yaw = ring normal heading), `marker` only in flying's last step. In flying `ui.focus` is null: the view points an edge arrow at the next gate (or the marker) when it is off screen.
- Finished lessons: localStorage 'broomstorm'.lessons {key:true}; the lesson list's scheme choice: 'broomstorm'.tutMode.
- Engineer additions: `state.tutorial.note` (string|null, a short "missed, here it comes again" line after a failed attempt); events `tutStep{step}` (the step that just finished) and `tutComplete{lesson}`.
  Lessons: phase stays 'play', clock 0, score 0-0, no `snitchReleased` event. URL `?tutorial=<lesson>&mode=arcade` starts a lesson; `?auto=1&mode=arcade` an Arcade match. `__q.tutorial(lesson, mode)`, `__q.lesson`.
  Arcade input: `input.mode='arcade'` (set by main.js from state.opts.mode): arrows → steerX/steerY, Space/Enter → `one`, everything else zeroed, no pointer lock.
  Arcade defaults when not given: fouls off, short, easy (`ARCADE_DEFAULTS` in sim/index.js). Arcade opponents play one level down (easy → 'novice').
  Help per difficulty is one table, `ASSIST` in js/sim/index.js. Headless checks in js/sim/devbots.js: `solveAll()`, `solveLesson(l, mode)`, `measure(role, n, opts)`, `rbot(match)`.

## Round 5: user feedback after playing round 4 (2026-12-12)
User's words: "the tutorials ... start before the player has time to read the instruction", "the keybinds often just say 'mouse'
which is unhelpful", "as soon as it started the first checkpoint got ticked immediately before i could even read it", "catching the
snitch is still hard ... you have no idea where the snitch is going and as soon as you get close it goes like behind you or something
so then you have to fully reorient."

### Tutorial pacing (Engineer logic, Artist card)
- Every lesson starts frozen: nothing moves, only the intro card ("<lesson title>: what you'll learn" + first step) and
  "Press Space to begin" (Classic: "Click or press Space to begin"; the click also takes pointer lock). `state.tutorial.ready` false until then.
- Every new step has a read beat (about 2 s, longer for long text) before it is armed: `state.tutorial.armed` false, the scene holds
  (no pass thrown, no shot fired, no Snitch released) and nothing can be ticked. The card shows the new text clearly during it.
- A step is only completed by something the player does after it is armed. Nothing pre-satisfied (e.g. already facing a ring,
  already close to the ball, a gate already behind you). Audit all 10 lesson/scheme pairs: no step may complete within 1.5 s of
  arming without player input. Add a test for it (solver with no input for the first 1.5 s of each step must not tick).

### Key labels: never just "Mouse"
- Chips and text say exactly what to do: ['Mouse ←→','Turn'], ['Mouse ↑↓','Climb / dive'], ['Left click','Shoot / grab'],
  ['Right click','Pass'] etc., and text like "move the mouse left or right to turn". Same audit for the How-to-play Controls tab and HUD
  prompts. The Artist renders chips that start with "Mouse" as a small mouse icon plus the arrows, and "Left click"/"Right click" as a
  mouse icon with that button lit.

### Snitch chase: readable, no losing it behind you
Likely cause today: the Seeker (cruise 24, boost 46) overshoots the fleeing Snitch (23–32 m/s), and panic darts can reverse, so it
ends up behind. Fix, scaled by difficulty (Arcade/easy strongest, hard lightest):
- Tail lock: when the Snitch is close in front (about ≤ 14 m, within ~35° of your nose), you lock on: speed automatically matches
  the Snitch (no overshoot; boost is held back), and your heading follows its jinks with a slight lag. Steering hard away or braking
  breaks the lock. The grab meter fills while locked. `state.ui.lock = 0..1` (lock strength) and `ui.focus.locked` bool.
- No vanishing behind: on easy/normal/Arcade/tutorial, its flee and jink directions stay within ~70° of the Seeker's forward
  direction (sideways/up/down jinks, never reversing past you). Hard may still reverse, but never untelegraphed.
- Telegraph: about 0.4 s before any sharp dart, `state.snitch.tell = { dir:{x,y,z}, t }` so the view flashes the wings and shows an
  arrow on the ring in the dart direction.
- Predicted path: `state.snitch.path = [6 points]` where it intends to be over the next ~1.2 s (from its own waypoint/jink intent),
  drawn as a faint dotted golden line ahead of it so the player can see where it is going. Shorter (3 points) on hard.
- If it still ends up well behind you (> 100° off the nose) while close, a quick-turn assist swings the broom round faster and the
  camera leads the turn toward it.
- Measure with the realistic-human bot, before and after: catch-first rate (aim roughly easy 80%, normal 60%, hard 35%, Arcade 90%)
  and "lost behind" events (Snitch > 100° off the nose while within 20 m) per minute of chase, which should drop sharply.

### Round 5 hand-offs (Artist ↔ Engineer, agreed)
- `tutorial.ready` false → view shows the intro banner (title, `tutorial.intro`, first step + keys, "Press Space to begin" / Classic "Click or press Space to begin") and hides the small card.
- `tutorial.armed` false (after ready) → card enlarges and glows with a "Get ready…" bar driven by `tutorial.beat` 0..1 (CSS 2 s fallback).
- `snitch.path` [{x,y,z}] (6, 3 on hard; [] when none) → 18 faint golden dots from the Snitch along it. `snitch.tell` {dir, t = s until dart} → wings flash, arrow on the ring in the dart direction growing as t → 0.
- `ui.focus.locked` + `ui.lock` 0..1 → ring tightens (×0.8), white lock arc fills with `ui.lock`, tag "Locked on · N m".
- Key strings: 'Mouse ←→', 'Mouse ↑↓' draw a mouse icon + arrows; 'Left click' / 'Right click' a mouse with that button lit (chips, [..] in text, ui.prompt, focus.key).
- The ring now follows the interpolated object (prev→pos by the view's alpha), so it sits on the Snitch without step jitter or lag.
- Round 5 (Engineer): `tutorial.ready/armed/beat/intro`; lessons frozen until Space/click (input `tap` = any click, even the one that takes pointer lock); read beat 2–4 s by text length, `M.hold` freezes balls/Snitch and scripted riders hover; a step can tick only when armed and, in its first 1.5 s, only after player input. Check: `(await import('/js/test/round5.js')).run()`.
  Snitch: `snitch.path` (6 pts / 3 on hard, 0.2 s apart), `snitch.tell {dir, t=s until dart}`; `ui.lock` 0..1, `ui.focus.locked`, `ui.turnTo` (quick turn; the camera leads it, and rises 1.6 m while locked). Cone, tell, lock, quick turn and path length are in `ASSIST`.
