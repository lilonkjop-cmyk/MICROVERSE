const STORAGE_KEY = 'microverse.save';
const VERSION = 1;
const UPGRADE_IDS = new Set(['move_speed','move_accel','move_boost','feed_capture','feed_digest','feed_size','defense_mass','defense_energy','defense_metabolism','sense_range','sense_food','sense_threat']);
const SPECIES_IDS = new Set(['cocci','bacilli','spirilla','colonialCocci','filamentous','cyanobacteria','predatorySpirilla','predatoryCoccus','aggressiveBacillus','parasiticBacillus','predatoryCiliate','vorticella']);
const ZONE_IDS = new Set(['open','organic','colony','biofilm','mineral','deep']);

function safeNumber(value, fallback = 0, max = 1e9) {
  return Number.isFinite(value) && value >= 0 && value <= max ? value : fallback;
}

export class SaveManager {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.available = !!storage;
    this.lastError = '';
  }

  load() {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== VERSION || typeof data !== 'object') throw new Error('unsupported save');
      const settings = data.settings || {};
      const research = data.research || {};
      const evolution = data.evolution || {};
      return {
        settings: {
          soundEnabled: settings.soundEnabled !== false,
          volume: Math.min(1, safeNumber(settings.volume, 0.35, 1)),
          reducedMotion: settings.reducedMotion === true,
        },
        evolution: {
          points: safeNumber(evolution.points),
          totalEarned: safeNumber(evolution.totalEarned),
          unlocked: Array.isArray(evolution.unlocked) ? [...new Set(evolution.unlocked.filter(id => UPGRADE_IDS.has(id)))] : [],
        },
        research: {
          points: safeNumber(research.points),
          totalPoints: safeNumber(research.totalPoints),
          species: Array.isArray(research.species) ? research.species.filter(([id, v]) => SPECIES_IDS.has(id) && v && typeof v === 'object').map(([id,v]) => [id,{sightings:safeNumber(v.sightings,0,1e6),studied:v.studied===true}]) : [],
          zones: Array.isArray(research.zones) ? research.zones.filter(id => ZONE_IDS.has(id)) : [],
          variants: Array.isArray(research.variants) ? research.variants.filter(id => typeof id === 'string' && SPECIES_IDS.has(id.split(':')[0])) : [],
        },
      };
    } catch (error) {
      this.lastError = 'Сохранение повреждено или создано другой версией. Начато новое состояние.';
      try { this.storage?.removeItem(STORAGE_KEY); } catch {}
      return null;
    }
  }

  save(game, settings) {
    if (!this.storage) { this.lastError = 'Локальное хранилище недоступно в этом браузере.'; return false; }
    const data = {
      version: VERSION,
      savedAt: Date.now(),
      settings: {
        soundEnabled: settings.soundEnabled !== false,
        volume: Math.min(1, Math.max(0, safeNumber(settings.volume, 0.35, 1))),
        reducedMotion: settings.reducedMotion === true,
      },
      evolution: {
        points: safeNumber(game.evolution.points),
        totalEarned: safeNumber(game.evolution.totalEarned),
        unlocked: [...game.evolution.unlocked].filter(id => UPGRADE_IDS.has(id)),
      },
      research: {
        points: safeNumber(game.research.points),
        totalPoints: safeNumber(game.research.totalPoints),
        species: [...game.research.species].map(([id,v]) => [id,{sightings:safeNumber(v.sightings,0,1e6),studied:v.studied===true}]).filter(([id]) => SPECIES_IDS.has(id)),
        zones: [...game.research.zones].filter(id => ZONE_IDS.has(id)),
        variants: [...game.research.variants].filter(id => SPECIES_IDS.has(id.split(':')[0])),
      },
    };
    try { this.storage.setItem(STORAGE_KEY, JSON.stringify(data)); this.lastError = ''; return true; }
    catch { this.lastError = 'Не удалось записать сохранение: проверьте свободное место браузера.'; return false; }
  }

  reset() {
    try { this.storage?.removeItem(STORAGE_KEY); this.lastError = ''; return true; }
    catch { this.lastError = 'Не удалось удалить сохранение.'; return false; }
  }

  static apply(game, data) {
    if (!data) return;
    game.evolution.points = data.evolution.points;
    game.evolution.totalEarned = data.evolution.totalEarned;
    game.evolution.unlocked = new Set(data.evolution.unlocked);
    game.evolution._apply();
    game.research.points = data.research.points;
    game.research.totalPoints = data.research.totalPoints;
    game.research.zones = new Set(data.research.zones);
    game.research.variants = new Set(data.research.variants);
    game.research.species = new Map(data.research.species.map(([id,v]) => [id,{...v,firstSeen:true,seenIds:new Set()}]));
  }
}
