import { CONFIG } from '../config.js';
import { makeRng, harmonicSet, radialField } from '../core/rng.js';
import { TAU, clamp, damp, angleDelta } from '../core/math.js';

/**
 * Игровой организм — амёбоподобная клетка.
 *
 * Физика намеренно «водная»: разгон, вязкое сопротивление, инерция.
 * Форма мембраны — сумма гармоник (органическое дыхание контура) плюс
 * вытягивание псевдоподии по направлению движения.
 */
export class Player {
  constructor({ x = 0, y = 0, radius = CONFIG.player.startRadius, seed = 7 } = {}) {
    this.cfg = CONFIG.player;
    this.rng = makeRng(seed);

    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.vx = 0;
    this.vy = 0;

    this.radius = radius;
    this.baseRadius = radius;
    this.energy = 100;
    this.maxEnergy = 100;
    this.health = 100;
    this.maxHealth = 100;
    this.oxygen = 100;
    this.toxin = 0;
    this.dead = false;
    this.evolution = { speed: 1, accel: 1, boost: 1, metabolism: 1, collisionMass: 1 };
    this.morphology = new Set();
    this.capture = { active: false, progress: 0, target: null, targetX: 0, targetY: 0, targetR: 0, holding: false, phase: 0 };

    this.moveAngle = 0;
    this.moveAmount = 0;
    this.boost = 0;
    this.time = 0;
    this.travel = 0;

    this.harmonics = harmonicSet(this.rng, this.cfg.harmonics);

    this.vacuoles = [];
    for (let i = 0; i < this.cfg.vacuoleCount; i++) {
      this.vacuoles.push({
        angle: this.rng.range(0, TAU),
        orbit: this.rng.range(0.26, 0.66),
        size: this.rng.range(0.12, 0.22),
        speed: this.rng.range(0.18, 0.5) * this.rng.sign(),
        phase: this.rng.range(0, TAU),
        filled: this.rng.range(0, 1),
      });
    }

    this.nucleus = {
      angle: this.rng.range(0, TAU),
      ox: 0,
      oy: 0,
    };

    this.granules = [];
    for (let i = 0; i < this.cfg.granuleCount; i++) {
      this.granules.push({
        angle: this.rng.range(0, TAU),
        dist: Math.sqrt(this.rng()) * 0.84,
        size: this.rng.range(0.55, 1.7),
        alpha: this.rng.range(0.14, 0.42),
        phase: this.rng.range(0, TAU),
        speed: this.rng.range(0.4, 1.5),
      });
    }
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /** Масса — пока просто функция объёма; позже сюда добавятся питательные вещества. */
  get mass() {
    return Math.pow(this.radius / 26, 2.1);
  }

  grow(amount) {
    const nextMass = this.mass + Math.max(0, amount) / 100;
    this.radius = Math.min(this.cfg.maxRadius, this.cfg.startRadius * Math.pow(nextMass, 1 / 2.1));
  }

  nourish(energy, mass) {
    this.energy = Math.min(this.maxEnergy, this.energy + energy);
    this.grow(mass);
    const vacuole = this.vacuoles.reduce((best, item) => item.filled < best.filled ? item : best, this.vacuoles[0]);
    if (vacuole) vacuole.filled = Math.min(1, vacuole.filled + 0.35);
  }

  /** Масштаб скорости от размера: крупной клетке плавать тяжелее. */
  _sizeSpeedMul() {
    return Math.pow(this.cfg.startRadius / this.radius, 0.22);
  }

  update(dt, intent = null) {
    const cfg = this.cfg;
    this.time += dt;
    this.energy = Math.max(0, this.energy - dt * 0.025 * (this.evolution.metabolism || 1));
    this.capture.phase += dt * 5;
    this.px = this.x;
    this.py = this.y;

    const wantsBoost = !!(intent && intent.boost && this.energy > 0.5);
    this.boost = damp(this.boost, wantsBoost ? 1 : 0, cfg.boostLerp, dt);
    if (wantsBoost && this.boost > 0.15) {
      const boostEfficiency = this.evolution.boostEfficiency || 1;
      this.energy = Math.max(0, this.energy - dt * 1.8 / boostEfficiency);
    }

    const amount = intent ? clamp(intent.len, 0, 1) : 0;
    if (amount > 0.02) {
      const target = Math.atan2(intent.y, intent.x);
      this.moveAngle += angleDelta(this.moveAngle, target) * (1 - Math.exp(-9 * dt));
      this.moveAmount = damp(this.moveAmount, amount, 7, dt);
    } else {
      this.moveAmount = damp(this.moveAmount, 0, 3.4, dt);
    }

    const sizeMul = this._sizeSpeedMul();
    const hold = this.capture.holding ? 0.45 : 1;
    const accel = cfg.accel * (this.evolution.accel || 1) * (1 + this.boost * (cfg.boostAccelMul * (this.evolution.boost || 1) - 1)) * sizeMul * hold;
    if (amount > 0.02) {
      this.vx += intent.x * accel * amount * dt;
      this.vy += intent.y * accel * amount * dt;
    }

    // Вязкое сопротивление среды.
    const dragK = 1 - Math.exp(-cfg.drag * dt);
    this.vx -= this.vx * dragK;
    this.vy -= this.vy * dragK;

    const maxSpeed = cfg.baseSpeed * (this.evolution.speed || 1) * sizeMul * (1 + this.boost * (cfg.boostMul * (this.evolution.boost || 1) - 1)) * hold;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > maxSpeed && sp > 0) {
      const k = maxSpeed / sp;
      this.vx *= k;
      this.vy *= k;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.travel += sp * dt;

    // Лёгкое «дыхание» ядра при деформации.
    this.nucleus.ox = damp(this.nucleus.ox, -this.vx * 0.014, 4, dt);
    this.nucleus.oy = damp(this.nucleus.oy, -this.vy * 0.014, 4, dt);
  }

  /**
   * Контур мембраны в локальных координатах (центр в 0,0).
   * Возвращает точки с углом и радиусом — рендер и физика используют одно и то же.
   */
  outline(time = this.time) {
    const cfg = this.cfg;
    const n = cfg.membranePoints;
    const R = this.radius;
    const amount = clamp(this.moveAmount, 0, 1);
    const stretch = 1 + 0.05 * amount + 0.035 * this.boost;
    const squash = 1 / Math.pow(stretch, 0.72);
    const dir = this.moveAngle;
    const cd = Math.cos(dir);
    const sd = Math.sin(dir);
    const pts = new Array(n);

    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const wobble = radialField(this.harmonics, a, time);
      const facing = Math.cos(a - dir);
      const bulge =
        Math.pow(Math.max(0, facing), cfg.pseudopodSharpness) *
        cfg.pseudopodAmount *
        (0.35 + 0.65 * amount) *
        (1 + this.boost * 0.35);
      const pulse = 0.013 * Math.sin(time * 1.7 + a * 2);
      const r = R * (1 + wobble + bulge + pulse);

      // Лёгкое вытягивание вдоль движения (сохранение площади примерно).
      let lx = Math.cos(a) * r;
      let ly = Math.sin(a) * r;
      const along = lx * cd + ly * sd;
      const across = -lx * sd + ly * cd;
      lx = along * stretch * cd - across * squash * sd;
      ly = along * stretch * sd + across * squash * cd;

      pts[i] = { x: lx, y: ly, a, r };
    }
    return pts;
  }

  /** Позиция с интерполяцией между шагами симуляции. */
  interpolated(alpha) {
    return {
      x: this.px + (this.x - this.px) * alpha,
      y: this.py + (this.y - this.py) * alpha,
    };
  }
}
