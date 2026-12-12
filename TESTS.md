# TESTS (Reviewer)

Regression: in a page on localhost:8140, `(await import('/js/test/suite.js')).runAll()` -> {pass, fail, failures, ms}. About 3 s. 26 seeded matches across roles, difficulties, options, role switching, bad options, determinism.
Checks per step: finite numbers, pitch bounds, boost range, one Quaffle holder agreeing with hasQuaffle, no stunned holder, keeper only holds inside own area, score jumps only 10 / snitchPoints (+10), always ends, winner correct, penalty cleared at end, no leaving 'ended'.

## Part A, round 1 (engine and gameplay)
Suite: 21 pass, 5 fail (all listed in the message to the Engineer: keeper holds Quaffle outside area x3 runs, stunned Keeper given Quaffle in goal phase).
Determinism, seed handling, bad options, role switch mid-match, snitchPoints 30, fouls off, away team, spectate: pass. No NaN, no out-of-bounds in 26 matches. Lifecycle (start twice, pause/resume, quit, pause after quit, restart, 8 starts) with no errors and a constant scene child count.
Measured:
- Penalty vs human Keeper (40 each): idle+dive 17% saved; HUD-follow bot (moves to ui.aimHoop, dives on shotIn) saves 70/55/45% easy/normal/hard; perfect-prediction bot 100%. Open play dive bot saves about 25-30% of shots. Keeper is not too easy for a realistic player; only perfect information beats it.
- Chaser: straight aimed shot, no pressure, 25 m: normal 30% / hard 7% scored; 45 m 3-10%. With an aim swing (aim an outer hoop, swing to the other outer hoop 0.17 s before release): 100% scored on normal and hard at 25 and 40 m (hard 40 m with an early swing 73%). Exploit.
- Match result is decided by Snitch catcher in 15/15 bot matches (goals rarely close a 150 gap): usual for the genre, noted.
- AI (3 spectate matches): chasers within 12 m of Quaffle avg 1.2 (max 5), edge time 1-3%, jitter 0.06 flips/s, overlaps 0%, Quaffle loose 35-45% of play. Looks sensible.
- Seeker bot with perfect Snitch position catches in 115-236 s, wins 3/5; Beater bot 30-40 bats per match, stunned 3-13 s; Chaser bot holds the ball 12-27 s per match.
Not tested: real keyboard/mouse/pointer lock (Part B), Gamepad, hidden-tab throttling, Windows.

## Part A, round 2 (retest after Engineer fixes)
Suite 26/26 pass (took about 22 s this run vs 3 s before; the page was also running the live view, so timing is noisy).
Chaser exploit: aim-swing feint now scores normal 52% / hard 45% at 25 and 40 m; straight shots normal 30%, hard 5-25%. Target met.
Keeper penalties (HUD-follow bot): saved 70 / 55 / 45% easy/normal/hard, unchanged. No page errors.
Fixes 2, 6, 7 (keys, pointer-lock retry, Cmd) are only read, not exercised with real devices: Part B.

## Part B round 1 (real UI, pane 762x780, 1024x700, 1440x900)
Pass: menu > setup > start > Esc pause > Esc resume (keyboard), settings, results banner, 4 qualities at 59-61 fps, 5 restarts with steady geometries/textures/scene children, 0 __q.errors. Synthetic key events: C and X descend, Ctrl does nothing, Enter = fire only, focus stays on BODY, Cmd clears keys.
Sent to Artist (8): no Quaffle marker in Chaser view, clipped Beater tip banner, setup right column clipped at 762 px, faint name plate/overlap with steer hint, keeper camera post in the reticle, orange/sun washout for Beater, pause hides scoreboard, setup label spacing at 1024.
One transient: the first load failed to import js/view/index.js (reload fixed; probably mid-edit).
Not tested: real pointer lock and its refusal, how-to screen, penalty ribbon, Snitch up close, tackle/throw/swing/stunned poses, grass near ground, motes, houses as home beyond 5 restart starts, three full real-time matches (used __q.ff), console panel beyond __q.errors, Cmd stuck key with real hardware.

## Part B round 2 (retest after Artist fixes)
Confirmed fixed: Quaffle marker with holder/distance (Chaser view), Bludger prompt ribbon fits its text, setup stacks and fits at 762 px, name plate on a dark plate, Beater markers with distances. Not re-verified: keeper post fade with a post in the reticle, pause scoreboard (not re-opened), 1024 spacing, Stormhaven menu cloth.
Open (minor): rider flying straight into the sun is still a dark silhouette. Intermittent first-load failure of js/view/index.js (suggested: serve.py request_queue_size=128 and a retry in main.js); seen by Reviewer and Artist, not reproduced on demand.
Note: one batch of my retest briefly ran on tab-3 (another agent's tab) after the pane fronted it; it called __q.start there (role beater seed 5, already the same URL). No further use.

## Final confirmation (after server restart)
Keeper moved beside a hoop (x=-120, z=8.5, y=17): no post or rim in the view, Quaffle marker ("Loose, 240 m") and score ribbon fit; 0 errors. Seen fixed: Chaser/Keeper Quaffle marker, Beater ribbon, narrow (762 px) setup, Keeper view.
Never tested: real pointer lock and its refusal retry, real-hardware Cmd stuck key, gamepad, Safari/Windows, how-to screen retest, pause scoreboard retest, penalty ribbon, Snitch up close, tackle/throw/swing/stunned/celebrate poses, near-ground grass, motes, camera clipping into stands/ground, riders through hoops/towers, three real-time full matches (used __q.ff), audio, console output beyond __q.errors, the Stormhaven menu cloth, rider into the sun (still dark).

## Round 3 (real time, real input; Reviewer)
Suite 26/26 at start and end. 0 __q.errors throughout.
Real-time spectated match (AI, short, seed 12, 200 s sim): countdown, 4 goals, one penalty, Snitch release, catch (40-180 away), results, then real click on "Play again" restarted. Phases flow correctly.
Sampled (402 ray probes, 9k frames): spectator camera min height 12 m, never outside the stand ellipse, never within 0.6 m of scene meshes; no rider within 0.4 m of a pole (min 0.86 m); nobody beyond the pitch ellipse.
Frame time: median 33 ms (30 fps in the shared 762x780 pane, 1.1M triangles), p99 284 ms, max 1050 ms; my own probe added load for part of this. Needs a recheck on a quiet GPU.
Real input: click on canvas: pointer lock did NOT engage in this pane (not testable); the game falls back to free steer and the "Click to steer" hint clears. Esc pauses, Tab/Tab/Enter opens Settings, Esc returns to pause, Esc resumes, mode back to play. Pause scoreboard visible. How-to opens from menu with Back.
Open: window blur pauses even spectator matches (main.js:16); no How-to on the pause screen; possible long penalty phase (unconfirmed); a player idle up to 9.9 s (probably a Keeper).
Not tested: real hold-key flight (the tool only taps), real pointer lock, Artist visuals (into-the-sun rider, poses, Snitch, penalty ribbon, Ultra frame time), Chaser real-time match, fixes retest.

## Round 3b (retest and visual pass; Reviewer)
Suite 26/26. 0 errors.
GPU-synced frame time (step + render + readPixels, 762x780 CSS, DPR 2, chaser match, ~1.3M triangles): High median 8.4 ms (p90 16.2), Ultra median 9.4 ms (p90 17.6, max 19.7). Both well inside 16.7 ms. Matches the Artist's numbers; the earlier 33 ms was rAF throttling.
Fixed and confirmed: pause banner has "How to play"; Esc from How to play returns to pause (mode stays paused); spectate no longer pauses on blur (read in main.js:23, not exercised); penalty phase capped per Engineer (not exercised).
Visuals at High: rider flying along the sun line is lit and readable (rim light, not a silhouette); Snitch close-up shows a gold ball with translucent wings and is fine; a Mosswood tackle pose reads as a lunge, no obvious clipping; score ribbon fits its text; pause scoreboard visible.
Not checked: faces/goggles close-up, penalty ribbon, catch fireworks, throw/swing poses, Ultra visuals (timing only), real pointer lock. One Esc press right after a click was swallowed once (probably the 300 ms pointer-lock guard); retest was clean.

## Round 4 (Reviewer)
Suite: runAll() is now async and ends with js/test/round4.js: 58/58 pass (was 26), 0 __q.errors, no console errors.
New tests (round4.js): all 10 lesson/scheme pairs solved headlessly (7-68 s of sim); Arcade matches to the end for seeker/keeper/beater/chaser/spectate (2 seeds each, random arrow+Space input), checking ui.focus every step (kind matches role, pos/dist finite, idx valid, inRange not at absurd range, never on a hidden player); hidden riders/balls never interact in any lesson (no Quaffle, stun, movement, hidden Bludger stays below ground); determinism of an Arcade match and a lesson.
Real UI (tab at 762x780, synthetic KeyboardEvents): menu > How to play > lesson list (Classic/Arcade toggle changes chips and stored tutMode), Controls tab per scheme, lesson start per scheme, Esc pause menu mid-lesson (Back to the lesson / Start again / All lessons / Settings / Leave), completion card buttons Next / Play it again / All lessons / Back to the menu (and "Play a match" on the last lesson), lessons ticks saved in localStorage, pause in a real match > How to play > "Tutorial (leaves match)" > lesson starts and drops the match, setup Mode choice resets defaults to easy/short/Ignored and the started match has opts.mode 'arcade' with input.mode 'arcade', ArrowLeft turns the rider and Space sets `one`. Arcade HUD hint reads "Space = Catch" for a loose Quaffle.
Visual: ring around on-screen Snitch (gold, ~60 px), Bludger (filled with "Click Hit" chip in Classic), Quaffle (filled, "Space Catch" in Arcade); gates and stop marker in the flying lesson; "Nice!" and completion card look right.
Difficulty (headless, Arcade Seeker): careful bot 15/16 catch first, avg 17 s after release; sloppy bot (0.5 s reaction, big wobble) 8/16; autopilot with no presses 0/12. Still a game, not trivial. Classic easy sloppy 4/16.
Bugs: none needing an owner. Minor observations, not sent: (a) ui.focus.inRange is true at long range for Chaser hoop (Shoot at 55 m) and Beater focus2 victims (70 m); Keeper Quaffle shot up to ~55 m; the test allows these. (b) Keeper with zero input still makes about 4 saves a match in Arcade (magnetism), fine for "simple fun". (c) A stale "Nice!" and "Release to shoot" were visible in two screenshots of the throttled pane; the DOM shows Nice! finished at opacity 0, so likely frozen CSS animation, not confirmed in a visible tab.
Not testable by agents: real held keys, pointer lock, audio (step/lesson chimes), gamepad, Safari, a human feeling of the timing.

## Round 5 (Reviewer)
Suite: round5.js wired into runAll in suite.js: 68/68 (58 + 10), before and after the fixes. 0 __q.errors, no console errors.
Lessons (real page, all 10 lesson/scheme pairs, Space as a synthetic KeyboardEvent): open frozen (240 steps no input: no movement, step 0), intro text "Click or press Space to begin" (Classic) / "Press Space to begin" (Arcade); Space starts, tutorial.armed false and the "Get ready" bar shows, step stays 0 over the next 0.5 s; no step ticked within 1.5 s of arming with no input; every lesson finished with the devbots solver (19-33 s); completion card (Next / Play it again / All lessons / Back to the menu) shows.
Key labels: no bare "Mouse" chip anywhere (lesson cards x10, Controls tab Classic and Arcade, HUD prompts per role in classic and arcade). Mouse chips render icon + arrows with aria-label "Mouse ←→"/"Mouse ↑↓". Left/Right click chips were icon-only inline (minor): Artist now adds the words; verified "Right click" in the Chaser lesson text.
Snitch: path dots (18 points, visible, run from the Snitch along snitch.path), Locked on tag ("Locked on · 13 m") and lock arc fill with ui.lock, tell arrow shows on the ring when snitch.tell set (checked with a forced tell), Snitch always on screen while locked (0 of 300 samples off screen). Bug 1: the Snitch was inside the rider's screen box about 10% of locked samples; after the Engineer's camera change about 5% (15/301). Tells: 0 in 20 min of sim before, now they fire regularly (195 tell steps in 5 matches).
Not seen: screenshots of the ring and dots (the pane pauses the match on blur and does not show the HUD ring in captures), so the ring, dots and arrow were checked through the DOM and projections only.
Not testable by agents: real pointer lock and held keys, audio, gamepad, Safari, human feel of the read beat timing and of the lock.
