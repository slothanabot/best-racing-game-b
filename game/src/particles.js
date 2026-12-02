// Dust puffs, skid marks and landing poofs: the particles that make speed
// readable without sound. One fixed pool, allocated once, reused every frame.

import { makeRng } from './rng.js';

const POOL = 240;

/** A dust puff drifting up and fading out. */
function makePuff() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 0, life: 0, maxLife: 1, shade: 0 };
}

/** A skid mark left on the road: a short dark segment that fades slowly. */
function makeSkid() {
  return { active: false, x: 0, y: 0, angle: 0, life: 0 };
}

export class Particles {
  constructor() {
    this.puffs = Array.from({ length: POOL }, makePuff);
    this.skids = Array.from({ length: 160 }, makeSkid);
    this.rng = makeRng(20261203);
  }

  /** Kick up dust behind a car: more of it in the sand, bigger when drifting. */
  dust(x, y, speed, drifting, offTrack) {
    if (Math.abs(speed) < 60) return;
    const count = offTrack ? 3 : drifting ? 2 : 1;
    for (let n = 0; n < count; n += 1) {
      const puff = this.puffs.find((p) => !p.active);
      if (!puff) return;
      puff.active = true;
      puff.x = x + (this.rng() - 0.5) * 18;
      puff.y = y + (this.rng() - 0.5) * 18;
      puff.vx = (this.rng() - 0.5) * 30;
      puff.vy = -20 - this.rng() * 30;
      puff.size = 8 + this.rng() * (offTrack ? 16 : 10);
      puff.life = 0;
      puff.maxLife = 0.5 + this.rng() * 0.5;
      puff.shade = 0.55 + this.rng() * 0.25;
    }
  }

  /** A landing poof when a car comes down from the riverbed jump. */
  landing(x, y) {
    for (let n = 0; n < 10; n += 1) {
      const puff = this.puffs.find((p) => !p.active);
      if (!puff) return;
      const a = (n / 10) * Math.PI * 2;
      puff.active = true;
      puff.x = x;
      puff.y = y;
      puff.vx = Math.cos(a) * 90;
      puff.vy = Math.sin(a) * 90;
      puff.size = 10 + this.rng() * 10;
      puff.life = 0;
      puff.maxLife = 0.6;
      puff.shade = 0.7;
    }
  }

  /** Lay a skid mark under a drifting car's rear wheel. */
  skid(x, y, angle) {
    const mark = this.skids.find((s) => !s.active);
    if (!mark) return;
    mark.active = true;
    mark.x = x;
    mark.y = y;
    mark.angle = angle;
    mark.life = 0;
  }

  /** Advance every particle one fixed step. */
  step(dt) {
    for (const puff of this.puffs) {
      if (!puff.active) continue;
      puff.life += dt;
      if (puff.life >= puff.maxLife) { puff.active = false; continue; }
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      puff.size += 14 * dt;
    }
    for (const mark of this.skids) {
      if (!mark.active) continue;
      mark.life += dt;
      if (mark.life > 4) mark.active = false;
    }
  }

  /** Draw skids (under the cars) then dust (over the road, under the HUD). */
  drawSkids(ctx) {
    for (const mark of this.skids) {
      if (!mark.active) continue;
      const fade = 1 - mark.life / 4;
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.angle);
      ctx.fillStyle = `rgba(60, 40, 18, ${0.35 * fade})`;
      ctx.fillRect(-14, -2, 28, 4);
      ctx.restore();
    }
  }

  drawDust(ctx) {
    for (const puff of this.puffs) {
      if (!puff.active) continue;
      const t = puff.life / puff.maxLife;
      const alpha = (1 - t) * 0.5 * puff.shade;
      ctx.fillStyle = `rgba(232, 200, 143, ${alpha})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.size * (0.6 + t), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
