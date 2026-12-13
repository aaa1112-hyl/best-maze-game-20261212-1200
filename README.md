# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/aaa1112-hyl/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/aaa1112-hyl/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

## Lumen Labyrinth — chart the sunken archive by lantern light

A top-down maze explorer. You are the lantern-cartographer of a sunken archive that
rearranges itself every night: six themed wings (Verdigris Archive, Ember Vaults,
Violet Deep, Gilded Hollow, Frost Reliquary, Crimson Stacks), each a procedurally
generated maze that grows larger and meaner as you descend.

Every run is a timed, step-counted charting expedition:

- **Fog of war + a living map** — your lantern reveals corridors and the sidebar map
  fills in as you explore; unexplored archive stays blank.
- **A quest in every maze** — find the brass key hidden down a side passage, unlock
  the iron gate (generation proves by BFS that no loop bypasses it), and reach the
  glowing EXIT arch beyond.
- **Wrong turns cost** — lantern oil burns constantly and your light shrinks as it
  drains; orange flasks refill it. Rune traps on the obvious route cost oil and time,
  and hunting wisps snuff at your lantern.
- **Tools that change your route** — a compass relic pins the EXIT on your map, moon
  portals teleport you across the wing, and gems reward dead-end detours.
- **Scoring** — treasure and the gate, plus bonuses for few steps (against a par),
  fast time, oil left and map charted, with a 1–3 star rating per wing.
- **Feel** — smooth sliding movement, click-to-walk pathfinding, particles, a flickering
  lantern halo, and a tiny WebAudio synth (no audio files). Pause, help, restart and
  an on-screen D-pad included.

Controls: **WASD / arrows** to walk, **click** a corridor to auto-walk there,
**P** pause, **H** help, **R** restart, **M** sound.

The source is split by job under `game/src/`: `rng.js` (seeded randomness),
`levels.js` (wing configs and palettes), `maze-gen.js` (generation and quest
placement), `pathfind.js` (BFS routes), `game-state.js` (rules and simulation),
`render.js` (canvas scene), `minimap.js` (the chart), `input.js`, `audio.js`,
`particles.js` and `main.js` (boot, HUD, overlays).

## Run it

The game is plain static files with no build step and no network requests. Serve the
`game/` folder with any static server and open it in a desktop browser:

```sh
python3 -m http.server 8080 -d game
# then open http://localhost:8080
```

To produce the make.fun hand-in (copies `game/` and `screenshots/` to the output
directory and writes `dossier.json`) with Node 22+:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---
<sub>Entered on [make.fun](https://make.fun/?ref=fhvxzr4c&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
