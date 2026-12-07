import { SpatialGrid } from '../core/spatialGrid.js';
import { angleDelta, clamp } from '../core/math.js';

/**
 * Лёгкое восприятие и Utility AI для текущих бактериальных форм.
 * Решения принимаются не каждый кадр: организмы получают свой сдвиг фазы,
 * чтобы не запускать массовое сканирование соседей одновременно.
 *
 * На этом этапе ИИ умеет замечать более крупные тела, детрит и органические
 * микрозоны. Он выбирает направление, но не ест и не наносит урон — это
 * отдельные будущие системы питания и экосистемы.
 */
export class OrganismAI {
  constructor(cfg = {}) {
    this.cfg = cfg;
    this.foodGrid = new SpatialGrid(cfg.foodGridCell || 180);
    this.foodTimer = 0;
    this.decisions = 0;
    this.perceptionChecks = 0;
  }

  update(dt, population, player, world) {
    this.foodTimer -= dt;
    if (this.foodTimer <= 0) {
      this.foodGrid.rebuild(world.debris);
      this.foodTimer = this.cfg.foodGridRefresh || 0.75;
    }

    const entities = population.entities;
    for (let i = 0; i < entities.length; i++) {
      const organism = entities[i];
      organism.aiClock = (organism.aiClock || 0) - dt;
      if (organism.aiClock > 0) continue;
      const thinkScale = organism.species.behavior?.think ?? 1;
      const dx = organism.x - player.x;
      const dy = organism.y - player.y;
      const activeRadius = this.cfg.activeThinkRadius || 520;
      const distant = dx * dx + dy * dy > activeRadius * activeRadius;
      const lodScale = distant ? (this.cfg.distantThinkScale || 2.5) : 1;
      organism.aiClock = (this.cfg.thinkInterval || 0.24) * thinkScale * lodScale * (0.75 + (organism.id % 7) * 0.07);
      this._decide(organism, population.grid, player, world);
    }
  }

  _decide(self, grid, player, world) {
    const cfg = this.cfg;
    const radius = cfg.senseRadius || 150;
    const r2 = radius * radius;
    let huntTarget = null;
    let huntDistance = radius;
    let parasiteTarget = null;
    let parasiteDistance = radius;
    let threatX = 0;
    let threatY = 0;
    let threatScore = 0;
    let crowdX = 0;
    let crowdY = 0;
    let crowdCount = 0;
    let groupX = 0;
    let groupY = 0;
    let groupCount = 0;

    grid.queryCircle(self.x, self.y, radius, (other) => {
      if (other === self) return;
      this.perceptionChecks++;
      const dx = other.x - self.x;
      const dy = other.y - self.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 1 || d2 > r2) return;
      const d = Math.sqrt(d2);
      if (d < radius * 0.42) {
        crowdX -= dx / d * (1 - d / (radius * 0.42));
        crowdY -= dy / d * (1 - d / (radius * 0.42));
        crowdCount++;
      }

      if (other.species.id === self.species.id && d < radius * 0.72) {
        groupX += dx / d;
        groupY += dy / d;
        groupCount++;
      }

      const sizeRatio = (other.radius || 1) / Math.max(1, self.radius);
      const diet = self.species.diet;
      if (diet && diet.includes(other.species.id) && sizeRatio <= (self.species.preySizeRatio || 0.82) && d < huntDistance) {
        huntTarget = other;
        huntDistance = d;
      }
      if (self.species.role === 'parasite' && sizeRatio >= 1.5 && sizeRatio <= 5.5 && d < parasiteDistance) {
        parasiteTarget = other;
        parasiteDistance = d;
      }
      const isSuitableHost = self.species.role === 'parasite' && sizeRatio >= 1.5 && sizeRatio <= 5.5;
      if (!isSuitableHost && sizeRatio > (cfg.threatSizeRatio || 1.85)) {
        const strength = clamp((sizeRatio - 1.4) / 2.8, 0.15, 1) * (1 - d / radius);
        threatX -= dx / d * strength;
        threatY -= dy / d * strength;
        threatScore += strength;
      }
    });

    // Игрок — крупное потенциально опасное тело. Его близость вызывает
    // осторожное расхождение, но не превращает всех бактерий в паникёров.
    const px = player.x - self.x;
    const py = player.y - self.y;
    const pd = Math.hypot(px, py);
    if (pd > 1 && pd < radius * 0.82 && player.radius > self.radius * 1.8) {
      const strength = (1 - pd / (radius * 0.82)) * 0.9;
      threatX -= px / pd * strength;
      threatY -= py / pd * strength;
      threatScore += strength;
    }

    let food = null;
    let foodDistance = radius;
    this.foodGrid.queryCircle(self.x, self.y, radius, (item, distance) => {
      this.perceptionChecks++;
      if (item.r < (cfg.minFoodRadius || 7)) return;
      if (distance < foodDistance) {
        food = item;
        foodDistance = distance;
      }
    });

    const zone = world.zoneAt(self.x, self.y);
    const profile = self.species.behavior || {};
    const hunger = self.hunger = clamp(self.hunger ?? 0.35, 0.1, 1);
    const safetyUtility = clamp(threatScore * (profile.threat ?? 1), 0, 1.4);
    const foodUtility = food ? hunger * (1 - foodDistance / radius) * (profile.forage ?? 1) : 0;
    const zoneWeight = zone
      ? (profile.zones?.[zone.type.id] ?? (['organic', 'colony', 'biofilm'].includes(zone.type.id) ? 0.7 : 0.25))
      : 0;
    const zoneUtility = zone ? zone.influence * hunger * 0.42 * (profile.zone ?? 1) * zoneWeight : 0;
    const groupLength = Math.hypot(groupX, groupY);
    const groupUtility = groupCount > 0
      ? Math.min(1, groupLength / groupCount) * (profile.group ?? 0)
      : 0;

    // Utility AI: выбираем действие по наибольшей полезности, а не по
    // случайной ветке. При равенстве остаётся естественное блуждание.
    const fleeUtility = safetyUtility * 1.35;
    const forageUtility = Math.max(foodUtility, zoneUtility);
    const crowdUtility = crowdCount > 0 ? Math.hypot(crowdX, crowdY) * (profile.crowd ?? 1) : 0;
    let state = 'wander';
    let vx = 0;
    let vy = 0;

    self.huntTarget = huntTarget;
    self.parasiteTarget = parasiteTarget;
    const parasiteUtility = parasiteTarget ? (profile.parasite ?? 0) * (1 - parasiteDistance / radius) : 0;
    const huntUtility = huntTarget
      ? (profile.hunt ?? 0) * (1 - huntDistance / radius) * (0.55 + hunger * 0.45)
      : 0;
    const strongestIntent = Math.max(forageUtility, huntUtility, parasiteUtility);
    const fleeThreshold = self.species.role === 'parasite' ? 0.82 : 1.15;

    if (fleeUtility > 0.16 && fleeUtility > strongestIntent * fleeThreshold) {
      state = 'flee';
      vx = threatX;
      vy = threatY;
    } else if (parasiteTarget && parasiteUtility > 0.08) {
      state = 'parasite';
      vx = parasiteTarget.x - self.x;
      vy = parasiteTarget.y - self.y;
    } else if (huntTarget && huntUtility > 0.07) {
      state = 'hunt';
      vx = huntTarget.x - self.x;
      vy = huntTarget.y - self.y;
    } else if (food && foodUtility > 0.08) {
      state = 'forage';
      vx = food.x - self.x;
      vy = food.y - self.y;
    } else if (zoneUtility > 0.08 && zone) {
      state = 'forage';
      vx = zone.x - self.x;
      vy = zone.y - self.y;
    } else if (groupCount > 0 && groupUtility > 0.08 && groupUtility > forageUtility * 0.72) {
      state = 'group';
      vx = groupX;
      vy = groupY;
    } else if (crowdCount > 0 && crowdUtility > 0.8) {
      state = 'space';
      vx = crowdX * (profile.crowd ?? 1);
      vy = crowdY * (profile.crowd ?? 1);
    }

    const length = Math.hypot(vx, vy);
    self.aiState = state;
    self.aiSteering = length > 0.001
      ? { x: vx / length, y: vy / length, urgency: state === 'flee' ? 1 : 0.55, strength: profile.steering ?? 1 }
      : null;
    self.aiThreat = clamp(threatScore, 0, 1);
    this.decisions++;
  }
}
