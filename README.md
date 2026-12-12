# Broomstorm

A 3D Broomstorm game that runs in the browser: 7 v 7 against AI, all four positions or spectate, Classic (mouse and keyboard) or Arcade (one hand: arrows + Space) controls, and an interactive tutorial.

Private fan project. Built with three.js r187 (vendored, MIT) and Poly Haven textures and skies (CC0). No build step.

## Run

```bash
python3 serve.py
```

Then open http://localhost:8140 in Chrome.

## Layout

- `js/sim/`: game rules, physics, AI, controls, tutorial (pure JS, deterministic)
- `js/view/`: rendering, riders, effects, menus, HUD, audio
- `js/test/`: test suite, run in the browser console with `(await import('/js/test/suite.js')).runAll()`
- `SPEC.md`, `PROGRESS.md`, `TESTS.md`: design spec, build log, test results
