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
    this.variant = null;
    const rareRoll = Math.abs(Math.sin(x * 12.9898 + y * 78.233 + species.id.length * 37.719) * 43758.5453) % 1;
    if (rareRoll < 0.018) {
      const palette = {};
      for (const [key, color] of Object.entries(species.palette)) {
        const shift = key === 'core' ? 18 : 10;
        palette[key] = color.map((channel, index) => Math.max(0, Math.min(255, channel + (index === 0 ? shift : index === 1 ? shift * 0.45 : -shift * 0.25))));
      }
      this.variant = { id: `${species.id}:luminous`, name: 'Люминесцентный вариант', speedMul: 1.08, radiusMul: 1.06 };
      this.species = { ...species, palette, visualKey: this.variant.id };
    } else {
      this.species = species;
    }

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

    // Состояние восприятия; решение обновляет OrganismAI с редким тиком.
    this.aiClock = (this.id || 0) * 0.013;
    this.aiState = 'wander';
    this.aiSteering = null;
    this.aiThreat = 0;
    this.hunger = 0.35;
    this.energy = 52 + rng() * 18;
    this.maxEnergy = 100;
    this.reproductionClock = 8 + rng() * 8;
    this.huntClock = rng() * 1.5;
    this.huntTarget = null;
    this.parasiteTarget = null;
    this.attachedHost = null;
    this.parasiteClock = 0;
    if (species.id === 'vorticella') {
      this.anchorX = x;
      this.anchorY = y;
      this.anchorAngle = rng() * TAU;
      this.contractPhase = rng() * TAU;
      this.filterClock = 0.6 + rng() * 1.2;
      this.anchorTension = 0;
    }

    // Глубина в толще воды: ближние крупнее и контрастнее, дальние тусклее.
    // Дёшево заменяет дорогое размытие и сразу даёт объём сцене.
    this.depth = 0.3 + rng() * 0.7;

    // Свой поток случайности: поведение не зависит от порядка обновления.
    this.rand = mulberry32(Math.floor(rng() * 0xffffffff));

    // Крупные структуры: колонии, нити, цепочки.
    this.scale = 0.85 + rng() * 0.3;
    this._buildStructure(rng);
    if (this.variant) { this.radius *= this.variant.radiusMul; this.maxSpeed *= this.variant.speedMul; }
    this._buildColliders();
  }

  /**
   * Физическое тело: набор кругов вдоль оси организма.
   * Один круг — шарик, два — палочка, несколько — нить или цепочка.
   */
  _buildColliders() {
    const species = this.species;
    const morph = species.morph;
    const r = species.radius;
    const cols = [];

    if (morph === 'filament' || morph === 'cyanobacteria') {
      const len = this.segLen * this.segments * this.scale;
      const cr = r * 1.2 * this.scale;
      const spacing = cr * 1.45;
      const count = Math.min(12, Math.max(2, Math.ceil(len / spacing)));
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1) - 0.5;
        cols.push({ x: t * len, r: cr });
      }
    } else if (morph === 'colony') {
      cols.push({ x: 0, r: r * 2.15 * this.scale });
    } else if (species.lengthMul) {
      const len = r * species.lengthMul * this.scale;
      const off = Math.max(0, len - r * 1.2);
      cols.push({ x: -off, r: r * this.scale });
      cols.push({ x: off, r: r * this.scale });
    } else {
      cols.push({ x: 0, r: r * this.scale });
    }

    let broad = 0;
    let area = 0;
    for (const c of cols) {
      broad = Math.max(broad, Math.abs(c.x) + c.r);
      area += Math.PI * c.r * c.r;
    }

    this.colliders = cols;
    this.broadRadius = broad;
    this.mass = area;
  }

  /** Колония — много клеток как одно тело; нить — цепочка сегментов. */
  _buildStructure(rng) {
    const species = this.species;
    const morph = species.morph;

    if (morph === 'colony') {
      const [lo, hi] = species.cells || [6, 12];
      const count = lo + Math.floor(rng() * (hi - lo + 1));
      this.cells = [];
      for (let i = 0; i < count; i++) {
        const a = rng() * TAU;
        // sqrt — чтобы клетки ложились равномерно по площади, а не липли к центру.
        const d = Math.sqrt(rng()) * species.radius * 1.55;
        this.cells.push({
          a,
          d,
          s: 0.75 + rng() * 0.55,
          spin: (rng() - 0.5) * 0.5,
          phase: rng() * TAU,
        });
      }
      this.spin = (rng() - 0.5) * 0.14;
      this.radius = species.radius * 1.9;
      this.maxSpeed = species.speed * 0.6;
    }

    if (morph === 'filament' || morph === 'cyanobacteria') {
      const [lo, hi] = species.segments || [6, 10];
      this.segments = lo + Math.floor(rng() * (hi - lo + 1));
      this.segLen = species.radius * (morph === 'filament' ? 1.7 : 1.7);
      this.swayAmp = species.radius * (morph === 'filament' ? 0.85 : 0.28);
      this.swayPhase = rng() * TAU;
      this.radius = species.radius * 1.15;
    }
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  update(dt, world) {
    this.age += dt;
    if (this.species.id === 'vorticella') {
      this._updateVorticella(dt);
      return;
    }
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt * 2.4);

    const motor = this.species.motor;
    if (motor === 'tumble') this._tumble(dt);
    else if (motor === 'spiral') this._spiral(dt);
    else if (motor === 'glide') this._glide(dt);
    else this._drift(dt);

    this._applyAISteering(dt);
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
    } else if (this.spin) {
      // Медленная колония не «плывёт», но всё равно поворачивается.
      this.angle += this.spin * dt;
    }
  }

  /** Прикреплённая вортицелла вытягивает стебелёк и периодически сжимается. */
  _updateVorticella(dt) {
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt * 2.4);
    this.age += 0;
    const threat = this.aiState === 'flee' && this.aiThreat > 0.28;
    const pulse = 0.5 + 0.5 * Math.sin(this.age * 2.1 + this.contractPhase);
    const contraction = threat ? 0.72 : 0.9 + pulse * 0.1;
    const sway = Math.sin(this.age * 0.8 + this.contractPhase) * 2.4;
    const dx = Math.cos(this.anchorAngle) * (this.radius * 1.4 * contraction);
    const dy = Math.sin(this.anchorAngle) * (this.radius * 0.55 * contraction);
    this.x = this.anchorX + dx + Math.cos(this.anchorAngle + Math.PI / 2) * sway;
    this.y = this.anchorY + dy + Math.sin(this.anchorAngle + Math.PI / 2) * sway;
    this.vx = this.vy = 0;
    this.angle = this.anchorAngle;
  }

  /** Мягко корректирует курс, не ломая характерную моторику вида. */
  _applyAISteering(dt) {
    const steer = this.aiSteering;
    if (!steer) return;
    const speed = this.speed;
    if (speed < 0.15) return;
    const current = Math.atan2(this.vy, this.vx);
    const desired = Math.atan2(steer.y, steer.x);
    const turnRate = steer.urgency > 0.8 ? 2.8 : 1.25;
    const next = current + angleDelta(current, desired) * (1 - Math.exp(-turnRate * dt));
    const blend = (steer.urgency > 0.8 ? 0.92 : 0.78) * (steer.strength ?? 1);
    const targetSpeed = Math.min(this.maxSpeed, speed);
    this.vx = Math.cos(next) * targetSpeed * blend + this.vx * (1 - blend);
    this.vy = Math.sin(next) * targetSpeed * blend + this.vy * (1 - blend);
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

  /** Медленное скольжение: нити и цепочки почти не плывут, а дрейфуют. */
  _glide(dt) {
    const m = this.species.motion;
    this.heading += Math.sin(this.age * m.wander + this.phase) * m.turn * dt;
    const target = this.maxSpeed * (0.65 + 0.35 * Math.sin(this.age * 0.35 + this.phase));
    this.vx = Math.cos(this.heading) * target;
    this.vy = Math.sin(this.heading) * target;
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
