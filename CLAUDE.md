# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Zombie Escape is a first-person browser game (Three.js, Vite, plain ES modules, no framework or TypeScript). The player climbs an apartment building, locks doors by solving puzzles, and must reach the chopper on the roof before the horde catches up.

## Commands

```
npm run dev                          # dev server, opens the browser
npm run build                        # production files in dist/
npm test                             # vitest: rules, puzzles, balance (under a second)
npx vitest run -t "balance"          # only tests whose name matches
npm run test:browser                 # plays the game in headless Chromium (~30s)
npx playwright install chromium      # needed once before test:browser
blender --background --factory-startup --python tools/blender/chopper.py   # rebuild the chopper model
```

There is no linter. `tests/browser.mjs` has no filter option: it always runs every scenario. It also runs a production build, so it overwrites `dist/`. Screenshots go to `tests/screenshots/` (git-ignored); look at them after any visual change.

On this machine Blender is not on PATH: `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`.

## Architecture

**Everything is a distance along one path.** `Route` (`src/route.js`) turns the building into a polyline, and `s` is metres travelled along it. The player's `s` comes from `route.project()`, the horde *is* a single `s`, and doors are `route.doorS`. Catching, ETA, the HUD progress bar and zombie placement all compare or convert `s` values (`route.pointAt(s, lateral)` gives world coordinates).

**Floors alternate direction.** Layout code uses `u`, the distance along a floor in the direction of travel. Even levels have `x = u`, odd levels `x = L - u`; convert with `toX(level, u)` / `toU`. All dimensions are in `GEO`. `Route` (path and `groundAt` walking heights), `Building` and `Terrace` (visible geometry and colliders) each derive their shape from `GEO` independently, so a layout change usually has to be made in all of them.

**Rules are separate from rendering.** `config.js`, `route.js`, `horde.js` and `puzzles.js` don't import Three.js, which is what lets `tests/logic.test.js` run in Node. Keep it that way. The balance tests there simulate whole runs for each difficulty, so run them after changing `config.js`, `GEO` or `Horde`.

**`src/main.js` is the only orchestrator.** It owns the renderer, input, the `game` object and the state machine: `menu`, `playing`, `puzzle`, `paused`, `won`, `lost`. `buildWorld()` recreates the route, building, terrace, player, horde and zombies for every run and on returning to the menu. `step(dt)` advances everything.

**Two clocks.** During a puzzle the horde and zombie animation run at `PUZZLE_TIME_SCALE`, while `game.time` and timers run at full speed. Schedule delayed gameplay with `wait(sec, fn)`, not `setTimeout`, so that it respects pausing and the tests' manual clock.

**Horde vs zombies.** `Horde` decides the outcome; the 12 zombie models are only decoration placed behind `horde.s`.

**Static geometry goes through `Batch`** (`src/batch.js`), which merges boxes into one mesh per material name from `textures.js`. Colliders are separate: add them with `building.block()`. `rand()` in `textures.js` is seeded, so an extra call shifts everything generated after it.

## Models

Each file in `src/models/` exports a factory whose return value is all the rest of the game knows about:

- `createChopper()` returns `{ group, update(dt) }`. Nose along +x, skids on y = 0.
- `createZombie(index)` returns `{ group, animate(time, dt, banging) }`. Faces +z, feet at y = 0. `time` is horde time, so animation must be driven by it to slow down during puzzles.

Both load a `.glb` from `src/assets/` with a top-level `await`, so factories stay synchronous. Nothing in `main.js` runs until they finish; the Run button starts disabled in `index.html` for that reason.

The zombie was made by the user in Blender: don't regenerate or overwrite `zombie.glb`. The code relies on its `Run` and `Bang` clips and its `Skin`, `Shirt` and `Pants` materials, which are tinted per zombie. Zombies are cached and reused between runs.

For the chopper, the game spins its `Rotor` and `Tail` objects by name, and the ending camera sits in its side door, which must stay clear. `tools/blender/chopper.py` overwrites both `chopper.blend` and the `.glb`, including any hand edits.

`buildWorld()` disposes the old world's geometry. Set `userData.shared = true` on meshes whose geometry is reused between runs.

## Browser tests

In dev builds `main.js` exposes `window.__game` (`advance`, `face`, `freeze`, `draw`, `info`). Tests set `window.__startFrozen` before loading and drive the clock with `advance()`, so results don't depend on machine speed. The production build must not contain this hook, and any console error or warning fails a dev scenario.
