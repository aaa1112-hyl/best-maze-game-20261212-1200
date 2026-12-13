// render.js — draws the maze: stone floors with carved glyphs, pseudo-3D walls,
// glowing items, the iron gate, the radiant EXIT arch, wisps, the lantern-bearing
// cartographer, fog of war (unexplored near-black, charted dim, lantern-lit bright)
// and a warm light halo. Everything is drawn with canvas paths — no image files.

import { tileHash } from './rng.js';
import { tileIndex } from './pathfind.js';

/** Tile→pixel transform for a maze centred in a w×h canvas. */
export function mazeGeometry(maze, width, height) {
  const tile = Math.min(width / maze.cols, height / maze.rows);
  return {
    tile,
    ox: (width - tile * maze.cols) / 2,
    oy: (height - tile * maze.rows) / 2,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloorTile(ctx, run, x, y, px, py, tile) {
  const pal = run.config.palette;
  ctx.fillStyle = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
  ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
  ctx.strokeStyle = pal.floorLine;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  // Carved details, fixed per tile: cracks, dots, a rare rune diamond.
  const h = tileHash(x, y, run.levelNumber);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = pal.accent;
  ctx.fillStyle = pal.accent;
  if (h < 0.16) {
    ctx.beginPath();
    ctx.moveTo(px + tile * 0.2, py + tile * (0.3 + h));
    ctx.lineTo(px + tile * 0.5, py + tile * 0.55);
    ctx.lineTo(px + tile * 0.78, py + tile * (0.4 + h * 0.5));
    ctx.stroke();
  } else if (h < 0.3) {
    ctx.beginPath();
    ctx.arc(px + tile * (0.3 + h), py + tile * 0.65, Math.max(1, tile * 0.045), 0, Math.PI * 2);
    ctx.arc(px + tile * 0.68, py + tile * 0.34, Math.max(1, tile * 0.035), 0, Math.PI * 2);
    ctx.fill();
  } else if (h > 0.94) {
    const cx = px + tile / 2;
    const cy = py + tile / 2;
    const r = tile * 0.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWallTile(ctx, run, x, y, px, py, tile) {
  const pal = run.config.palette;
  const lift = tile * 0.16;
  // Side face, then the lit top slab shifted up: cheap, readable pseudo-3D.
  ctx.fillStyle = pal.wallSide;
  ctx.fillRect(px, py, tile + 0.5, tile + 0.5);
  ctx.fillStyle = pal.wallTop;
  roundRect(ctx, px + 1, py - lift + 1, tile - 2, tile - 2, Math.max(2, tile * 0.14));
  ctx.fill();
  ctx.strokeStyle = pal.wallEdge;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Brick seams and mossy speckles.
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = pal.wallSide;
  ctx.beginPath();
  ctx.moveTo(px + tile * 0.5, py - lift + 2);
  ctx.lineTo(px + tile * 0.5, py + tile - lift - 2);
  ctx.stroke();
  ctx.fillStyle = pal.wallSpeck;
  const h = tileHash(x, y, 77);
  if (h < 0.55) {
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(px + tile * (0.25 + h * 0.7), py + tile * (0.2 + h * 0.4) - lift, Math.max(1, tile * 0.05), 0, Math.PI * 2);
    ctx.arc(px + tile * (0.7 - h * 0.4), py + tile * 0.72 - lift, Math.max(1, tile * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function glowDot(ctx, cx, cy, r, color, alpha = 0.5) {
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGem(ctx, cx, cy, tile, time, seed) {
  const bob = Math.sin(time * 3 + seed) * tile * 0.05;
  glowDot(ctx, cx, cy + bob, tile * 0.75, '#22d3ee', 0.4);
  const w = tile * 0.24;
  const h = tile * 0.34;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = '#a5f3fc';
  ctx.strokeStyle = '#0891b2';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(w, -h * 0.25);
  ctx.lineTo(0, h);
  ctx.lineTo(-w, -h * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(w, -h * 0.25);
  ctx.lineTo(-w, -h * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOilFlask(ctx, cx, cy, tile, time) {
  const bob = Math.sin(time * 2.6 + cx) * tile * 0.04;
  glowDot(ctx, cx, cy + bob, tile * 0.7, '#fb923c', 0.45);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(-tile * 0.07, -tile * 0.34, tile * 0.14, tile * 0.14); // cork
  ctx.fillStyle = '#fb923c';
  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 1.4;
  roundRect(ctx, -tile * 0.17, -tile * 0.2, tile * 0.34, tile * 0.44, tile * 0.12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.ellipse(-tile * 0.06, -tile * 0.02, tile * 0.05, tile * 0.13, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKey(ctx, cx, cy, tile, time) {
  const bob = Math.sin(time * 3.4) * tile * 0.06;
  glowDot(ctx, cx, cy + bob, tile * 1.05, '#ffd166', 0.65);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(-0.6 + Math.sin(time * 2) * 0.12);
  ctx.strokeStyle = '#ffd166';
  ctx.fillStyle = '#ffd166';
  ctx.lineWidth = Math.max(2.4, tile * 0.11);
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(-tile * 0.2, 0, tile * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-tile * 0.05, 0);
  ctx.lineTo(tile * 0.34, 0);
  ctx.stroke();
  ctx.fillRect(tile * 0.2, 0, tile * 0.09, tile * 0.18);
  ctx.fillRect(tile * 0.32, 0, tile * 0.09, tile * 0.24);
  ctx.restore();
}

function drawCompass(ctx, cx, cy, tile, time) {
  const bob = Math.sin(time * 2.8 + 2) * tile * 0.05;
  glowDot(ctx, cx, cy + bob, tile * 0.95, '#c4b5fd', 0.55);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = '#312e81';
  ctx.strokeStyle = '#c4b5fd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, tile * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const angle = time * 0.9;
  ctx.rotate(angle);
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.moveTo(0, -tile * 0.24);
  ctx.lineTo(tile * 0.08, 0);
  ctx.lineTo(-tile * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e0e7ff';
  ctx.beginPath();
  ctx.moveTo(0, tile * 0.24);
  ctx.lineTo(tile * 0.08, 0);
  ctx.lineTo(-tile * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTrap(ctx, cx, cy, tile, time, armed) {
  ctx.save();
  ctx.globalAlpha = armed ? 0.95 : 0.3;
  const pulse = armed ? 0.75 + Math.sin(time * 5 + cx) * 0.25 : 0.4;
  ctx.strokeStyle = '#f87171';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#ef4444';
  ctx.shadowBlur = armed ? 9 * pulse : 0;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + time * (armed ? 0.7 : 0);
    const x = cx + Math.cos(a) * tile * 0.32;
    const y = cy + Math.sin(a) * tile * 0.32;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1.6, tile * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPortal(ctx, cx, cy, tile, time) {
  glowDot(ctx, cx, cy, tile * 1.1, '#a78bfa', 0.6);
  ctx.save();
  ctx.translate(cx, cy);
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = ['#c4b5fd', '#a78bfa', '#7c3aed'][ring];
    ctx.lineWidth = 2.4 - ring * 0.5;
    ctx.globalAlpha = 0.95 - ring * 0.22;
    ctx.beginPath();
    const r = tile * (0.38 - ring * 0.1);
    const start = time * (1.6 + ring * 0.7) * (ring % 2 ? -1 : 1);
    ctx.arc(0, 0, r, start, start + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ede9fe';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, tile * 0.09), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGate(ctx, run, px, py, tile, time) {
  const open = run.gateOpen;
  ctx.save();
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(px, py, tile, tile);
  // Stone posts.
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(px, py - tile * 0.08, tile * 0.18, tile * 1.08);
  ctx.fillRect(px + tile * 0.82, py - tile * 0.08, tile * 0.18, tile * 1.08);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(px, py - tile * 0.08, tile * 0.18, tile * 0.1);
  ctx.fillRect(px + tile * 0.82, py - tile * 0.08, tile * 0.18, tile * 0.1);
  if (!open) {
    // Iron bars with a glowing lock: unmistakably shut.
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = Math.max(2, tile * 0.09);
    for (let i = 0; i < 4; i++) {
      const bx = px + tile * (0.28 + i * 0.15);
      ctx.beginPath();
      ctx.moveTo(bx, py + tile * 0.06);
      ctx.lineTo(bx, py + tile * 0.94);
      ctx.stroke();
    }
    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = Math.max(2, tile * 0.08);
    ctx.beginPath();
    ctx.moveTo(px + tile * 0.18, py + tile * 0.3);
    ctx.lineTo(px + tile * 0.82, py + tile * 0.3);
    ctx.moveTo(px + tile * 0.18, py + tile * 0.72);
    ctx.lineTo(px + tile * 0.82, py + tile * 0.72);
    ctx.stroke();
    const cx = px + tile / 2;
    const cy = py + tile / 2;
    glowDot(ctx, cx, cy, tile * 0.8, '#f87171', 0.45 + Math.sin(time * 4) * 0.15);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    roundRect(ctx, cx - tile * 0.16, cy - tile * 0.05, tile * 0.32, tile * 0.3, tile * 0.07);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(2, tile * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.05, tile * 0.12, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(cx, cy + tile * 0.09, Math.max(1.8, tile * 0.055), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(74,222,128,.25)';
    ctx.fillRect(px + tile * 0.18, py, tile * 0.64, tile);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(px + tile * 0.2, py + 2, tile * 0.6, tile - 4);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawExit(ctx, run, px, py, tile, time) {
  const cx = px + tile / 2;
  const cy = py + tile / 2;
  const pulse = 0.85 + Math.sin(time * 3.2) * 0.15;
  glowDot(ctx, cx, cy, tile * 2.1 * pulse, '#4ade80', 0.75);
  glowDot(ctx, cx, cy, tile * 1.15 * pulse, '#fde68a', 0.7);
  ctx.save();
  // Radiant archway.
  ctx.fillStyle = '#14532d';
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = '#22c55e';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(px + tile * 0.14, py + tile * 0.96);
  ctx.lineTo(px + tile * 0.14, py + tile * 0.42);
  ctx.arc(cx, py + tile * 0.42, tile * 0.36, Math.PI, 0);
  ctx.lineTo(px + tile * 0.86, py + tile * 0.96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const inner = ctx.createLinearGradient(0, py, 0, py + tile);
  inner.addColorStop(0, '#fef9c3');
  inner.addColorStop(0.55, '#86efac');
  inner.addColorStop(1, '#16a34a');
  ctx.fillStyle = inner;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(px + tile * 0.26, py + tile * 0.96);
  ctx.lineTo(px + tile * 0.26, py + tile * 0.46);
  ctx.arc(cx, py + tile * 0.46, tile * 0.24, Math.PI, 0);
  ctx.lineTo(px + tile * 0.74, py + tile * 0.96);
  ctx.closePath();
  ctx.fill();
  // Rising sparkles inside the doorway.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const phase = (time * 0.7 + i * 0.27) % 1;
    const sx = cx + Math.sin(i * 2.4 + time) * tile * 0.14;
    const sy = py + tile * (0.92 - phase * 0.55);
    ctx.globalAlpha = 1 - phase;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.2, tile * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // EXIT label above the arch, readable even in a small screenshot.
  ctx.font = `800 ${Math.max(11, tile * 0.42)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(2,30,12,.9)';
  ctx.strokeText('EXIT', cx, py - tile * 0.12);
  ctx.fillStyle = '#bbf7d0';
  ctx.fillText('EXIT', cx, py - tile * 0.12);
  ctx.restore();
}

function drawWisp(ctx, wisp, cx, cy, tile, time) {
  const bob = Math.sin(wisp.phase * 2.2) * tile * 0.07;
  glowDot(ctx, cx, cy + bob, tile * 0.95, wisp.chasing ? '#e879f9' : '#a855f7', 0.55);
  ctx.save();
  ctx.translate(cx, cy + bob);
  const r = tile * 0.3;
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.25);
  body.addColorStop(0, '#fae8ff');
  body.addColorStop(0.45, '#d946ef');
  body.addColorStop(1, 'rgba(112,26,117,.15)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, -r * 0.15, r, Math.PI * 0.95, Math.PI * 2.05);
  // Wavy ghost tail.
  for (let i = 0; i <= 4; i++) {
    const x = r - (i / 4) * r * 2;
    const y = r * 0.85 + Math.sin(time * 9 + i * 1.6 + wisp.phase) * r * 0.18;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  // Eyes: angry slits when hunting, round when drifting.
  ctx.fillStyle = '#2e1065';
  if (wisp.chasing) {
    ctx.save();
    ctx.rotate(0.35);
    ctx.fillRect(-r * 0.55, -r * 0.35, r * 0.42, r * 0.16);
    ctx.restore();
    ctx.save();
    ctx.rotate(-0.35);
    ctx.fillRect(r * 0.13, -r * 0.35, r * 0.42, r * 0.16);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.25, r * 0.13, 0, Math.PI * 2);
    ctx.arc(r * 0.34, -r * 0.25, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayer(ctx, run, cx, cy, tile, time) {
  const p = run.player;
  const bob = p.moving ? Math.abs(Math.sin(p.walkCycle)) * tile * 0.06 : Math.sin(time * 2.4) * tile * 0.02;
  const blink = run.invulnerable > 0 && Math.floor(time * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.34, tile * 0.3, tile * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy - bob);
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -tile * 0.4, 0, tile * 0.4);
  cloak.addColorStop(0, '#2dd4bf');
  cloak.addColorStop(1, '#0f766e');
  ctx.fillStyle = cloak;
  ctx.strokeStyle = '#134e4a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -tile * 0.42);
  ctx.quadraticCurveTo(tile * 0.36, -tile * 0.2, tile * 0.3, tile * 0.36);
  ctx.quadraticCurveTo(0, tile * 0.46, -tile * 0.3, tile * 0.36);
  ctx.quadraticCurveTo(-tile * 0.36, -tile * 0.2, 0, -tile * 0.42);
  ctx.fill();
  ctx.stroke();
  // Hood and face, turned toward the facing direction.
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -tile * 0.24, tile * 0.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(p.facing.x * tile * 0.07, -tile * 0.22 + p.facing.y * tile * 0.05, tile * 0.155, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#451a03';
  const ex = p.facing.x * tile * 0.1;
  const ey = -tile * 0.24 + p.facing.y * tile * 0.06;
  ctx.beginPath();
  ctx.arc(ex - tile * 0.06, ey, Math.max(1.3, tile * 0.032), 0, Math.PI * 2);
  ctx.arc(ex + tile * 0.06, ey, Math.max(1.3, tile * 0.032), 0, Math.PI * 2);
  ctx.fill();
  // Scarf.
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, -tile * 0.17, -tile * 0.1, tile * 0.34, tile * 0.11, tile * 0.05);
  ctx.fill();
  // Swinging lantern in the facing hand.
  const swing = p.moving ? Math.sin(p.walkCycle) * tile * 0.08 : Math.sin(time * 2.4) * tile * 0.03;
  const lx = p.facing.x * tile * 0.38 + swing * 0.4;
  const ly = tile * 0.12 + p.facing.y * tile * 0.2 + Math.abs(swing) * 0.4;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.facing.x * tile * 0.18, -tile * 0.02);
  ctx.lineTo(lx, ly - tile * 0.14);
  ctx.stroke();
  glowDot(ctx, lx, ly, tile * 0.85, '#fbbf24', 0.8);
  ctx.fillStyle = '#78350f';
  roundRect(ctx, lx - tile * 0.11, ly - tile * 0.15, tile * 0.22, tile * 0.3, tile * 0.05);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  roundRect(ctx, lx - tile * 0.07, ly - tile * 0.1, tile * 0.14, tile * 0.2, tile * 0.04);
  ctx.fill();
  ctx.restore();
}

/** Fog of war: unexplored near-black, charted dim, fading to clear inside the lantern. */
function drawFog(ctx, run, geo, width, height) {
  const { maze, config } = run;
  const { tile, ox, oy } = geo;
  const radius = run.lanternRadius();
  ctx.save();
  ctx.fillStyle = config.palette.fog;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const dx = x + 0.5 - run.player.x;
      const dy = y + 0.5 - run.player.y;
      const dist = Math.hypot(dx, dy);
      let alpha;
      if (dist < radius * 0.55) alpha = 0;
      else if (dist < radius) alpha = ((dist - radius * 0.55) / (radius * 0.45)) * 0.34;
      else alpha = run.explored[tileIndex(maze, x, y)] ? 0.44 : 0.9;
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.fillRect(ox + x * tile - 0.5, oy + y * tile - 0.5, tile + 1, tile + 1);
    }
  }
  ctx.globalAlpha = 1;
  // Darkness beyond the maze bounds.
  ctx.fillStyle = 'rgba(3,5,12,.96)';
  ctx.fillRect(0, 0, width, Math.max(0, oy));
  ctx.fillRect(0, oy + tile * maze.rows, width, height);
  ctx.fillRect(0, 0, Math.max(0, ox), height);
  ctx.fillRect(ox + tile * maze.cols, 0, width, height);
  ctx.restore();
}

/** Warm lantern halo + gentle vignette over the whole stage. */
function drawLight(ctx, run, geo, width, height, time) {
  const { tile, ox, oy } = geo;
  const cx = ox + run.player.x * tile;
  const cy = oy + run.player.y * tile;
  const flicker = 1 + Math.sin(time * 11) * 0.012 + Math.sin(time * 23 + 1) * 0.01;
  const r = run.lanternRadius() * tile * 1.25 * flicker;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  halo.addColorStop(0, 'rgba(255,205,110,.30)');
  halo.addColorStop(0.55, 'rgba(255,170,60,.13)');
  halo.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  const vig = ctx.createRadialGradient(width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

/** Compass beacon: a soft pillar over the exit, visible through fog once known. */
function drawExitBeacon(ctx, run, geo, time) {
  const known = run.hasCompass
    || run.explored[tileIndex(run.maze, run.maze.exit.x, run.maze.exit.y)];
  if (!known) return;
  const { tile, ox, oy } = geo;
  const cx = ox + (run.maze.exit.x + 0.5) * tile;
  const cy = oy + (run.maze.exit.y + 0.5) * tile;
  ctx.save();
  const beam = ctx.createLinearGradient(0, cy - tile * 3.2, 0, cy);
  beam.addColorStop(0, 'rgba(74,222,128,0)');
  beam.addColorStop(1, 'rgba(74,222,128,.34)');
  ctx.fillStyle = beam;
  const w = tile * (0.5 + Math.sin(time * 3) * 0.07);
  ctx.fillRect(cx - w / 2, cy - tile * 3.2, w, tile * 3.2);
  ctx.strokeStyle = 'rgba(134,239,172,.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, tile * (0.62 + Math.sin(time * 3.4) * 0.09), 0, Math.PI * 2);
  ctx.stroke();
  // EXIT label redrawn over the fog so the goal is always named once known.
  ctx.font = `800 ${Math.max(12, tile * 0.44)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(2,30,12,.92)';
  const labelY = oy + run.maze.exit.y * tile - tile * 0.1;
  ctx.strokeText('EXIT', cx, labelY);
  ctx.fillStyle = '#bbf7d0';
  ctx.fillText('EXIT', cx, labelY);
  ctx.restore();
}

/** Dotted route for click-to-walk, so the chosen path is visible. */
function drawClickRoute(ctx, run, geo) {
  if (run.clickPath.length === 0) return;
  const { tile, ox, oy } = geo;
  ctx.save();
  ctx.fillStyle = 'rgba(255,233,176,.85)';
  for (let i = 0; i < run.clickPath.length; i += 1) {
    const t = run.clickPath[i];
    ctx.globalAlpha = 0.35 + 0.55 * (i / Math.max(1, run.clickPath.length));
    ctx.beginPath();
    ctx.arc(ox + (t.x + 0.5) * tile, oy + (t.y + 0.5) * tile, Math.max(2, tile * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  if (run.clickTarget) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + (run.clickTarget.x + 0.5) * tile, oy + (run.clickTarget.y + 0.5) * tile, tile * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw one full frame. `time` is seconds, for animation only. */
export function drawScene(ctx, run, width, height, time) {
  const { maze } = run;
  const geo = mazeGeometry(maze, width, height);
  const { tile, ox, oy } = geo;
  const px = (x) => ox + x * tile;
  const py = (y) => oy + y * tile;

  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.tiles[tileIndex(maze, x, y)] === 0) drawFloorTile(ctx, run, x, y, px(x), py(y), tile);
    }
  }
  // Start pad.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(px(maze.start.x) + 3, py(maze.start.y) + 3, tile - 6, tile - 6);
  ctx.restore();

  for (const trap of maze.traps) drawTrap(ctx, px(trap.x + 0.5), py(trap.y + 0.5), tile, time, trap.armed);
  for (const portal of maze.portals) drawPortal(ctx, px(portal.x + 0.5), py(portal.y + 0.5), tile, time);
  for (const gem of maze.gems) {
    if (!gem.taken) drawGem(ctx, px(gem.x + 0.5), py(gem.y + 0.5), tile, time, gem.x * 3 + gem.y);
  }
  for (const oil of maze.oils) {
    if (!oil.taken) drawOilFlask(ctx, px(oil.x + 0.5), py(oil.y + 0.5), tile, time);
  }
  if (!maze.key.taken) drawKey(ctx, px(maze.key.x + 0.5), py(maze.key.y + 0.5), tile, time);
  if (maze.compass && !maze.compass.taken) {
    drawCompass(ctx, px(maze.compass.x + 0.5), py(maze.compass.y + 0.5), tile, time);
  }
  drawGate(ctx, run, px(maze.gate.x), py(maze.gate.y), tile, time);
  drawExit(ctx, run, px(maze.exit.x), py(maze.exit.y), tile, time);
  for (const wisp of run.sentries) {
    drawWisp(ctx, wisp, px(wisp.x), py(wisp.y), tile, time);
  }
  // Walls last among tiles so their lifted tops overlap floors/items behind them.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.tiles[tileIndex(maze, x, y)] === 1) drawWallTile(ctx, run, x, y, px(x), py(y), tile);
    }
  }

  drawFog(ctx, run, geo, width, height);
  drawClickRoute(ctx, run, geo);
  drawExitBeacon(ctx, run, geo, time);
  drawPlayer(ctx, run, px(run.player.x), py(run.player.y), tile, time);
  run.particles.draw(ctx, (x, y) => ({ x: px(x), y: py(y) }), tile);
  drawLight(ctx, run, geo, width, height, time);
}
