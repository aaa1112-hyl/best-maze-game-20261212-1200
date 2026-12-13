// pathfind.js — breadth-first search over the tile grid: distances, routes, reachability.
// Tiles are 0 = floor, 1 = wall. An optional `blocked` tile (the locked gate) is treated
// as a wall, which is how generation proves the gate really gates and the key is reachable.

export const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

export function tileIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function isFloor(maze, x, y) {
  return inBounds(maze, x, y) && maze.tiles[tileIndex(maze, x, y)] === 0;
}

function passable(maze, x, y, blocked) {
  if (!isFloor(maze, x, y)) return false;
  return !blocked || x !== blocked.x || y !== blocked.y;
}

/** BFS distance from `from` to every tile; -1 where unreachable. */
export function bfsDistances(maze, from, blocked = null) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[tileIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[tileIndex(maze, cur.x, cur.y)];
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!passable(maze, nx, ny, blocked)) continue;
      const idx = tileIndex(maze, nx, ny);
      if (dist[idx] !== -1) continue;
      dist[idx] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** Shortest tile path from `from` to `to` (both inclusive), or null when unreachable. */
export function findPath(maze, from, to, blocked = null) {
  if (!passable(maze, to.x, to.y, blocked)) return null;
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [from];
  prev[tileIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!passable(maze, nx, ny, blocked)) continue;
      const idx = tileIndex(maze, nx, ny);
      if (prev[idx] !== -2) continue;
      prev[idx] = tileIndex(maze, cur.x, cur.y);
      queue.push({ x: nx, y: ny });
    }
  }
  let idx = tileIndex(maze, to.x, to.y);
  if (prev[idx] === -2) return null;
  const path = [];
  while (idx !== -1) {
    path.push({ x: idx % maze.cols, y: Math.floor(idx / maze.cols) });
    idx = prev[idx];
  }
  return path.reverse();
}

/** Floor neighbours of a tile (up to 4). */
export function floorNeighbours(maze, x, y) {
  const out = [];
  for (const dir of DIRS) {
    if (isFloor(maze, x + dir.x, y + dir.y)) out.push({ x: x + dir.x, y: y + dir.y });
  }
  return out;
}
