/**
 * Древо эволюции игрока. Все улучшения меняют реально используемые параметры.
 * Очки начисляются после успешного переваривания пищи.
 */
export const EVOLUTION_BRANCHES = [
  { id: 'movement', name: 'Движение', upgrades: [
    { id: 'move_speed', name: 'Подвижная мембрана', desc: '+12% к максимальной скорости', cost: 2 },
    { id: 'move_accel', name: 'Гибкая мембрана', desc: '+18% к ускорению', cost: 3 },
    { id: 'move_boost', name: 'Эффективный импульс', desc: 'Ускорение сильнее и тратит меньше энергии', cost: 4 },
  ]},
  { id: 'feeding', name: 'Питание', upgrades: [
    { id: 'feed_capture', name: 'Быстрый захват', desc: 'На 18% быстрее обволакивает добычу', cost: 2 },
    { id: 'feed_digest', name: 'Эффективное пищеварение', desc: '+20% энергии от пищи', cost: 3 },
    { id: 'feed_size', name: 'Широкий пищевой диапазон', desc: 'Можно поглощать добычу до 90% своего радиуса', cost: 4 },
  ]},
  { id: 'defense', name: 'Защита', upgrades: [
    { id: 'defense_mass', name: 'Плотная мембрана', desc: 'Клетку труднее сдвинуть столкновением', cost: 2 },
    { id: 'defense_energy', name: 'Энергетический резерв', desc: '+25 к максимальному запасу энергии', cost: 3 },
    { id: 'defense_metabolism', name: 'Экономный обмен', desc: 'Медленнее расходуется энергия', cost: 4 },
  ]},
  { id: 'perception', name: 'Восприятие', upgrades: [
    { id: 'sense_range', name: 'Чувствительные рецепторы', desc: 'Раньше замечает опасные организмы', cost: 2 },
    { id: 'sense_food', name: 'Зональные рецепторы', desc: 'Показывает силу влияния текущей микрозоны', cost: 3 },
    { id: 'sense_threat', name: 'Распознавание угроз', desc: 'Точнее оценивает крупных соседей', cost: 4 },
  ]},
];

export class EvolutionSystem {
  constructor(player, feeding, config) {
    this.player = player;
    this.feeding = feeding;
    this.config = config;
    this.points = 0;
    this.unlocked = new Set();
    this.totalEarned = 0;
    this.lastReward = null;
    this._apply();
  }

  awardFood(energy, mass) {
    const points = Math.max(1, Math.floor((energy + mass * 2) / 8));
    this.points += points;
    this.totalEarned += points;
    this.lastReward = points;
    return points;
  }

  purchase(id) {
    const branch = EVOLUTION_BRANCHES.find((b) => b.upgrades.some((u) => u.id === id));
    if (!branch) return { ok: false, reason: 'unknown' };
    const index = branch.upgrades.findIndex((u) => u.id === id);
    const upgrade = branch.upgrades[index];
    if (this.unlocked.has(id)) return { ok: false, reason: 'owned' };
    if (index > 0 && !this.unlocked.has(branch.upgrades[index - 1].id)) return { ok: false, reason: 'prerequisite' };
    if (this.points < upgrade.cost) return { ok: false, reason: 'points' };
    this.points -= upgrade.cost;
    this.unlocked.add(id);
    this._apply();
    return { ok: true };
  }

  has(id) { return this.unlocked.has(id); }

  _apply() {
    const p = this.player;
    p.evolution = {
      speed: this.has('move_speed') ? 1.12 : 1,
      accel: this.has('move_accel') ? 1.18 : 1,
      boost: this.has('move_boost') ? 1.2 : 1,
      boostEfficiency: this.has('move_boost') ? 1.5 : 1,
      captureSpeed: this.has('feed_capture') ? 1.18 : 1,
      digestEnergy: this.has('feed_digest') ? 1.2 : 1,
      preyRatio: this.has('feed_size') ? 0.9 : 0.8,
      collisionMass: this.has('defense_mass') ? 1.8 : 1,
      maxEnergyBonus: this.has('defense_energy') ? 25 : 0,
      metabolism: this.has('defense_metabolism') ? 0.65 : 1,
      senseRange: this.has('sense_range') ? 1.5 : 1,
      senseFood: this.has('sense_food'),
      senseThreat: this.has('sense_threat'),
    };
    p.maxEnergy = 100 + p.evolution.maxEnergyBonus;
    p.energy = Math.min(p.energy, p.maxEnergy);
    this.feeding.cfg.maxPreyRatio = p.evolution.preyRatio;
    this.feeding.cfg.captureTime = this.config.feeding.captureTime / p.evolution.captureSpeed;
    this.feeding.cfg.largeCaptureTime = this.config.feeding.largeCaptureTime / p.evolution.captureSpeed;
  }
}
