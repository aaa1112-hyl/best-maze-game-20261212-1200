// particles.js — lantern sparks, pickup bursts and exit motes, in tile coordinates
// so the renderer can scale them with the maze. Purely decorative; capped for speed.

const MAX_PARTICLES = 420;

export class ParticleField {
  constructor() {
    this.particles = [];
  }

  clear() {
    this.particles.length = 0;
  }

  /** A radial burst at tile-space point (x, y). */
  burst(x, y, color, count = 18, speed = 2.4, life = 0.7, size = 0.055) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) return;
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 0.6,
        age: 0,
        life: life * (0.6 + Math.random() * 0.8),
        color,
        size: size * (0.7 + Math.random() * 0.8),
        gravity: 1.6,
      });
    }
  }

  /** One slow rising mote (lantern embers, exit shimmer). */
  mote(x, y, color, size = 0.04) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 0.5,
      y: y + (Math.random() - 0.5) * 0.5,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.35 - Math.random() * 0.4,
      age: 0,
      life: 1.1 + Math.random() * 0.9,
      color,
      size,
      gravity: -0.12,
    });
  }

  /** A fading trail puff behind the player. */
  trail(x, y, color) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({
      x, y, vx: 0, vy: -0.15, age: 0, life: 0.45,
      color, size: 0.09, gravity: 0,
    });
  }

  update(dt) {
    const list = this.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) {
        list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - 1.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /** Draw with a tile→pixel transform supplied by the renderer. */
  draw(ctx, toPx, tileSize) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const fade = 1 - p.age / p.life;
      const { x, y } = toPx(p.x, p.y);
      ctx.globalAlpha = fade * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, p.size * tileSize * fade), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
