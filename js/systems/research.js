import { SPECIES } from '../data/species.js';
import { ZONE_TYPES } from '../world/world.js';

const SPECIES_INFO = {
  cocci: ['Кокки', 'Мелкие круглые бактерии', 'Органические частицы и взвесь', 'Скопления, медленный дрейф', 1],
  bacilli: ['Бациллы', 'Палочковидные бактерии', 'Органические остатки', 'Поиск пищи, заплывы рывками', 1],
  spirilla: ['Спириллы', 'Быстрые спиралевидные бактерии', 'Мелкая органика', 'Извилистое движение, быстрые манёвры', 1],
  colonialCocci: ['Колониальные кокки', 'Колония круглых клеток', 'Органика и мелкая пища', 'Держатся группой, медленно дрейфуют', 2],
  filamentous: ['Нитчатые бактерии', 'Длинные цепочки клеток', 'Органические вещества', 'Почти неподвижны, образуют укрытия', 1],
  cyanobacteria: ['Цианобактерии', 'Цепочки фотосинтезирующих клеток', 'Свет и растворённые вещества', 'Предпочитают открытые освещённые участки', 1],
  predatorySpirilla: ['Спирилла-хищник', 'Крупная спиралевидная бактерия', 'Мелкие бактерии', 'Быстро преследует подходящую добычу', 3],
  predatoryCoccus: ['Крупный хищник', 'Амёбоподобное простейшее', 'Бактерии и мелкие простейшие', 'Медленно преследует и захватывает добычу', 4],
  aggressiveBacillus: ['Агрессивная бактерия', 'Подвижная палочковидная бактерия', 'Самые мелкие клетки', 'Резкие ускорения и короткие атаки', 2],
  parasiticBacillus: ['Паразитическая бактерия', 'Бактерия-паразит', 'Питается за счёт организма-хозяина', 'Прикрепляется и постепенно истощает хозяина', 3],
  predatoryCiliate: ['Хищная инфузория', 'Подвижное ресничное простейшее', 'Мелкие бактерии', 'Активно собирает пищу и избегает крупных угроз', 3],
  vorticella: ['Вортицелла', 'Прикреплённое фильтрующее простейшее', 'Мелкие бактерии и частицы', 'Фильтрует воду, сокращается при угрозе', 1],
};

export class ResearchSystem {
  constructor() {
    this.species = new Map();
    this.zones = new Set();
    this.variants = new Set();
    this.points = 0;
    this.totalPoints = 0;
    this.events = { species: 0, zones: 0, variants: 0, studied: 0 };
    this.scanClock = 0;
    this.consumptionSequence = 0;
    this.onChange = null;
  }

  update(dt, player, population, world) {
    this.scanClock -= dt;
    if (this.scanClock > 0) return;
    this.scanClock = 0.32;

    const zone = world.zoneAt(player.x, player.y);
    const zoneId = zone?.type?.id || 'open';
    const zoneThreshold = player.evolution?.senseCurrent ? 0.035 : 0.07;
    if (zoneId === 'open' || zone?.influence >= zoneThreshold) this.discoverZone(zoneId);

    const sensoryRange = 118 * (player.evolution?.senseRange || 1) * (player.evolution?.senseFood ? 1.18 : 1);
    population.grid.queryCircle(player.x, player.y, sensoryRange, (organism) => {
      if (organism.fade < 0.7) return;
      this.observe(organism.species.id, organism.variant?.id || null, organism.id);
    });
  }

  observe(speciesId, variantId = null, organismId = null) {
    if (!SPECIES_INFO[speciesId]) return false;
    let entry = this.species.get(speciesId);
    if (!entry) {
      entry = { sightings: 0, studied: false, firstSeen: true, seenIds: new Set() };
      this.species.set(speciesId, entry);
      this._reward(5, 'species');
    }
    if (organismId !== null && !entry.seenIds.has(organismId)) { entry.seenIds.add(organismId); entry.sightings++; }
    if (!entry.studied && entry.sightings >= 3) {
      entry.studied = true;
      this.events.studied++;
      this._reward(2, 'studied');
    }
    if (variantId) this.discoverVariant(variantId, speciesId);
    return true;
  }

  discoverZone(zoneId) {
    if (!ZONE_TYPES.some((zone) => zone.id === zoneId) || this.zones.has(zoneId)) return false;
    this.zones.add(zoneId);
    this._reward(3, 'zones');
    return true;
  }

  discoverVariant(variantId, speciesId) {
    if (this.variants.has(variantId)) return false;
    this.variants.add(variantId);
    this.observeBaseOnly(speciesId);
    this._reward(8, 'variants');
    return true;
  }

  observeBaseOnly(speciesId) {
    if (!this.species.has(speciesId) && SPECIES_INFO[speciesId]) {
      this.species.set(speciesId, { sightings: 1, studied: false, firstSeen: true, seenIds: new Set() });
      this._reward(5, 'species');
    }
  }

  markConsumed(speciesId, variantId = null) {
    if (!speciesId) return;
    this.observe(speciesId, variantId, `consumed:${++this.consumptionSequence}`);
    const entry = this.species.get(speciesId);
    if (entry && !entry.studied) {
      entry.studied = true;
      this.events.studied++;
      this._reward(2, 'studied');
    }
  }

  _reward(amount, event) {
    this.points += amount;
    this.totalPoints += amount;
    this.events[event]++;
    this.onChange?.();
  }

  getDiscoveredSpecies() {
    return [...this.species.entries()].map(([id, state]) => {
      const data = SPECIES_INFO[id];
      const source = SPECIES.find((item) => item.id === id);
      return {
        id, name: data[0], description: data[1], diet: data[2], behavior: data[3], danger: data[4],
        zones: source.zones, morph: source.morph, color: source.palette.rim.join(','), sightings: state.sightings, studied: state.studied,
      };
    });
  }

  getDiscoveredZones() {
    return ZONE_TYPES.filter((zone) => this.zones.has(zone.id));
  }

  getRareVariants() {
    return [...this.variants].map((id) => ({ id, speciesId: id.split(':')[0] }));
  }
}
