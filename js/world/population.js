import { SpatialGrid } from '../core/spatialGrid.js';
import { Organism } from '../organisms/organism.js';
import { speciesForZone } from '../data/species.js';
import { makeRng } from '../core/rng.js';
import { TAU, clamp } from '../core/math.js';

/**
 * Население мира.
 *
 * Жизнь поддерживается вокруг камеры: тела появляются за кромкой экрана и
 * убираются, когда игрок ушёл далеко. Это первый шаг к LOD — мир не обязан
 * держать в памяти все 3000 организмов, которые «где-то есть».
 */
export class Population {
  constructor(world, cfg, seed = 90210) {
    this.world = world;
    this.cfg = cfg;
    this.rng = makeRng(seed);
    this.entities = [];
    this.grid = new SpatialGrid(cfg.gridCell ?? 160);
    this.time = 0;
    this.spawned = 0;
    this.removed = 0;
    this.nextId = 0;
    this.lodUpdates = 0;
    this.fullRateUpdates = 0;
  }

  get count() {
    return this.entities.length;
  }

  update(dt, camera) {
    this.time += dt;

    const view = camera.viewBounds ? camera.viewBounds(180) : null;
    for (let i = 0; i < this.entities.length; i++) {
      const organism = this.entities[i];
      const inActiveView = !view || (organism.x >= view.x && organism.x <= view.x + view.w && organism.y >= view.y && organism.y <= view.y + view.h);
      if (inActiveView) {
        organism._lodElapsed = 0;
        organism.update(dt, this.world);
        this.fullRateUpdates++;
      } else {
        organism._lodElapsed = (organism._lodElapsed || 0) + dt;
        if (organism._lodElapsed >= 1 / 20) {
          const elapsed = organism._lodElapsed;
          organism._lodElapsed = 0;
          organism.update(elapsed, this.world);
          this.lodUpdates++;
        }
      }
    }

    // Убираем тех, кто остался далеко позади.
    const limit = this.cfg.despawnRadius;
    const limit2 = limit * limit;
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      const dx = e.x - camera.x;
      const dy = e.y - camera.y;
      if (dx * dx + dy * dy > limit2) {
        this.entities[i] = this.entities[this.entities.length - 1];
        this.entities.pop();
        this.removed++;
      }
    }

    let budget = this.cfg.spawnPerFrame;
    while (this.entities.length < this.cfg.target && budget-- > 0) {
      if (!this._spawn(camera)) break;
    }

    this.grid.rebuild(this.entities);
  }

  /** Мгновенно заселить мир при старте, чтобы не смотреть на пустую воду. */
  prefill(camera) {
    const guard = this.cfg.target * 3;
    for (let i = 0; i < guard && this.entities.length < this.cfg.target; i++) {
      const organism = this._spawn(camera);
      // При старте мир уже должен быть — без вспышек появления.
      if (organism) organism.fade = 1;
    }
    this.grid.rebuild(this.entities);
  }

  _spawn(camera) {
    const cf = this.cfg;
    const rng = this.rng;
    const world = this.world;

    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = rng() * TAU;
      const dist = cf.spawnInner + rng() * (cf.spawnOuter - cf.spawnInner);
      const x = clamp(camera.x + Math.cos(angle) * dist, 30, world.width - 30);
      const y = clamp(camera.y + Math.sin(angle) * dist, 30, world.height - 30);

      // Не ставим тела друг на друга — иначе получаются не колонии, а кучи.
      if (this.grid.countNear(x, y, 30) > 3) continue;

      const zone = world.zoneAt(x, y);
      const species = speciesForZone(zone ? zone.type.id : 'open', rng);
      const organism = new Organism({ species, x, y, rng });
      organism.id = ++this.nextId;

      this.entities.push(organism);
      // Поддерживаем сетку и во время prefill: иначе первые тела не видят
      // друг друга и могут появиться одной кучей до первого rebuild().
      this.grid.insert(organism);
      this.spawned++;
      return organism;
    }
    return null;
  }

  /** Сколько тел каждого вида — для HUD и диагностики. */
  census() {
    const map = new Map();
    for (const e of this.entities) {
      const id = e.species.id;
      map.set(id, (map.get(id) || 0) + 1);
    }
    return map;
  }
}
