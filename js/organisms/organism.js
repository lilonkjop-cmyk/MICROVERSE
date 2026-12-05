import { clamp, TAU, angleDelta } from '../core/math.js';
import { mulberry32 } from '../core/rng.js';

/**
 * Базовое тело микромира.
 *
 * Организм не знает, кто им управляет — моторика или позже ИИ.
 * На этом этапе у него только движения, но интерфейс уже тот, который
 * понадобится системе восприятия: позиция, скорость, радиус, вид, возраст.
 */
export class Organism {
  constructor({ species, x, y, rng }) {
    this.species = species;

    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;

    this.radius = species.radius * (1 + (rng() * 2 - 1) * (species.radiusVar || 0));
    this.maxSpeed = species.speed * (0.85 + rng() * 0.35);

    this.heading = rng() * TAU;
    this.targetHeading = this.heading;
    this.angle = this.heading;

    this.age = 0;
    this.phase = rng() * TAU;
    this.wanderSpeed = 0.6 + rng() * 0.9;
    this.fade = 0;
    this.mode = 'run';
    this.timer = 0;

    // Глубина в толще воды: ближние крупнее и контрастнее, дальние тусклее.
    // Дёшево заменяет дорогое размытие и сразу даёт объём сцене.
    this.depth = 0.3 + rng() * 0.7;

    // Свой поток случайности: поведение не зависит от порядка обновления.
    this.rand = mulberry32(Math.floor(rng() * 0xffffffff));
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  update(dt, world) {
    this.age += dt;
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt * 2.4);

    const motor = this.species.motor;
    if (motor === 'tumble') this._tumble(dt);
    else if (motor === 'spiral') this._spiral(dt);
    else this._drift(dt);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    world.contain(this, dt);
    this.x = clamp(this.x, 4, world.width - 4);
    this.y = clamp(this.y, 4, world.height - 4);

    // Тело разворачивается туда, куда реально плывёт.
    const sp = this.speed;
    if (sp > 0.6) {
      const target = Math.atan2(this.vy, this.vx);
      this.angle += angleDelta(this.angle, target) * (1 - Math.exp(-7 * dt));
    }
  }

  /** Пассивный дрейф: мелкие клетки почти не плавают, их носит вода. */
  _drift(dt) {
    const m = this.species.motion;
    const a = this.heading + Math.sin(this.age * this.wanderSpeed + this.phase) * 1.7;
    this.vx += Math.cos(a) * m.accel * dt + (this.rand() - 0.5) * m.jitter * dt;
    this.vy += Math.sin(a) * m.accel * dt + (this.rand() - 0.5) * m.jitter * dt;

    const k = 1 - Math.exp(-m.drag * dt);
    this.vx -= this.vx * k;
    this.vy -= this.vy * k;

    const sp = this.speed;
    if (sp > this.maxSpeed) {
      const s = this.maxSpeed / sp;
      this.vx *= s;
      this.vy *= s;
    }
  }

  /** Run-and-tumble: прямой заплыв, затем кувырок и новое направление. */
  _tumble(dt) {
    const m = this.species.motion;
    this.timer -= dt;

    if (this.mode === 'run') {
      if (this.timer <= 0) {
        this.mode = 'tumble';
        this.timer = m.tumble[0] + this.rand() * (m.tumble[1] - m.tumble[0]);
        // Кувырок редко разворачивает ровно назад — так путь выглядит естественнее.
        this.targetHeading = this.heading + (this.rand() - 0.5) * 2.4;
        this.speedMul = 0.7 + this.rand() * 0.6;
      }
    } else if (this.timer <= 0) {
      this.mode = 'run';
      this.timer = m.run[0] + this.rand() * (m.run[1] - m.run[0]);
      this.targetHeading = this.heading + (this.rand() - 0.5) * 1.6;
      this.speedMul = 0.85 + this.rand() * 0.5;
    }

    const turn = m.turnRate * (this.mode === 'run' ? 1 : 2.6);
    this.heading += angleDelta(this.heading, this.targetHeading) * (1 - Math.exp(-turn * dt));

    const sway = Math.sin(this.age * m.sway * 3.1 + this.phase) * 0.22;
    const dir = this.heading + sway;
    const targetSpeed = this.maxSpeed * (this.mode === 'run' ? 1 : 0.12);
    const tvx = Math.cos(dir) * targetSpeed;
    const tvy = Math.sin(dir) * targetSpeed;

    const k = 1 - Math.exp(-9 * dt);
    this.vx += (tvx - this.vx) * k;
    this.vy += (tvy - this.vy) * k;
  }

  /** Винтовое движение: курс медленно гуляет, тело идёт змейкой. */
  _spiral(dt) {
    const m = this.species.motion;
    this.heading += Math.sin(this.age * 0.5 + this.phase) * m.turnRate * dt;

    const wave = Math.sin(this.age * m.wave + this.phase) * m.waveAmp;
    const dir = this.heading + wave * 0.32;
    this.vx = Math.cos(dir) * this.maxSpeed;
    this.vy = Math.sin(dir) * this.maxSpeed;
  }
}
