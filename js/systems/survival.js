/**
 * Опасности среды и выживание игрока.
 * Параметры микрозон — игровые индексы, не научные измерения.
 */
export const ENVIRONMENT_PROFILES = {
  open: { oxygen: 100, toxin: 0 },
  organic: { oxygen: 78, toxin: 4 },
  colony: { oxygen: 72, toxin: 3 },
  biofilm: { oxygen: 64, toxin: 8 },
  mineral: { oxygen: 88, toxin: 0 },
  deep: { oxygen: 48, toxin: 1 },
};

export class SurvivalSystem {
  constructor(cfg = {}) {
    this.cfg = cfg;
    this.attackClock = 0;
    this.stats = { damage: 0, predatorHits: 0, parasiteHits: 0, starvation: 0, oxygenDamage: 0, toxinDamage: 0 };
  }

  update(dt, player, population, world, feeding = null) {
    if (player.dead) return;
    this.attackClock = Math.max(0, this.attackClock - dt);
    const zone = world.zoneAt(player.x, player.y);
    const profile = ENVIRONMENT_PROFILES[zone?.type?.id || 'open'] || ENVIRONMENT_PROFILES.open;
    const oxygenTarget = profile.oxygen;
    player.oxygen = this._approach(player.oxygen, oxygenTarget, dt * (oxygenTarget < player.oxygen ? 0.7 : 2.4));
    player.toxin = this._approach(player.toxin, profile.toxin, dt * 0.45);

    if (player.energy <= 0.01) {
      this._damage(player, this.cfg.starvationDamage * dt, 'starvation', feeding);
      this.stats.starvation += dt;
    }
    if (player.oxygen < this.cfg.oxygenThreshold) {
      const severity = (this.cfg.oxygenThreshold - player.oxygen) / this.cfg.oxygenThreshold;
      const damage = this.cfg.oxygenDamage * severity * dt;
      this._damage(player, damage, 'oxygenDamage', feeding);
    }
    if (player.toxin > this.cfg.toxinThreshold) {
      const severity = (player.toxin - this.cfg.toxinThreshold) / (100 - this.cfg.toxinThreshold);
      this._damage(player, this.cfg.toxinDamage * severity * dt, 'toxinDamage', feeding);
    }

    // Контактные проверки используют пространственную сетку: дальние тела не сканируются каждый шаг.
    // Запас 64 единицы покрывает радиус паразитов/хищников и небольшое смещение после перестройки сетки.
    const visitNearby = (callback) => {
      if (population.grid?.queryCircle) population.grid.queryCircle(player.x, player.y, player.radius + 64, callback);
      else for (const entity of population.entities) callback(entity);
    };

    // Контакт с паразитом вызывает заражение; после прикрепления он следует за игроком.
    visitNearby((organism) => {
      if (organism.species.role !== 'parasite') return;
      if (organism.attachedHost && organism.attachedHost !== player) return;
      const dx = player.x - organism.x;
      const dy = player.y - organism.y;
      const reach = player.radius + organism.radius + 4;
      if (!organism.playerAttached && !organism.attachedHost && dx * dx + dy * dy <= reach * reach) {
        organism.playerAttached = true;
        organism.parasiteAngle = Math.atan2(organism.y - player.y, organism.x - player.x);
        organism.parasiteClock = 0;
        this._damage(player, this.cfg.parasiteDamage, 'parasiteHits', feeding);
      }
      if (organism.playerAttached) {
        const angle = organism.parasiteAngle || 0;
        const offset = player.radius + organism.radius * 0.55;
        organism.x = player.x + Math.cos(angle) * offset;
        organism.y = player.y + Math.sin(angle) * offset;
        organism.vx = player.vx; organism.vy = player.vy;
        organism.parasiteClock = (organism.parasiteClock || 0) + dt;
        if (organism.parasiteClock >= 0.5) {
          organism.parasiteClock -= 0.5;
          this._damage(player, this.cfg.parasiteDrain, 'parasiteHits', feeding);
          organism.energy = Math.min(organism.maxEnergy, organism.energy + this.cfg.parasiteDrain * 0.8);
        }
      }
    });

    // Только виды с реальной диетой могут атаковать игрока; крупная клетка не является лёгкой добычей.
    if (this.attackClock <= 0) {
      let attacked = false;
      visitNearby((hunter) => {
        if (attacked || !hunter.species.diet || hunter.radius < player.radius * this.cfg.predatorSizeRatio) return;
        const reach = hunter.radius + player.radius * 0.72;
        const dx = hunter.x - player.x, dy = hunter.y - player.y;
        if (dx * dx + dy * dy > reach * reach) continue;
        this._damage(player, this.cfg.predatorDamage, 'predatorHits', feeding);
        this.attackClock = this.cfg.attackCooldown;
        attacked = true;
      });
    }
    if (player.health <= 0) {
      player.health = 0;
      player.dead = true;
      if (feeding) feeding.interrupt(player);
    }
  }

  _damage(player, amount, stat, feeding = null) {
    if (!(amount > 0) || player.dead) return;
    const defense = stat === 'predatorHits' ? 1 / Math.sqrt(player.evolution?.collisionMass || 1) : 1;
    const applied = amount * defense;
    player.health = Math.max(0, player.health - applied);
    this.stats.damage += applied;
    if (stat) this.stats[stat] += applied;
    // Любой фактически полученный урон срывает незавершённый захват.
    // Уже проглоченная добыча (digesting) остаётся в процессе переваривания.
    if (applied > 0 && feeding?.progress > 0) feeding.interrupt(player);
  }

  _approach(value, target, amount) {
    return value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
  }
}
