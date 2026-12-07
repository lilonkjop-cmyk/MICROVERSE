import { CONFIG } from '../config.js';
import { makeRng } from '../core/rng.js';
import { TAU, clamp } from '../core/math.js';

/**
 * Микрозоны первой версии. Пока они влияют только на цвет и настроение фона,
 * но структура готова к тому, чтобы позже привязать к ним питательность,
 * кислород, течения и популяции.
 */
export const ZONE_TYPES = [
  { id: 'organic', name: 'Органическое скопление', tint: [104, 206, 148], strength: 0.34 },
  { id: 'open', name: 'Открытая вода', tint: [86, 148, 190], strength: 0.16 },
  { id: 'colony', name: 'Бактериальная колония', tint: [150, 214, 128], strength: 0.30 },
  { id: 'biofilm', name: 'Органический налёт', tint: [176, 150, 96], strength: 0.26 },
  { id: 'mineral', name: 'Минеральный участок', tint: [120, 138, 170], strength: 0.20 },
  { id: 'deep', name: 'Глубокий участок', tint: [64, 92, 150], strength: 0.30 },
];

/**
 * Мир: размеры, микрозоны, взвесь.
 *
 * Всё создаётся из seed, поэтому одна и та же карта воспроизводима.
 */
export class World {
  constructor(cfg = CONFIG.world) {
    this.width = cfg.width;
    this.height = cfg.height;
    this.margin = cfg.margin;
    this.rng = makeRng(cfg.seed);
    this.time = 0;
    this.particleUpdateInterval = cfg.particleUpdateInterval || 0.05;
    this.particleElapsed = 0;
    this.patches = [];
    this.motes = [];
    this.debris = [];
    this._seedPatches(cfg.patchCount);
    this._seedMotes(cfg.moteCount);
    this._seedDebris(cfg.debrisCount ?? 150);
  }

  get center() {
    return { x: this.width * 0.5, y: this.height * 0.5 };
  }

  _seedPatches(count) {
    const rng = this.rng;
    for (let i = 0; i < count; i++) {
      const type = ZONE_TYPES[rng.int(0, ZONE_TYPES.length - 1)];
      this.patches.push({
        type,
        x: rng.range(this.margin, this.width - this.margin),
        y: rng.range(this.margin, this.height - this.margin),
        r: rng.range(420, 1180),
        strength: type.strength * rng.range(0.7, 1.35),
        nutrients: 0,
        drift: rng.range(0.02, 0.07),
        phase: rng.range(0, TAU),
      });
    }
  }

  _seedMotes(count) {
    const rng = this.rng;
    for (let i = 0; i < count; i++) {
      const depth = rng(); // 0 — далеко и мелко, 1 — близко и крупно
      this.motes.push({
        x: rng.range(0, this.width),
        y: rng.range(0, this.height),
        depth,
        r: 0.8 + depth * depth * 9.0 + rng.range(0, 0.9),
        alpha: 0.16 + (1 - depth) * 0.28 + rng.range(0, 0.1),
        speed: rng.range(3, 16) * (1.15 - depth),
        angle: rng.range(0, TAU),
        wander: rng.range(0.4, 1.4),
        phase: rng.range(0, TAU),
        tint: rng.pick([
          [200, 245, 235],
          [170, 225, 245],
          [225, 240, 200],
          [195, 215, 255],
        ]),
      });
    }
  }

  update(dt) {
    this.time += dt;
    this.particleElapsed += dt;
    if (this.particleElapsed + 1e-9 < this.particleUpdateInterval) return;
    const simDt = this.particleElapsed;
    this.particleElapsed = 0;
    const t = this.time;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      // Медленный дрейф с лёгким блужданием — вода не стоит на месте.
      const a = m.angle + Math.sin(t * m.wander * 0.35 + m.phase) * 0.9;
      m.x += Math.cos(a) * m.speed * simDt;
      m.y += Math.sin(a) * m.speed * simDt;
      if (m.x < -40) m.x = this.width + 40;
      if (m.x > this.width + 40) m.x = -40;
      if (m.y < -40) m.y = this.height + 40;
      if (m.y > this.height + 40) m.y = -40;
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      if (d.decay !== undefined) {
        d.decay -= simDt;
        if (d.decay <= 0) {
          if (d.remains) {
            const patch = this.zoneAt(d.x, d.y);
            if (patch && patch.patch) patch.patch.nutrients = (patch.patch.nutrients || 0) + (d.nutrientValue || 16);
            else this.nutrientPool = (this.nutrientPool || 0) + (d.nutrientValue || 16);
          }
          this.debris.splice(i, 1);
          continue;
        }
        d.alpha = (d.baseAlpha ?? d.alpha) * Math.min(1, d.decay / 8);
      }
      d.rot += d.spin * simDt;
      const a = d.angle + Math.sin(t * d.wander * 0.3 + d.phase) * 1.1;
      d.x += Math.cos(a) * d.speed * simDt;
      d.y += Math.sin(a) * d.speed * simDt;
      if (d.x < -80) d.x = this.width + 80;
      if (d.x > this.width + 80) d.x = -80;
      if (d.y < -80) d.y = this.height + 80;
      if (d.y > this.height + 80) d.y = -80;
    }
  }

  _seedDebris(count) {
    const rng = this.rng;
    for (let i = 0; i < count; i++) {
      // Часть обломков — крупные хлопья органики, часть — мелкая взвесь.
      const big = rng.chance(0.22);

      // Органика скапливается в микрозонах, а не размазана равномерно.
      let x;
      let y;
      if (rng.chance(0.58) && this.patches.length) {
        const p = rng.pick(this.patches);
        const a = rng.range(0, TAU);
        const d = Math.sqrt(rng()) * p.r * 0.85;
        x = p.x + Math.cos(a) * d;
        y = p.y + Math.sin(a) * d;
      } else {
        x = rng.range(0, this.width);
        y = rng.range(0, this.height);
      }

      this.debris.push({
        x,
        y,
        r: big ? rng.range(28, 62) : rng.range(6, 24),
        rot: rng.range(0, TAU),
        spin: rng.range(-0.09, 0.09),
        variant: rng.int(0, 7),
        alpha: big ? rng.range(0.16, 0.34) : rng.range(0.2, 0.55),
        speed: big ? rng.range(0.6, 2.2) : rng.range(1.6, 6),
        angle: rng.range(0, TAU),
        wander: rng.range(0.3, 1.1),
        phase: rng.range(0, TAU),
      });
    }
  }

  /** Микрозона в точке — понадобится питанию, ИИ и журналу. */
  zoneAt(x, y) {
    let best = null;
    let bestScore = 0;
    for (const p of this.patches) {
      const d = Math.hypot(p.x - x, p.y - y);
      const score = clamp(1 - d / p.r, 0, 1) * p.strength;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best ? { ...best, patch: best, influence: bestScore } : null;
  }

  /** Мягкие границы: организм не может выплыть за пределы карты. */
  contain(entity, dt) {
    const m = this.margin;
    const k = 3.4;
    if (entity.x < m) entity.vx += (m - entity.x) * k * dt;
    if (entity.x > this.width - m) entity.vx -= (entity.x - (this.width - m)) * k * dt;
    if (entity.y < m) entity.vy += (m - entity.y) * k * dt;
    if (entity.y > this.height - m) entity.vy -= (entity.y - (this.height - m)) * k * dt;
  }
}
