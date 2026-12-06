import { SpatialGrid } from '../core/spatialGrid.js';
import { Organism } from '../organisms/organism.js';
import { clamp, TAU } from '../core/math.js';

export class EcosystemSystem {
  constructor(cfg) {
    this.cfg = cfg;
    this.foodGrid = new SpatialGrid(cfg.foodGridCell || 180);
    this.foodTimer = 0;
    this.stats = { eaten: 0, births: 0, deaths: 0, hunts: 0, decomposed: 0 };
  }

  update(dt, population, world) {
    this.foodTimer -= dt;
    if (this.foodTimer <= 0) {
      this.foodGrid.rebuild(world.debris);
      this.foodTimer = this.cfg.foodGridRefresh;
    }
    const entities = population.entities;
    let changedPopulation = false;
    for (let i = entities.length - 1; i >= 0; i--) {
      const organism = entities[i];
      organism.energy = Math.max(0, organism.energy - this.cfg.metabolism * dt);
      organism.hunger = clamp(1 - organism.energy / organism.maxEnergy, 0.1, 1);
      organism.reproductionClock -= dt;
      if (organism.energy <= 0 || organism.age >= this.cfg.maxAge) {
        this._leaveRemains(organism, world);
        entities.splice(i, 1);
        this.stats.deaths++;
        changedPopulation = true;
        continue;
      }
      if (organism.aiState === 'forage') this._feed(organism, world);
      if (organism.energy >= this.cfg.reproductionEnergy &&
          organism.age >= this.cfg.minimumReproductionAge &&
          organism.reproductionClock <= 0 &&
          entities.length < this.cfg.maxPopulation) {
        this._reproduce(organism, population);
        changedPopulation = true;
      }
    }
    this._parasitize(dt, population);
    if (this._hunt(dt, population, world)) changedPopulation = true;
    if (changedPopulation) population.grid.rebuild(entities);
  }

  _parasitize(dt, population) {
    const entities = population.entities;
    for (const parasite of entities) {
      if (parasite.species.role !== 'parasite') continue;
      let host = parasite.attachedHost;
      if (host && !entities.includes(host)) {
        parasite.attachedHost = null;
        parasite.parasiteClock = 0;
        host = null;
      }
      if (!host) {
        const target = parasite.parasiteTarget;
        if (!target || !entities.includes(target)) continue;
        const dx = target.x - parasite.x;
        const dy = target.y - parasite.y;
        const reach = parasite.radius + target.radius + 5;
        if (dx * dx + dy * dy > reach * reach) continue;
        parasite.attachedHost = target;
        parasite.parasiteClock = 0;
        parasite.parasiteAngle = Math.atan2(parasite.y - target.y, parasite.x - target.x);
        host = target;
      }
      parasite.parasiteClock = (parasite.parasiteClock || 0) + dt;
      const angle = parasite.parasiteAngle || 0;
      const offset = host.radius + parasite.radius * 0.55;
      parasite.x = host.x + Math.cos(angle) * offset;
      parasite.y = host.y + Math.sin(angle) * offset;
      parasite.vx = host.vx;
      parasite.vy = host.vy;
      if (parasite.parasiteClock >= 0.5) {
        const drain = Math.min(host.energy, 2.8);
        host.energy -= drain;
        parasite.energy = Math.min(parasite.maxEnergy, parasite.energy + drain * 0.82);
        parasite.parasiteClock -= 0.5;
      }
    }
  }

  _hunt(dt, population, world) {
    const entities = population.entities;
    let changed = false;
    for (let i = 0; i < entities.length; i++) {
      const hunter = entities[i];
      if (!hunter.species.diet || hunter.energy <= 8) continue;
      hunter.huntClock = Math.max(0, (hunter.huntClock || 0) - dt);
      const target = hunter.huntTarget;
      if (!target || hunter.huntClock > 0 || !entities.includes(target)) continue;
      const dx = target.x - hunter.x;
      const dy = target.y - hunter.y;
      const reach = Math.max(this.cfg.huntRadius || 22, hunter.radius * 0.7) + target.radius * 0.55;
      if (dx * dx + dy * dy > reach * reach) continue;
      if (!hunter.species.diet.includes(target.species.id)) continue;
      if (target.radius > hunter.radius * (hunter.species.preySizeRatio || 0.82)) continue;

      const preyIndex = entities.indexOf(target);
      if (preyIndex < 0) continue;
      entities.splice(preyIndex, 1);
      hunter.energy = Math.min(hunter.maxEnergy, hunter.energy + (this.cfg.huntEnergy || 34));
      hunter.hunger = clamp(1 - hunter.energy / hunter.maxEnergy, 0.1, 1);
      hunter.huntClock = this.cfg.huntCooldown || 1.35;
      hunter.huntTarget = null;
      this.stats.hunts++;
      changed = true;
      population.grid.rebuild(entities);
      // Удалённый объект мог стоять перед текущим индексом.
      if (preyIndex <= i) i--;
    }
    return changed;
  }

  _feed(organism, world) {
    let closest = null;
    let bestDistance = this.cfg.eatRadius;
    this.foodGrid.queryCircle(organism.x, organism.y, this.cfg.eatRadius, (item, distance) => {
      if (item.r < this.cfg.minimumFoodRadius || distance >= bestDistance) return;
      closest = item;
      bestDistance = distance;
    });
    if (!closest) return;
    const index = world.debris.indexOf(closest);
    if (index < 0) return;
    world.debris.splice(index, 1);
    this.foodGrid.rebuild(world.debris);
    organism.energy = Math.min(organism.maxEnergy, organism.energy + this.cfg.foodEnergy);
    organism.hunger = clamp(1 - organism.energy / organism.maxEnergy, 0.1, 1);
    this.stats.eaten++;
  }

  _reproduce(parent, population) {
    const rng = population.rng;
    const angle = rng() * TAU;
    const distance = parent.radius * 2.4 + 8;
    const child = new Organism({
      species: parent.species,
      x: clamp(parent.x + Math.cos(angle) * distance, 30, population.world.width - 30),
      y: clamp(parent.y + Math.sin(angle) * distance, 30, population.world.height - 30),
      rng,
    });
    child.id = ++population.nextId;
    child.fade = 0;
    child.energy = this.cfg.offspringEnergy;
    child.hunger = 1 - child.energy / child.maxEnergy;
    parent.energy -= this.cfg.reproductionCost;
    parent.reproductionClock = this.cfg.reproductionInterval;
    population.entities.push(child);
    this.stats.births++;
  }

  _leaveRemains(organism, world) {
    const rng = organism.rand;
    world.debris.push({
      x: organism.x, y: organism.y,
      r: clamp(organism.radius * 1.35, 5, 34),
      rot: rng() * TAU, spin: (rng() - 0.5) * 0.12,
      variant: 7, alpha: 0.48, baseAlpha: 0.48, speed: 1.2 + rng() * 1.8,
      angle: rng() * TAU, wander: 0.5 + rng() * 0.6,
      phase: rng() * TAU, remains: true, decay: this.cfg.remainsLifetime,
      nutrientValue: this.cfg.remainsNutrient || 16,
    });
  }
}
