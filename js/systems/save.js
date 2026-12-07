const KEY = 'microverse.save';
const VERSION = 1;

function cleanSet(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}

export class SaveSystem {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.available = !!storage;
    this.lastError = null;
  }

  load() {
    if (!this.available) return null;
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== VERSION || typeof parsed !== 'object') return null;
      const data = parsed.data || {};
      return {
        evolution: {
          points: Math.max(0, Number(data.evolution?.points) || 0),
          totalEarned: Math.max(0, Number(data.evolution?.totalEarned) || 0),
          unlocked: cleanSet(data.evolution?.unlocked),
        },
        research: {
          points: Math.max(0, Number(data.research?.points) || 0),
          totalPoints: Math.max(0, Number(data.research?.totalPoints) || 0),
          species: Array.isArray(data.research?.species) ? data.research.species : [],
          zones: cleanSet(data.research?.zones),
          variants: cleanSet(data.research?.variants),
        },
        settings: {
          sound: data.settings?.sound !== false,
          volume: Math.max(0, Math.min(1, Number(data.settings?.volume ?? 0.35))),
          reducedMotion: data.settings?.reducedMotion === true,
        },
        record: {
          lives: Math.max(0, Number(data.record?.lives) || 0),
          bestMass: Math.max(0, Number(data.record?.bestMass) || 0),
          discoveries: Math.max(0, Number(data.record?.discoveries) || 0),
        },
      };
    } catch (error) {
      this.lastError = error;
      return null;
    }
  }

  save(game, settings = {}, record = {}) {
    if (!this.available || !game) return false;
    try {
      const payload = {
        version: VERSION,
        savedAt: new Date().toISOString(),
        data: {
          evolution: {
            points: game.evolution.points,
            totalEarned: game.evolution.totalEarned,
            unlocked: [...game.evolution.unlocked],
          },
          research: {
            points: game.research.points,
            totalPoints: game.research.totalPoints,
            species: [...game.research.species.entries()].map(([id, entry]) => ({
              id, sightings: entry.sightings, studied: entry.studied,
            })),
            zones: [...game.research.zones],
            variants: [...game.research.variants],
          },
          settings: {
            sound: settings.sound !== false,
            volume: Math.max(0, Math.min(1, Number(settings.volume ?? 0.35))),
            reducedMotion: settings.reducedMotion === true,
          },
          record: {
            lives: Math.max(0, Number(record.lives) || 0),
            bestMass: Math.max(0, Number(record.bestMass) || 0),
            discoveries: Math.max(0, Number(record.discoveries) || 0),
          },
        },
      };
      this.storage.setItem(KEY, JSON.stringify(payload));
      this.lastError = null;
      return true;
    } catch (error) {
      this.lastError = error;
      return false;
    }
  }

  reset() {
    if (!this.available) return false;
    try { this.storage.removeItem(KEY); return true; }
    catch (error) { this.lastError = error; return false; }
  }

  static restore(game, saved) {
    if (!saved || !game) return false;
    const evolution = saved.evolution;
    game.evolution.unlocked = new Set(evolution.unlocked);
    game.evolution.points = evolution.points;
    game.evolution.totalEarned = evolution.totalEarned;
    game.evolution._apply();

    const research = saved.research;
    game.research.points = research.points;
    game.research.totalPoints = research.totalPoints;
    game.research.zones = new Set(research.zones);
    game.research.variants = new Set(research.variants);
    game.research.species.clear();
    for (const item of research.species) {
      if (!item || typeof item.id !== 'string') continue;
      game.research.species.set(item.id, {
        sightings: Math.max(0, Number(item.sightings) || 0),
        studied: item.studied === true,
        firstSeen: true,
        seenIds: new Set(),
      });
    }
    return true;
  }
}
