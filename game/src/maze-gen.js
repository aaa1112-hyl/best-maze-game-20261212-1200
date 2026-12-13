// maze-gen.js — procedural maze generation with a guaranteed-solvable quest layout:
// a brass key hidden down a side branch, an iron gate that truly blocks the only route
// to the exit (proven by BFS), plus gems, oil flasks, rune traps, a portal pair, a
// compass relic and wisp sentries, all placed with spacing so exploring pays off.

import { makeRng, rngShuffle } from './rng.js';
import { bfsDistances, findPath, floorNeighbours, isFloor, tileIndex, DIRS } from './pathfind.js';

/** Carve a perfect maze with the recursive backtracker over odd-coordinate cells. */
function carveMaze(cols, rows, rng) {
  const tiles = new Uint8Array(cols * rows).fill(1);
  const at = (x, y) => y * cols + x;
  const visited = new Set(['1,1']);
  const stack = [{ x: 1, y: 1 }];
  tiles[at(1, 1)] = 0;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cur.x + dir.x * 2;
      const ny = cur.y + dir.y * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && !visited.has(`${nx},${ny}`)) {
        options.push({ x: nx, y: ny, wx: cur.x + dir.x, wy: cur.y + dir.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    tiles[at(next.wx, next.wy)] = 0;
    tiles[at(next.x, next.y)] = 0;
    visited.add(`${next.x},${next.y}`);
    stack.push({ x: next.x, y: next.y });
  }
  return tiles;
}

/** Knock out a few interior walls so the maze has loops: shortcuts and escape routes. */
function braidMaze(maze, fraction, rng) {
  const candidates = [];
  for (let y = 1; y < maze.rows - 1; y++) {
    for (let x = 1; x < maze.cols - 1; x++) {
      if (maze.tiles[tileIndex(maze, x, y)] !== 1) continue;
      const horizontal = isFloor(maze, x - 1, y) && isFloor(maze, x + 1, y);
      const vertical = isFloor(maze, x, y - 1) && isFloor(maze, x, y + 1);
      if (horizontal !== vertical) candidates.push({ x, y });
    }
  }
  rngShuffle(rng, candidates);
  const knock = Math.floor(candidates.length * fraction);
  for (let i = 0; i < knock; i++) {
    maze.tiles[tileIndex(maze, candidates[i].x, candidates[i].y)] = 0;
  }
}

/** The farthest cell from the start, biased toward the far corner: that is the exit. */
function chooseExit(maze, start, dist) {
  let best = start;
  let bestScore = -1;
  for (let y = 1; y < maze.rows; y += 2) {
    for (let x = 1; x < maze.cols; x += 2) {
      const d = dist[tileIndex(maze, x, y)];
      if (d < 0) continue;
      const score = d + (x + y) * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

/**
 * Pick a gate tile on the solution route that no loop can bypass: with the gate shut,
 * BFS from the start must fail to reach the exit. Prefer a gate about 3/4 along the
 * route. If every candidate can be bypassed, wall off the exit's other mouths and gate
 * its last approach instead — the gate always gates.
 */
function chooseGate(maze, start, exit, solution) {
  const target = Math.floor(solution.length * 0.76);
  const order = solution
    .map((tile, i) => ({ tile, i }))
    .filter(({ i }) => i > solution.length * 0.45 && i < solution.length - 1)
    .sort((a, b) => Math.abs(a.i - target) - Math.abs(b.i - target));
  for (const { tile } of order) {
    const dist = bfsDistances(maze, start, tile);
    if (dist[tileIndex(maze, exit.x, exit.y)] === -1) return tile;
  }
  const approach = solution[solution.length - 2];
  for (const n of floorNeighbours(maze, exit.x, exit.y)) {
    if (n.x !== approach.x || n.y !== approach.y) {
      maze.tiles[tileIndex(maze, n.x, n.y)] = 1;
    }
  }
  return approach;
}

/** Distance from every tile to the nearest solution-route tile (branch depth). */
function branchDepth(maze, solution) {
  const depth = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [];
  for (const tile of solution) {
    depth[tileIndex(maze, tile.x, tile.y)] = 0;
    queue.push(tile);
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = depth[tileIndex(maze, cur.x, cur.y)];
    for (const n of floorNeighbours(maze, cur.x, cur.y)) {
      const idx = tileIndex(maze, n.x, n.y);
      if (depth[idx] !== -1) continue;
      depth[idx] = d + 1;
      queue.push(n);
    }
  }
  return depth;
}

/**
 * Pick `count` tiles from `pool`, off `taken` and spread apart. Spacing relaxes in
 * passes (full, half, minimal) so the requested count is met whenever the pool allows,
 * instead of silently placing fewer traps/gems than the level promises.
 */
function pickSpread(rng, pool, count, taken, spacing) {
  const shuffled = rngShuffle(rng, [...pool]);
  const chosen = [];
  for (const minGap of [spacing, Math.ceil(spacing / 2), 2]) {
    for (const tile of shuffled) {
      if (chosen.length >= count) break;
      const key = `${tile.x},${tile.y}`;
      if (taken.has(key)) continue;
      const crowded = chosen.some((c) => Math.abs(c.x - tile.x) + Math.abs(c.y - tile.y) < minGap);
      if (crowded) continue;
      chosen.push(tile);
      taken.add(key);
    }
    if (chosen.length >= count) break;
  }
  return chosen;
}

const asItem = (kind) => (tile) => ({ kind, x: tile.x, y: tile.y, taken: false, armed: true, cooldown: 0 });

/**
 * Generate one level. Returns the tile grid plus every placed thing and the solution
 * route (start → exit with the gate open), whose length sets the par step count.
 */
export function generateMaze(config, seed) {
  const rng = makeRng(seed);
  const cols = config.cols % 2 === 0 ? config.cols + 1 : config.cols;
  const rows = config.rows % 2 === 0 ? config.rows + 1 : config.rows;
  const maze = { cols, rows, tiles: carveMaze(cols, rows, rng) };
  braidMaze(maze, config.braid, rng);

  const start = { x: 1, y: 1 };
  const distFromStart = bfsDistances(maze, start);
  const exit = chooseExit(maze, start, distFromStart);
  let solution = findPath(maze, start, exit);
  const gate = chooseGate(maze, start, exit, solution);
  solution = findPath(maze, start, exit);
  const depth = branchDepth(maze, solution);
  const distKeySide = bfsDistances(maze, start, gate);
  const maxDist = Math.max(...distFromStart);

  const taken = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`, `${gate.x},${gate.y}`]);
  const floors = [];
  const deadEnds = [];
  const keySideDeadEnds = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (!isFloor(maze, x, y)) continue;
      floors.push({ x, y });
      if (floorNeighbours(maze, x, y).length === 1) {
        deadEnds.push({ x, y });
        if (distKeySide[tileIndex(maze, x, y)] > 0) keySideDeadEnds.push({ x, y });
      }
    }
  }

  // The key hides down a side branch on the start side of the gate: a real detour.
  // Braiding can erase every key-side dead end, so fall back to deep branch tiles,
  // then to the farthest reachable tile — the key is always reachable without the gate.
  const keySideFloors = floors.filter(
    (t) => distKeySide[tileIndex(maze, t.x, t.y)] > 4 && !taken.has(`${t.x},${t.y}`),
  );
  const byDepthDesc = (a, b) => depth[tileIndex(maze, b.x, b.y)] - depth[tileIndex(maze, a.x, a.y)];
  let keyPool = keySideDeadEnds
    .filter((t) => distFromStart[tileIndex(maze, t.x, t.y)] > maxDist * 0.3)
    .sort(byDepthDesc);
  if (keyPool.length === 0) {
    keyPool = keySideFloors.filter((t) => depth[tileIndex(maze, t.x, t.y)] >= 2).sort(byDepthDesc);
  }
  if (keyPool.length === 0) {
    keyPool = [...keySideFloors].sort(
      (a, b) => distFromStart[tileIndex(maze, b.x, b.y)] - distFromStart[tileIndex(maze, a.x, a.y)],
    );
  }
  const keyTile = keyPool[Math.floor(rng() * Math.min(3, keyPool.length))] ?? start;
  taken.add(`${keyTile.x},${keyTile.y}`);

  // The compass relic: another branch treasure; carrying it pins the exit on your map.
  let compassPool = [...keySideDeadEnds, ...keySideFloors].filter(
    (t) => !taken.has(`${t.x},${t.y}`) && depth[tileIndex(maze, t.x, t.y)] >= 2,
  );
  if (compassPool.length === 0) {
    compassPool = keySideFloors.filter((t) => !taken.has(`${t.x},${t.y}`));
  }
  const compassTile = compassPool.length
    ? compassPool[Math.floor(rng() * compassPool.length)]
    : null;
  if (compassTile) taken.add(`${compassTile.x},${compassTile.y}`);

  // Gems reward dead ends first, then any far floor. Oil sits nearer the route.
  const gemPool = [
    ...deadEnds.filter((t) => distFromStart[tileIndex(maze, t.x, t.y)] > 6),
    ...floors.filter((t) => distFromStart[tileIndex(maze, t.x, t.y)] > maxDist * 0.45),
  ];
  const gems = pickSpread(rng, gemPool, config.gems, taken, 5).map(asItem('gem'));
  const oilPool = floors.filter((t) => {
    const d = distFromStart[tileIndex(maze, t.x, t.y)];
    return d > maxDist * 0.25 && depth[tileIndex(maze, t.x, t.y)] <= 3;
  });
  const oils = pickSpread(rng, oilPool, config.oils, taken, 7).map(asItem('oil'));

  // Rune traps punish the obvious route: on the solution path, spaced, never at the gate.
  const trapPool = solution.filter((t, i) => i > 8 && i < solution.length - 4
    && Math.abs(t.x - gate.x) + Math.abs(t.y - gate.y) > 2);
  const traps = pickSpread(rng, trapPool, config.traps, taken, 6).map(asItem('trap'));

  // A portal pair on the key side: a shortcut that changes your route, never a gate bypass.
  let portals = [];
  if (config.portals) {
    let portalPool = floors.filter((t) => distKeySide[tileIndex(maze, t.x, t.y)] > maxDist * 0.2
      && depth[tileIndex(maze, t.x, t.y)] >= 1);
    if (portalPool.length < 2) {
      portalPool = floors.filter((t) => distKeySide[tileIndex(maze, t.x, t.y)] > 3);
    }
    const pair = pickSpread(rng, portalPool, 2, taken, Math.floor(cols * 0.55));
    if (pair.length === 2) portals = pair.map(asItem('portal'));
  }

  // Wisps wake far from the start so the opening corridors are safe.
  const sentryPool = floors.filter((t) => distFromStart[tileIndex(maze, t.x, t.y)] > maxDist * 0.55);
  const sentryStarts = pickSpread(rng, sentryPool, config.sentries, new Set(taken), 8);

  return {
    ...maze,
    start,
    exit,
    gate,
    key: asItem('key')(keyTile),
    compass: compassTile ? asItem('compass')(compassTile) : null,
    gems,
    oils,
    traps,
    portals,
    sentryStarts,
    solution,
    optimalSteps: solution.length - 1,
    seed,
  };
}
