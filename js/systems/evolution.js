/**
 * Древо эволюции MICROVERSE.
 * Узлы имеют явные зависимости; эффекты применяются к реальной физике,
 * питанию, выживанию и морфологии клетки.
 */
export const EVOLUTION_BRANCHES = [
  { id: 'movement', name: 'Движение', description: 'Управление телом и перемещение', upgrades: [
    { id: 'move_speed', name: 'Подвижная мембрана', desc: '+12% к максимальной скорости', cost: 2, effect: 'speed' },
    { id: 'move_accel', name: 'Гибкая мембрана', desc: '+18% к ускорению', cost: 3, requires: ['move_speed'], effect: 'accel' },
    { id: 'move_boost', name: 'Эффективный импульс', desc: 'Сильнее ускоряется и экономнее тратит энергию', cost: 4, requires: ['move_accel'], effect: 'boost' },
    { id: 'move_cilia', name: 'Пучки ресничек', desc: 'Реснички помогают сохранять скорость в воде', cost: 5, requires: ['move_boost'], choiceGroup: 'movement-drive', effect: 'cilia', morphology: 'cilia' },
    { id: 'move_flagellum', name: 'Дополнительный жгутик', desc: 'Сильнее разгоняется и быстрее меняет направление', cost: 6, requires: ['move_boost'], choiceGroup: 'movement-drive', effect: 'flagellum', morphology: 'flagellum' },
    { id: 'move_lobes', name: 'Двигательные лопасти', desc: 'Боковые лопасти стабилизируют движение крупной клетки', cost: 7, requiresAny: ['move_cilia', 'move_flagellum'], effect: 'lobes', morphology: 'lobes' },
  ]},
  { id: 'feeding', name: 'Питание', description: 'Захват, переваривание и добыча', upgrades: [
    { id: 'feed_capture', name: 'Быстрый захват', desc: 'На 18% быстрее обволакивает добычу', cost: 2, effect: 'capture' },
    { id: 'feed_digest', name: 'Пищеварительные ферменты', desc: 'На 20% больше энергии от поглощённой пищи', cost: 3, requires: ['feed_capture'], effect: 'digest' },
    { id: 'feed_size', name: 'Широкий пищевой диапазон', desc: 'Можно захватывать более крупную добычу', cost: 4, requires: ['feed_digest'], effect: 'size' },
    { id: 'feed_filter', name: 'Фильтрующие складки', desc: 'Эффективнее усваивает мелкие органические частицы', cost: 5, requires: ['feed_size'], choiceGroup: 'feeding-style', effect: 'filter', morphology: 'filter' },
    { id: 'feed_enzyme', name: 'Кислотные вакуоли', desc: 'Поглощённая добыча переваривается быстрее', cost: 6, requiresAny: ['feed_filter', 'feed_predatory'], effect: 'enzyme', morphology: 'acidVacuole' },
    { id: 'feed_predatory', name: 'Хищный цитостом', desc: 'Расширяет диапазон захвата живой добычи', cost: 7, requires: ['feed_size'], choiceGroup: 'feeding-style', effect: 'predatory', morphology: 'cytostome' },
  ]},
  { id: 'defense', name: 'Защита', description: 'Устойчивость к атакам и стрессу', upgrades: [
    { id: 'defense_mass', name: 'Плотная мембрана', desc: 'Клетку труднее сдвинуть столкновением', cost: 2, effect: 'mass' },
    { id: 'defense_energy', name: 'Энергетический резерв', desc: '+25 к максимальному запасу энергии', cost: 3, requires: ['defense_mass'], effect: 'energy' },
    { id: 'defense_metabolism', name: 'Экономный обмен', desc: 'Медленнее расходуется энергия', cost: 4, requires: ['defense_energy'], effect: 'metabolism' },
    { id: 'defense_armor', name: 'Укреплённая оболочка', desc: 'Снижает урон от атак крупных организмов', cost: 5, requires: ['defense_metabolism'], choiceGroup: 'defense-adaptation', effect: 'armor', morphology: 'armor' },
    { id: 'defense_toxin', name: 'Связывающие гранулы', desc: 'Снижает накопление токсинов в неблагоприятных зонах', cost: 6, requires: ['defense_metabolism'], choiceGroup: 'defense-adaptation', effect: 'toxin', morphology: 'detox' },
    { id: 'defense_regen', name: 'Регенеративная вакуоль', desc: 'Здоровье восстанавливается быстрее после повреждений', cost: 7, requiresAny: ['defense_armor', 'defense_toxin'], effect: 'regen', morphology: 'regenVacuole' },
  ]},
  { id: 'perception', name: 'Восприятие', description: 'Чувствительность к среде и соседям', upgrades: [
    { id: 'sense_range', name: 'Чувствительные рецепторы', desc: 'Увеличивает радиус обнаружения сигналов', cost: 2, effect: 'senseRange' },
    { id: 'sense_food', name: 'Хеморецепция пищи', desc: 'Лучше улавливает химические следы органики', cost: 3, requires: ['sense_range'], choiceGroup: 'sensory-specialization', effect: 'senseFood', morphology: 'chemoreceptors' },
    { id: 'sense_threat', name: 'Распознавание угроз', desc: 'Раньше замечает потенциально опасных соседей', cost: 4, requires: ['sense_range'], effect: 'senseThreat' },
    { id: 'sense_current', name: 'Механорецепторы', desc: 'Чувствует движение и направление потоков', cost: 5, requires: ['sense_range'], choiceGroup: 'sensory-specialization', effect: 'senseCurrent', morphology: 'mechanoreceptors' },
    { id: 'sense_oxygen', name: 'Кислородные рецепторы', desc: 'Чувствует ухудшение кислородных условий заранее', cost: 6, requiresAny: ['sense_food', 'sense_current'], effect: 'senseOxygen' },
    { id: 'sense_network', name: 'Распределённая чувствительность', desc: 'Несколько сенсорных узлов охватывают тело со всех сторон', cost: 7, requires: ['sense_oxygen'], effect: 'senseNetwork', morphology: 'sensorNodes' },
  ]},
  { id: 'morphology', name: 'Морфология', description: 'Новые клеточные структуры и специализации', upgrades: [
    { id: 'morph_lobe', name: 'Вторая клеточная доля', desc: 'Формирует дополнительную подвижную долю тела', cost: 3, effect: 'secondLobe', morphology: 'secondLobe' },
    { id: 'morph_nucleus', name: 'Дополнительное ядро', desc: 'Появляется второе ядро, смещённое к периферии', cost: 4, requires: ['morph_lobe'], effect: 'secondNucleus', morphology: 'secondNucleus' },
    { id: 'morph_vacuole', name: 'Сократительная вакуоль', desc: 'Дополнительная вакуоль помогает поддерживать внутренний баланс', cost: 5, requires: ['morph_nucleus'], effect: 'contractileVacuole', morphology: 'contractileVacuole' },
    { id: 'morph_sensor', name: 'Сенсорные выпуклости', desc: 'На мембране формируются чувствительные выступы', cost: 6, requires: ['morph_vacuole'], effect: 'sensorBulges', morphology: 'sensorBulges' },
    { id: 'morph_membrane', name: 'Многослойная мембрана', desc: 'Контур становится толще и устойчивее к деформации', cost: 7, requires: ['morph_sensor'], effect: 'multiMembrane', morphology: 'multiMembrane' },
    { id: 'morph_organelle', name: 'Специализированные органеллы', desc: 'В цитоплазме появляются новые подвижные структуры', cost: 8, requires: ['morph_membrane'], effect: 'specialOrganelles', morphology: 'specialOrganelles' },
  ]},
];

export const EVOLUTION_UPGRADE_IDS = EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades.map(node => node.id));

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

  requirementsFor(id) {
    const node = EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades).find(item => item.id === id);
    return { all: node?.requires || [], any: node?.requiresAny || [], choiceGroup: node?.choiceGroup || null };
  }

  canPurchase(id) {
    const node = EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades).find(item => item.id === id);
    if (!node || this.unlocked.has(id)) return false;
    const prerequisitesMet = (node.requires || []).every(required => this.has(required)) &&
      (!(node.requiresAny?.length) || node.requiresAny.some(required => this.has(required)));
    if (!prerequisitesMet || this.points < node.cost) return false;
    if (node.choiceGroup && EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades)
      .some(other => other.choiceGroup === node.choiceGroup && other.id !== id && this.has(other.id))) return false;
    return true;
  }

  purchase(id) {
    const node = EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades).find(item => item.id === id);
    if (!node) return { ok: false, reason: 'unknown' };
    if (this.unlocked.has(id)) return { ok: false, reason: 'owned' };
    if (!(node.requires || []).every(required => this.unlocked.has(required)) ||
        (node.requiresAny?.length && !node.requiresAny.some(required => this.unlocked.has(required)))) return { ok: false, reason: 'prerequisite' };
    if (node.choiceGroup && EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades)
      .some(other => other.choiceGroup === node.choiceGroup && other.id !== id && this.has(other.id))) return { ok: false, reason: 'choice' };
    if (this.points < node.cost) return { ok: false, reason: 'points' };
    this.points -= node.cost;
    this.unlocked.add(id);
    this._apply();
    return { ok: true };
  }

  has(id) { return this.unlocked.has(id); }

  _apply() {
    const has = id => this.has(id);
    const p = this.player;
    const features = new Set(EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades)
      .filter(node => node.morphology && has(node.id)).map(node => node.morphology));
    p.morphology = features;
    p.evolution = {
      speed: (has('move_speed') ? 1.12 : 1) * (has('move_cilia') ? 1.08 : 1) * (has('move_flagellum') ? 1.12 : 1),
      accel: (has('move_accel') ? 1.18 : 1) * (has('move_flagellum') ? 1.1 : 1),
      boost: has('move_boost') ? 1.2 : 1,
      boostEfficiency: has('move_boost') ? 1.5 : 1,
      captureSpeed: has('feed_capture') ? 1.18 : 1,
      digestEnergy: (has('feed_digest') ? 1.2 : 1) * (has('feed_filter') ? 1.12 : 1),
      digestSpeed: has('feed_enzyme') ? 1.3 : 1,
      preyRatio: has('feed_predatory') ? 1.02 : has('feed_size') ? 0.9 : 0.8,
      collisionMass: has('defense_mass') ? 1.8 : 1,
      damageReduction: has('defense_armor') ? 0.22 : 0,
      maxEnergyBonus: has('defense_energy') ? 25 : 0,
      metabolism: has('defense_metabolism') ? 0.65 : 1,
      toxinResistance: has('defense_toxin') ? 0.5 : 0,
      regenRate: has('defense_regen') ? 1.8 : 1,
      senseRange: has('sense_network') ? 2 : has('sense_range') ? 1.5 : 1,
      senseFood: has('sense_food'),
      senseThreat: has('sense_threat'),
      senseCurrent: has('sense_current'),
      senseOxygen: has('sense_oxygen'),
      secondLobe: has('morph_lobe'),
      secondNucleus: has('morph_nucleus'),
      contractileVacuole: has('morph_vacuole'),
      sensorBulges: has('morph_sensor'),
      multiMembrane: has('morph_membrane'),
      specialOrganelles: has('morph_organelle'),
    };
    p.maxEnergy = 100 + p.evolution.maxEnergyBonus;
    p.energy = Math.min(p.energy, p.maxEnergy);
    this.feeding.cfg.maxPreyRatio = p.evolution.preyRatio;
    this.feeding.cfg.captureTime = this.config.feeding.captureTime / p.evolution.captureSpeed;
    this.feeding.cfg.largeCaptureTime = this.config.feeding.largeCaptureTime / p.evolution.captureSpeed;
    this.feeding.cfg.digestDuration = this.config.feeding.digestDuration / p.evolution.digestSpeed;
    this.feeding.digestDuration = this.feeding.cfg.digestDuration;
    this.feeding.cfg.energyMultiplier = p.evolution.digestEnergy;
  }
}
