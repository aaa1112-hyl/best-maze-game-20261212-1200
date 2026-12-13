// game-state.js — one run of Lumen Labyrinth: player movement and collision, lantern
// oil and fog-of-war exploration, pickups, the locked gate, rune traps, portals,
// hunting wisps, the clock/step counters and scoring. Rendering lives in render.js;
// this file never touches the canvas or the DOM, it only reports events via callbacks.

import { levelConfig } from './levels.js';
import { generateMaze } from './maze-gen.js';
import { findPath, isFloor, tileIndex } from './pathfind.js';
import { ParticleField } from './particles.js';

export const SCORE = {
  gem: 250, oil: 40, key: 300, compass: 300, gate: 400,
  trapPenalty: -100, wispPenalty: -150,
};

export class MazeRun {
  /**
   * @param levelNumber 1-based level
   * @param seed maze seed (same seed → same maze)
   * @param events { onSound(name), onMessage(text), onWin(breakdown) }
   */
  constructor(levelNumber, seed, events = {}) {
    this.config = levelConfig(levelNumber);
    this.levelNumber = levelNumber;
    this.seed = seed;
    this.events = events;
    this.maze = generateMaze(this.config, seed);
    this.particles = new ParticleField();

    const s = this.maze.start;
    this.player = {
      x: s.x + 0.5, y: s.y + 0.5, // tile-space centre
      facing: { x: 1, y: 0 },
      radius: 0.3,
      speed: 5.4,
      walkCycle: 0,
      moving: false,
    };
    this.lastTile = { x: s.x, y: s.y };
    this.clickPath = [];
    this.clickTarget = null;

    this.elapsed = 0;
    this.steps = 0;
    this.score = 0;
    this.oil = 100;
    this.keysHeld = 0;
    this.gateOpen = false;
    this.hasCompass = false;
    this.gemsTaken = 0;
    this.status = 'playing'; // playing | won
    this.invulnerable = 0;
    this.portalCooldown = 0;
    this.lowOilWarned = false;
    this.stepSoundAt = 0;
    this.trailAt = 0;
    this.bumpCooldown = 0;

    this.explored = new Uint8Array(this.maze.cols * this.maze.rows);
    this.sentries = this.maze.sentryStarts.map((tile, i) => ({
      x: tile.x + 0.5, y: tile.y + 0.5,
      path: [], repathIn: i * 0.23, stun: 0, phase: i * 1.7, chasing: false,
    }));
    this.revealAround(this.player.x, this.player.y, this.lanternRadius() + 0.8);
  }

  // ------------------------------------------------------------- helpers

  playerTile() {
    return { x: Math.floor(this.player.x), y: Math.floor(this.player.y) };
  }

  /** Bright radius in tiles: full oil sees far, an empty lantern barely sees your feet. */
  lanternRadius() {
    return 2.1 + 3.4 * Math.max(0, Math.min(1, this.oil / 100));
  }

  isSolidTile(x, y) {
    if (!isFloor(this.maze, x, y)) return true;
    const g = this.maze.gate;
    return !this.gateOpen && x === g.x && y === g.y;
  }

  exploredCount() {
    let n = 0;
    for (const v of this.explored) n += v;
    return n;
  }

  exploredPercent() {
    let floor = 0;
    for (const t of this.maze.tiles) if (t === 0) floor++;
    let seen = 0;
    for (let i = 0; i < this.explored.length; i++) {
      if (this.explored[i] && this.maze.tiles[i] === 0) seen++;
    }
    return floor === 0 ? 0 : Math.round((seen / floor) * 100);
  }

  /** Mark every tile within radius r of a tile-space point as charted on the map. */
  revealAround(cx, cy, r) {
    const { cols, rows } = this.maze;
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const x1 = Math.min(cols - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1));
    const y1 = Math.min(rows - 1, Math.ceil(cy + r + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.explored[tileIndex(this.maze, x, y)] = 1;
      }
    }
  }

  /** Chart the map along a route (used to stage screenshots and the win backdrop). */
  revealAlongPath(path, radius) {
    for (const tile of path) this.revealAround(tile.x + 0.5, tile.y + 0.5, radius);
  }

  message(text) {
    this.events.onMessage?.(text);
  }

  sound(name) {
    this.events.onSound?.(name);
  }

  // ------------------------------------------------------------- movement

  /** Circle-vs-walls collision test for a candidate player centre. */
  collides(x, y) {
    const r = this.player.radius;
    const x0 = Math.floor(x - r);
    const x1 = Math.floor(x + r);
    const y0 = Math.floor(y - r);
    const y1 = Math.floor(y + r);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!this.isSolidTile(tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        const dx = x - nearX;
        const dy = y - nearY;
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }

  /** Move with axis separation so the player slides along walls instead of sticking. */
  movePlayer(dx, dy, dt) {
    const p = this.player;
    const len = Math.hypot(dx, dy);
    if (len === 0) {
      p.moving = false;
      return;
    }
    dx /= len;
    dy /= len;
    p.facing = { x: dx, y: dy };
    p.moving = true;
    p.walkCycle += dt * 11;
    const step = p.speed * dt;
    const nx = p.x + dx * step;
    const ny = p.y + dy * step;
    let moved = false;
    if (!this.collides(nx, p.y)) { p.x = nx; moved = true; }
    if (!this.collides(p.x, ny)) { p.y = ny; moved = true; }
    if (!moved && this.bumpCooldown <= 0) {
      this.sound('bump');
      this.bumpCooldown = 0.35;
    }
  }

  /** Click-to-walk: route to a clicked corridor tile (through the gate only if open). */
  setClickTarget(tile) {
    if (this.status !== 'playing') return false;
    const from = this.playerTile();
    const blocked = this.gateOpen ? null : this.maze.gate;
    const path = findPath(this.maze, from, tile, blocked);
    if (!path || path.length < 2) {
      if (tile.x === this.maze.gate.x && tile.y === this.maze.gate.y && !this.gateOpen) {
        this.message(this.keysHeld > 0
          ? 'Walk up to the gate to unlock it with the brass key.'
          : 'The iron gate is locked. Find the brass key first.');
      }
      return false;
    }
    this.clickPath = path.slice(1);
    this.clickTarget = tile;
    return true;
  }

  cancelClickPath() {
    this.clickPath = [];
    this.clickTarget = null;
  }

  /** Follow the click route waypoint by waypoint. */
  followClickPath(dt) {
    while (this.clickPath.length > 0) {
      const next = this.clickPath[0];
      const dx = next.x + 0.5 - this.player.x;
      const dy = next.y + 0.5 - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) {
        this.clickPath.shift();
        continue;
      }
      this.movePlayer(dx, dy, dt);
      return true;
    }
    this.clickTarget = null;
    return false;
  }

  // ------------------------------------------------------------- interactions

  collect(item) {
    item.taken = true;
    const cx = item.x + 0.5;
    const cy = item.y + 0.5;
    if (item.kind === 'gem') {
      this.gemsTaken++;
      this.score += SCORE.gem;
      this.particles.burst(cx, cy, '#67e8f9', 22, 2.6);
      this.sound('gem');
      this.message(`Gem charted! ${this.gemsTaken} of ${this.maze.gems.length} (+${SCORE.gem})`);
    } else if (item.kind === 'oil') {
      this.oil = Math.min(100, this.oil + 38);
      this.lowOilWarned = this.oil < 25;
      this.score += SCORE.oil;
      this.particles.burst(cx, cy, '#fbbf24', 18, 2);
      this.sound('oil');
      this.message('Lantern refilled (+38 oil). Your light reaches farther again.');
    } else if (item.kind === 'key') {
      this.keysHeld++;
      this.score += SCORE.key;
      this.particles.burst(cx, cy, '#ffd166', 28, 3);
      this.sound('key');
      this.message('Brass key found! Now open the iron gate.');
    } else if (item.kind === 'compass') {
      this.hasCompass = true;
      this.score += SCORE.compass;
      this.particles.burst(cx, cy, '#c4b5fd', 28, 3);
      this.sound('compass');
      this.message('Compass relic! The EXIT is now pinned on your map.');
    }
  }

  checkPickups() {
    const p = this.player;
    const near = (item) => !item.taken
      && Math.hypot(item.x + 0.5 - p.x, item.y + 0.5 - p.y) < 0.52;
    for (const item of [...this.maze.gems, ...this.maze.oils]) {
      if (near(item)) this.collect(item);
    }
    if (near(this.maze.key)) this.collect(this.maze.key);
    if (this.maze.compass && near(this.maze.compass)) this.collect(this.maze.compass);
  }

  checkGate() {
    if (this.gateOpen) return;
    const g = this.maze.gate;
    const dist = Math.hypot(g.x + 0.5 - this.player.x, g.y + 0.5 - this.player.y);
    if (dist < 1.12 && this.keysHeld > 0) {
      this.keysHeld--;
      this.gateOpen = true;
      this.score += SCORE.gate;
      this.particles.burst(g.x + 0.5, g.y + 0.5, '#ffd166', 36, 3.2);
      this.sound('unlock');
      this.message('The brass key turns — the iron gate swings open! Reach the EXIT.');
    } else if (dist < 1.12 && this.bumpCooldown <= 0) {
      this.message('Locked. The brass key is hidden down a side passage — check your map.');
      this.bumpCooldown = 2.4;
    }
  }

  checkTraps(dt) {
    const tile = this.playerTile();
    for (const trap of this.maze.traps) {
      if (!trap.armed) {
        trap.cooldown -= dt;
        if (trap.cooldown <= 0) trap.armed = true;
        continue;
      }
      if (trap.x === tile.x && trap.y === tile.y) {
        trap.armed = false;
        trap.cooldown = 7;
        this.oil = Math.max(0, this.oil - 9);
        this.elapsed += 5;
        this.score = Math.max(0, this.score + SCORE.trapPenalty);
        this.particles.burst(tile.x + 0.5, tile.y + 0.5, '#f87171', 24, 2.8);
        this.sound('trap');
        this.message('Rune trap! −9 oil, +5 seconds. Watch for glowing circles.');
      }
    }
  }

  checkPortals() {
    if (this.portalCooldown > 0 || this.maze.portals.length !== 2) return;
    const tile = this.playerTile();
    const here = this.maze.portals.find((p) => p.x === tile.x && p.y === tile.y);
    if (!here) return;
    const other = this.maze.portals.find((p) => p !== here);
    this.particles.burst(this.player.x, this.player.y, '#a78bfa', 30, 3);
    this.player.x = other.x + 0.5;
    this.player.y = other.y + 0.5;
    this.lastTile = { x: other.x, y: other.y };
    this.cancelClickPath();
    this.portalCooldown = 1.2;
    this.particles.burst(this.player.x, this.player.y, '#a78bfa', 30, 3);
    this.sound('portal');
    this.message('Moon portal! You emerge somewhere else in the archive.');
  }

  checkExit() {
    const e = this.maze.exit;
    const dist = Math.hypot(e.x + 0.5 - this.player.x, e.y + 0.5 - this.player.y);
    if (dist < 0.5 && this.status === 'playing') {
      this.status = 'won';
      this.particles.burst(e.x + 0.5, e.y + 0.5, '#4ade80', 60, 4, 1.2);
      this.particles.burst(e.x + 0.5, e.y + 0.5, '#ffd166', 40, 3, 1.1);
      this.sound('win');
      this.events.onWin?.(this.scoreBreakdown());
    }
  }

  // ------------------------------------------------------------- wisps

  updateSentries(dt) {
    const p = this.player;
    for (const wisp of this.sentries) {
      wisp.phase += dt * 3;
      if (wisp.stun > 0) {
        wisp.stun -= dt;
        continue;
      }
      const distToPlayer = Math.hypot(p.x - wisp.x, p.y - wisp.y);
      wisp.chasing = distToPlayer < 7.5;
      wisp.repathIn -= dt;
      if (wisp.repathIn <= 0) {
        wisp.repathIn = 0.55;
        const from = { x: Math.floor(wisp.x), y: Math.floor(wisp.y) };
        const blocked = this.gateOpen ? null : this.maze.gate;
        if (wisp.chasing) {
          wisp.path = (findPath(this.maze, from, this.playerTile(), blocked) ?? []).slice(1);
        } else if (wisp.path.length === 0) {
          // Drift toward a random nearby corridor tile.
          const options = [];
          for (let y = from.y - 5; y <= from.y + 5; y++) {
            for (let x = from.x - 5; x <= from.x + 5; x++) {
              if (isFloor(this.maze, x, y) && !(x === this.maze.gate.x && y === this.maze.gate.y && !this.gateOpen)) {
                options.push({ x, y });
              }
            }
          }
          const goal = options[Math.floor(Math.random() * options.length)];
          if (goal) wisp.path = (findPath(this.maze, from, goal, blocked) ?? []).slice(1);
        }
      }
      const speed = this.config.sentrySpeed * (wisp.chasing ? 1 : 0.55);
      let budget = speed * dt;
      while (budget > 0 && wisp.path.length > 0) {
        const next = wisp.path[0];
        const dx = next.x + 0.5 - wisp.x;
        const dy = next.y + 0.5 - wisp.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.06) {
          wisp.path.shift();
          continue;
        }
        const move = Math.min(budget, d);
        wisp.x += (dx / d) * move;
        wisp.y += (dy / d) * move;
        budget -= move;
      }
      if (distToPlayer < 0.55 && this.invulnerable <= 0 && this.status === 'playing') {
        this.invulnerable = 1.6;
        wisp.stun = 2.2;
        wisp.path = [];
        this.oil = Math.max(0, this.oil - 14);
        this.score = Math.max(0, this.score + SCORE.wispPenalty);
        this.particles.burst(p.x, p.y, '#e879f9', 30, 3.4);
        this.sound('hurt');
        this.message('A wisp snuffs at your lantern! −14 oil. Keep moving!');
        // Knock the player back the way they came, if that tile is free.
        const backX = p.x - p.facing.x * 0.9;
        const backY = p.y - p.facing.y * 0.9;
        if (!this.collides(backX, backY)) {
          p.x = backX;
          p.y = backY;
        }
        this.cancelClickPath();
      }
    }
  }

  // ------------------------------------------------------------- scoring

  scoreBreakdown() {
    const parSteps = Math.round(this.maze.optimalSteps * 1.6);
    const stepBonus = Math.max(0, (parSteps - this.steps) * 4);
    const timeBonus = Math.max(0, Math.round(900 - this.elapsed * 3));
    const oilBonus = Math.round(this.oil * 4);
    const mapBonus = this.exploredPercent() * 6;
    const total = this.score + stepBonus + timeBonus + oilBonus + mapBonus;
    const ratio = this.maze.optimalSteps / Math.max(1, this.steps);
    const stars = ratio > 0.72 && this.gemsTaken >= this.maze.gems.length - 1 ? 3
      : ratio > 0.5 ? 2 : 1;
    return {
      base: this.score, stepBonus, timeBonus, oilBonus, mapBonus, total, stars,
      time: this.elapsed, steps: this.steps, parSteps,
      gems: this.gemsTaken, gemsTotal: this.maze.gems.length,
      explored: this.exploredPercent(),
    };
  }

  // ------------------------------------------------------------- main tick

  /**
   * Advance the run. `dir` is the keyboard direction {x, y} (either may be 0);
   * with no keys held, an active click route takes over.
   */
  update(dt, dir) {
    this.particles.update(dt);
    if (this.status !== 'playing') return;
    this.elapsed += dt;
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);

    // Lantern oil always burns; darkness is the price of every wrong turn.
    this.oil = Math.max(0, this.oil - this.config.oilDrain * dt);
    if (this.oil < 25 && !this.lowOilWarned) {
      this.lowOilWarned = true;
      this.sound('lowOil');
      this.message('Lantern oil is low — your light is shrinking. Find an orange flask!');
    }

    if (dir.x !== 0 || dir.y !== 0) {
      this.cancelClickPath();
      this.movePlayer(dir.x, dir.y, dt);
    } else if (!this.followClickPath(dt)) {
      this.player.moving = false;
    }

    const tile = this.playerTile();
    if (tile.x !== this.lastTile.x || tile.y !== this.lastTile.y) {
      this.steps++;
      this.lastTile = tile;
      if (this.elapsed - this.stepSoundAt > 0.22) {
        this.stepSoundAt = this.elapsed;
        this.sound('step');
      }
    }
    if (this.player.moving && this.elapsed - this.trailAt > 0.09) {
      this.trailAt = this.elapsed;
      this.particles.trail(this.player.x, this.player.y, '#fbbf24');
    }
    // Ambient embers from the lantern and shimmer at the exit.
    if (Math.random() < dt * 7) this.particles.mote(this.player.x, this.player.y, '#ffd166');
    if (Math.random() < dt * 5) {
      this.particles.mote(this.maze.exit.x + 0.5, this.maze.exit.y + 0.5, '#4ade80');
    }

    this.revealAround(this.player.x, this.player.y, this.lanternRadius() + 0.8);
    this.checkGate();
    this.checkPickups();
    this.checkTraps(dt);
    this.checkPortals();
    this.updateSentries(dt);
    this.checkExit();
  }
}
