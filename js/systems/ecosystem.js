import { SpatialGrid } from '../core/spatialGrid.js';
import { Organism } from '../organisms/organism.js';
import { clamp, TAU } from '../core/math.js';

export class EcosystemSystem {
  constructor(cfg) {
    this.cfg = cfg;
    this.foodGrid = new SpatialGrid(cfg.foodGridCell || 180);
    this.foodTimer = 0;
    this.stats = { eaten: 0, births: 0, deaths: 0 };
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
    if (changedPopulation) population.grid.rebuild(entities);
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
    });
  }
}
