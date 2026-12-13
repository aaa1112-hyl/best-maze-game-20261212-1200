// minimap.js — the chart that fills in as you explore. Only explored tiles are drawn;
// unexplored archive stays blank parchment-dark, so progress is visible at a glance.
// The exit star appears once charted or once the compass relic is carried.

import { tileIndex } from './pathfind.js';

function drawStar(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(angle) * rad;
    const y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawMinimap(ctx, run, width, height, time) {
  const { maze, config } = run;
  const pal = config.palette;
  const tile = Math.min(width / maze.cols, height / maze.rows);
  const ox = (width - tile * maze.cols) / 2;
  const oy = (height - tile * maze.rows) / 2;
  const px = (x) => ox + x * tile;
  const py = (y) => oy + y * tile;

  ctx.clearRect(0, 0, width, height);
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#111936');
  bg.addColorStop(1, '#0a0f24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Charted tiles: corridors pale, walls in the wing's colour.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!run.explored[tileIndex(maze, x, y)]) continue;
      const wall = maze.tiles[tileIndex(maze, x, y)] === 1;
      ctx.fillStyle = wall ? pal.wallSide : '#cfd8f5';
      ctx.globalAlpha = wall ? 0.95 : 0.92;
      ctx.fillRect(px(x), py(y), tile + 0.5, tile + 0.5);
    }
  }
  ctx.globalAlpha = 1;

  const dot = (tilePos, color, r = tile * 0.34) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(px(tilePos.x + 0.5), py(tilePos.y + 0.5), Math.max(2.4, r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const charted = (t) => run.explored[tileIndex(maze, t.x, t.y)];

  for (const portal of maze.portals) if (charted(portal)) dot(portal, '#a78bfa', tile * 0.4);
  for (const gem of maze.gems) if (!gem.taken && charted(gem)) dot(gem, '#22d3ee');
  for (const oil of maze.oils) if (!oil.taken && charted(oil)) dot(oil, '#fb923c');
  if (maze.compass && !maze.compass.taken && charted(maze.compass)) dot(maze.compass, '#c4b5fd', tile * 0.42);
  if (!maze.key.taken && charted(maze.key)) dot(maze.key, '#ffd166', tile * 0.46);
  if (charted(maze.gate)) {
    ctx.fillStyle = run.gateOpen ? '#4ade80' : '#f87171';
    ctx.fillRect(px(maze.gate.x) + 1, py(maze.gate.y) + 1, tile - 2, tile - 2);
  }
  for (const wisp of run.sentries) {
    const t = { x: Math.floor(wisp.x), y: Math.floor(wisp.y) };
    if (charted(t)) dot(t, '#e879f9', tile * 0.4);
  }
  // The exit: charted, or pinned by the compass from anywhere in the wing.
  if (run.hasCompass || charted(maze.exit)) {
    const pulse = 1 + Math.sin(time * 4) * 0.18;
    drawStar(ctx, px(maze.exit.x + 0.5), py(maze.exit.y + 0.5), tile * 0.85 * pulse, '#4ade80');
  }
  // Start marker and the player, with a facing tick and a soft pulse ring.
  ctx.strokeStyle = 'rgba(255,209,102,.75)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(px(maze.start.x) + 1.5, py(maze.start.y) + 1.5, tile - 3, tile - 3);
  const p = run.player;
  const cx = px(p.x);
  const cy = py(p.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * (0.75 + Math.sin(time * 4) * 0.14), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3, tile * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + p.facing.x * tile * 0.85, cy + p.facing.y * tile * 0.85);
  ctx.stroke();
  ctx.restore();

  // Frame.
  ctx.strokeStyle = 'rgba(120,140,220,.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, tile * maze.cols - 1, tile * maze.rows - 1);
}
