import { SpatialGrid } from '../core/spatialGrid.js';
import { clamp } from '../core/math.js';

/**
 * Захват и переваривание пищи игроком.
 * Ищет только добычу в локальном радиусе игрока; органическая взвесь
 * индексируется отдельной сеткой и не перебирается каждый кадр.
 */
export class FeedingSystem {
  constructor(cfg) {
    this.cfg = cfg;
    this.debrisGrid = new SpatialGrid(cfg.debrisGridCell || 180);
    this.debrisTimer = 0;
    this.target = null;
    this.progress = 0;
    this.digesting = 0;
    this.digestDuration = cfg.digestDuration || 1.2;
    this.pendingReward = null;
  }

  /** Прерывает незавершённый захват; пищеварение уже проглоченной пищи не отменяется. */
  interrupt(player) {
    if (this.digesting > 0 || !this.target) return false;
    this.target = null;
    this.progress = 0;
    this._clear(player);
    return true;
  }

  update(dt, player, population, world, active) {
    this.debrisTimer -= dt;
    if (this.debrisTimer <= 0) {
      this.debrisGrid.rebuild(world.debris);
      this.debrisTimer = 0.55;
    }

    if (this.digesting > 0) {
      this.digesting = Math.max(0, this.digesting - dt);
      player.capture.digestProgress = 1 - this.digesting / this.digestDuration;
      if (this.digesting === 0) {
        if (this.pendingReward) player.nourish(this.pendingReward.energy, this.pendingReward.mass);
        this.pendingReward = null;
        this._clear(player);
      } else return;
    }

    if (!active || player.energy <= 0.5) {
      this.progress = Math.max(0, this.progress - dt * 1.4);
      player.capture.progress = this.progress;
      if (this.progress === 0) this._clear(player);
      return;
    }

    if (!this.target || !this._stillValid(this.target, player, population, world)) {
      this.target = this._findTarget(player, population, world);
      this.progress = 0;
    }
    if (!this.target) {
      this._clear(player);
      return;
    }

    const dx = this.target.ref.x - player.x;
    const dy = this.target.ref.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.cfg.reach + player.radius * 0.45) {
      this.progress = Math.max(0, this.progress - dt * 1.8);
      if (this.progress === 0) {
        this.target = null;
        this._clear(player);
      } else {
        this._setVisual(player, this.target, this.progress);
      }
      return;
    }

    const ratio = this.target.radius / Math.max(1, player.radius);
    const duration = ratio > this.cfg.normalPreyRatio ? this.cfg.largeCaptureTime : this.cfg.captureTime;
    this.progress = clamp(this.progress + dt / duration, 0, 1);
    this._setVisual(player, this.target, this.progress);

    if (this.progress >= 1) {
      this._consume(this.target, player, population, world);
      this.target = null;
      this.progress = 0;
      this.digesting = this.digestDuration;
    }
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
  }

  _clear(player) {
    player.capture.active = false;
    player.capture.progress = 0;
    player.capture.target = null;
    player.capture.food = null;
    player.capture.digestProgress = 0;
  }

  _consume(target, player, population, world) {
    const radius = target.radius;
    let energy = 3;
    let mass = 1;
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
    player.capture.target = { x: target.ref.x, y: target.ref.y };
    player.capture.food = { radius, color: `rgba(${palette.join(',')},0.88)` };
    player.capture.progress = 1;
    player.capture.digestProgress = 0;
    player.capture.active = true;
    this.pendingReward = { energy, mass };
  }
}
