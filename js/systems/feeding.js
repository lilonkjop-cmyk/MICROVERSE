import { SpatialGrid } from '../core/spatialGrid.js';
import { clamp } from '../core/math.js';

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Захват и переваривание пищи игроком.
 *
 * Захват теперь выглядит как обволакивание: клетка вытягивает отросток к добыче
 * (первые ~30% прогресса), затем втягивает добычу внутрь, где она попадает
 * в пищеварительную вакуоль и растворяется. Пока добыча удерживается,
 * она помечена `captured` — столкновения её игнорируют.
 */
export class FeedingSystem {
  constructor(cfg) {
    this.cfg = cfg;
    this.debrisGrid = new SpatialGrid(cfg.debrisGridCell || 180);
    this.debrisTimer = 0;
    this.target = null;
    this.hold = null;
    this.progress = 0;
    this.digesting = 0;
    this.digestDuration = cfg.digestDuration || 1.2;
    this.pendingReward = null;
    this.message = '';
    this.messageTimer = 0;
    this.rangeNoticeTarget = null;
    this.energyNotice = false;
  }

  _notify(message, duration = 2.8) {
    this.message = message;
    this.messageTimer = duration;
  }

  /** Выбирает только организм/остаток, по которому пользователь нажал. */
  selectTargetAt(x, y, player, population, world) {
    let picked = null;
    let pickedDistance = Infinity;
    const consider = (item, kind) => {
      if (!item || (item.fade !== undefined && item.fade < 0.75)) return;
      const radius = item.radius || item.r || 0;
      if (!(radius > 0)) return;
      const distance = Math.hypot(item.x - x, item.y - y);
      const hitRadius = Math.max(18, Math.min(58, radius + 10));
      if (distance > hitRadius || distance >= pickedDistance) return;
      picked = { kind, ref: item, radius };
      pickedDistance = distance;
    };
    population.grid.queryCircle(x, y, 70, item => consider(item, 'organism'));
    this.debrisGrid.rebuild(world.debris);
    this.debrisGrid.queryCircle(x, y, 70, item => consider(item, 'debris'));
    if (!picked) {
      this.interrupt(player);
      this._notify('Нажми прямо на организм или органический остаток');
      return false;
    }
    if (picked.radius > player.radius * this.cfg.maxPreyRatio) {
      this.interrupt(player);
      this._notify('Эта добыча пока слишком крупная');
      return false;
    }
    const reach = this.cfg.reach + player.radius * 0.45;
    if (Math.hypot(picked.ref.x - player.x, picked.ref.y - player.y) > reach) {
      this.interrupt(player);
      this._notify('Подплыви ближе, чтобы захватить выбранную цель');
      return false;
    }
    if (this.target?.ref !== picked.ref) {
      this._release(player);
      this.target = picked;
      this.progress = 0;
      this.hold = null;
    }
    this.rangeNoticeTarget = null;
    this.energyNotice = false;
    this._notify('Цель выбрана · удерживайся рядом для поглощения', 2.4);
    return true;
  }

  /** Прерывает незавершённый захват; пищеварение уже проглоченной пищи не отменяется. */
  interrupt(player) {
    if (this.digesting > 0 || !this.target) return false;
    this._release(player);
    this.target = null;
    this.progress = 0;
    this._notify('Захват прерван');
    this._clear(player);
    return true;
  }

  update(dt, player, population, world, active) {
    this.messageTimer = Math.max(0, this.messageTimer - dt);
    if (this.messageTimer === 0) this.message = '';
    this.debrisTimer -= dt;
    if (this.debrisTimer <= 0) {
      this.debrisGrid.rebuild(world.debris);
      this.debrisTimer = 0.55;
    }

    if (this.digesting > 0) {
      this.digesting = Math.max(0, this.digesting - dt);
      player.capture.digestProgress = 1 - this.digesting / this.digestDuration;
      if (this.digesting === 0) {
        if (this.pendingReward) {
          player.nourish(this.pendingReward.energy, this.pendingReward.mass);
          if (this.onDigested) this.onDigested(this.pendingReward);
        }
        this.pendingReward = null;
        this.message = '';
        this.messageTimer = 0;
        this._clear(player);
      } else return;
    }

    if (!active || player.energy <= 0.5) {
      if (player.energy <= 0.5 && !this.energyNotice) {
        this._notify('Недостаточно энергии для поглощения');
        this.energyNotice = true;
      }
      this._release(player);
      this.progress = Math.max(0, this.progress - dt * 1.4);
      player.capture.progress = this.progress;
      if (this.progress === 0) this._clear(player);
      return;
    }

    if (this.target && !this._stillValid(this.target, player, population, world)) {
      this._release(player);
      this.target = null;
      this.progress = 0;
      this._notify('Выбранная цель больше недоступна');
      this.rangeNoticeTarget = null;
    }
    if (!this.target) {
      this._clear(player);
      return;
    }

    const dx = this.target.ref.x - player.x;
    const dy = this.target.ref.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.cfg.reach + player.radius * 0.45) {
      if (this.rangeNoticeTarget !== this.target.ref) {
        this._notify('Подплыви ближе к выбранной цели');
        this.rangeNoticeTarget = this.target.ref;
      }
      this._release(player);
      this.progress = Math.max(0, this.progress - dt * 1.8);
      if (this.progress === 0) {
        this.target = null;
        this._clear(player);
      } else {
        this._setVisual(player, this.target, this.progress);
      }
      return;
    }

    this.rangeNoticeTarget = null;
    this.energyNotice = false;
    const ratio = this.target.radius / Math.max(1, player.radius);
    const duration = ratio > this.cfg.normalPreyRatio ? this.cfg.largeCaptureTime : this.cfg.captureTime;
    this.progress = clamp(this.progress + dt / duration, 0, 1);
    this._hold(player);
    this._setVisual(player, this.target, this.progress);

    if (this.progress >= 1) {
      this._consume(this.target, player, population, world);
      this.target = null;
      this.progress = 0;
      this.digesting = this.digestDuration;
      this._notify('Пища поглощена · переваривание', this.digestDuration + 0.5);
    }
  }

  /**
   * Удерживает добычу: пока отросток тянется (progress < 0.3) добыча на месте,
   * потом плавно втягивается к точке внутри клетки.
   */
  _hold(player) {
    const ref = this.target.ref;
    if (!this.hold) {
      const dx = ref.x - player.x;
      const dy = ref.y - player.y;
      this.hold = { ang: Math.atan2(dy, dx), d0: Math.max(0.001, Math.hypot(dx, dy)) };
    }
    const e = smooth(0.3, 0.92, this.progress);
    const inner = player.radius * 0.46;
    const d = this.hold.d0 + (inner - this.hold.d0) * e;
    ref.x = player.x + Math.cos(this.hold.ang) * d;
    ref.y = player.y + Math.sin(this.hold.ang) * d;
    if (ref.vx !== undefined) {
      ref.vx = 0;
      ref.vy = 0;
    }
    ref.captured = true;
  }

  /** Отпускает добычу (кнопку отпустили, цель потеряна или клетка слишком далеко). */
  _release(player) {
    if (this.target && this.target.ref) this.target.ref.captured = false;
    this.hold = null;
    player.capture.holding = false;
  }

  _findTarget(player, population, world) {
    let best = null;
    let bestScore = Infinity;
    const maxRadius = player.radius * this.cfg.maxPreyRatio;
    const consider = (item, kind) => {
      if (!item || item.fade !== undefined && item.fade < 0.75) return;
      const radius = item.radius || item.r || 0;
      if (radius <= 0 || radius > maxRadius) return;
      const dx = item.x - player.x;
      const dy = item.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > this.cfg.reach + player.radius * 0.45) return;
      const score = distance + radius * 0.35 - (kind === 'organism' ? 5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { kind, ref: item, radius };
      }
    };
    population.grid.queryCircle(player.x, player.y, this.cfg.reach + player.radius * 0.45, (item) => consider(item, 'organism'));
    this.debrisGrid.queryCircle(player.x, player.y, this.cfg.reach + player.radius * 0.45, (item) => consider(item, 'debris'));
    return best;
  }

  _stillValid(target, player, population, world) {
    const exists = target.kind === 'organism'
      ? population.entities.includes(target.ref)
      : world.debris.includes(target.ref);
    if (!exists) return false;
    const radius = target.kind === 'organism'
      ? target.ref.radius
      : (target.ref.r || target.ref.radius || 0);
    const visible = target.ref.fade === undefined || target.ref.fade >= 0.75;
    return visible && radius > 0 && radius <= player.radius * this.cfg.maxPreyRatio;
  }

  _setVisual(player, target, progress) {
    player.capture.active = true;
    player.capture.progress = progress;
    player.capture.target = target.ref;
    player.capture.targetX = target.ref.x;
    player.capture.targetY = target.ref.y;
    player.capture.targetR = target.radius;
    player.capture.holding = !!this.hold;
  }

  _clear(player) {
    player.capture.active = false;
    player.capture.progress = 0;
    player.capture.target = null;
    player.capture.food = null;
    player.capture.digestProgress = 0;
    player.capture.holding = false;
  }

  _consume(target, player, population, world) {
    const radius = target.radius;
    if (target.kind === 'organism') this.onConsumed?.(target.ref.species.id, target.ref.variant?.id || null);
    let energy = 3;
    let mass = 1;
    const angle = this.hold
      ? this.hold.ang
      : Math.atan2(target.ref.y - player.y, target.ref.x - player.x);
    if (target.kind === 'organism') {
      const rewards = {
        cocci: [5, 2], bacilli: [5, 2], spirilla: [7, 3],
        colonialCocci: [15, 6], filamentous: [12, 5], cyanobacteria: [5, 2],
      };
      [energy, mass] = rewards[target.ref.species.id] || [5, 2];
      const index = population.entities.indexOf(target.ref);
      if (index >= 0) population.entities.splice(index, 1);
      population.grid.rebuild(population.entities);
    } else {
      energy = radius >= 28 ? 5 : 3;
      mass = radius >= 28 ? 2 : 1;
      const index = world.debris.indexOf(target.ref);
      if (index >= 0) world.debris.splice(index, 1);
      this.debrisGrid.rebuild(world.debris);
    }
    const palette = target.kind === 'organism' ? target.ref.species.palette.hull : [224, 202, 150];
    this.hold = null;
    player.capture.holding = false;
    player.capture.angle = angle;
    player.capture.target = { x: target.ref.x, y: target.ref.y };
    player.capture.food = { radius, color: `rgba(${palette.join(',')},0.88)` };
    player.capture.progress = 1;
    player.capture.digestProgress = 0;
    player.capture.active = true;
    energy *= this.cfg.energyMultiplier || 1;
    this.pendingReward = { energy, mass };
  }
}
