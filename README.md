# Zombie Escape

A first-person 3D survival game for the browser. Climb the apartment building, lock doors behind you by solving puzzles, and reach the chopper on the terrace before the zombies reach you.

## Play

```
npm install
npm run dev
```

| Key | Action |
|---|---|
| W A S D / arrows | Run |
| Mouse | Look around |
| E | After passing a door: shut it and open its puzzle |
| Enter / Tab | Submit an answer / give up and run |
| Esc | Pause (this also gives up an open puzzle) |

- A locked door holds the zombies for 20 seconds. An open one doesn't hold them at all.
- Zombies move at quarter speed while a puzzle is open.
- You can't win without locking some doors.

## Change the difficulty

Floors, zombie speed, head start, lock time and puzzle level are all in `src/config.js`. Riddles are at the top of `src/puzzles.js`. Run `npm test` afterwards to check that each difficulty can still be won.

## Other commands

- `npm run build`: production files in `dist/`; `npm run preview` serves them
- `npm test`: rules, puzzles and balance
- `npm run test:browser`: plays the game in headless Chromium (first run `npx playwright install chromium`)

All models, textures and sounds are generated in code with Three.js and Web Audio. Each model is its own file in `src/models/`, so it can be replaced with a Blender export later.
