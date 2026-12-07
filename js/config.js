/**
 * MICROVERSE — центральная конфигурация.
 *
 * Все «магические числа» живут здесь, чтобы баланс можно было править
 * в одном месте, не трогая логику систем.
 */

export const CONFIG = {
  world: {
    width: 6000,
    height: 6000,
    seed: 20260105,
    margin: 320,          // мягкая граница: за неё организм выталкивает течение
    patchCount: 16,       // органические микрозоны
    moteCount: 2600,      // взвесь в воде
    debrisCount: 900,     // хлопья органики
    particleUpdateInterval: 0.05, // декоративные частицы обновляются не чаще 20 раз/с
  },

  player: {
    startRadius: 26,
    minRadius: 14,
    maxRadius: 190,

    // Физика: разгон и вязкое сопротивление среды.
    accel: 520,
    drag: 2.3,
    baseSpeed: 125,
    boostMul: 1.5,
    boostAccelMul: 1.6,
    boostLerp: 6.5,

    // Форма мембраны.
    membranePoints: 56,
    harmonics: [
      { amp: 0.062, freq: 2, speed: 0.42 },
      { amp: 0.041, freq: 3, speed: -0.61 },
      { amp: 0.026, freq: 5, speed: 0.88 },
      { amp: 0.015, freq: 7, speed: -1.27 },
    ],
    pseudopodAmount: 0.34,  // насколько вытягивается отросток по ходу движения
    pseudopodSharpness: 5.5,

    vacuoleCount: 5,
    granuleCount: 46,
  },

  population: {
    target: 145,           // умеренная плотность рядом с игроком; ориентир первой версии 100–150
    spawnInner: 80,        // не спавним прямо на игроке
    spawnOuter: 480,       // край видимой области ~410, дальше смысла нет
    despawnRadius: 760,    // дальше — тело уходит из памяти
    spawnPerFrame: 14,
    gridCell: 160,         // ячейка пространственной сетки
  },

  ai: {
    senseRadius: 150,
    thinkInterval: 0.24,
    foodGridCell: 180,
    foodGridRefresh: 0.75,
    threatSizeRatio: 1.85,
    minFoodRadius: 7,
    activeThinkRadius: 520,
    distantThinkScale: 2.5,
  },

  feeding: {
    reach: 52,
    maxPreyRatio: 0.8,
    normalPreyRatio: 0.5,
    captureTime: 1.65,
    largeCaptureTime: 2.8,
    debrisGridCell: 180,
    digestDuration: 1.2,
  },

  ecosystem: {
    updateInterval: 0.1,  // автономные экологические проверки — 10 раз/с с накоплением dt
    metabolism: 0.16,
    foodEnergy: 24,
    eatRadius: 11,
    minimumFoodRadius: 7,
    foodGridCell: 180,
    foodGridRefresh: 0.55,
    reproductionEnergy: 86,
    reproductionCost: 43,
    offspringEnergy: 43,
    minimumReproductionAge: 18,
    reproductionInterval: 14,
    maxAge: 260,
    maxPopulation: 260,
    remainsLifetime: 34,
    huntRadius: 22,
    huntCooldown: 1.35,
    huntEnergy: 34,
    remainsNutrient: 16,
  },

  survival: {
    starvationDamage: 2.2,
    oxygenThreshold: 56,
    oxygenDamage: 7,
    toxinThreshold: 5,
    toxinDamage: 10,
    parasiteDamage: 4,
    parasiteDrain: 2.2,
    parasitePurgeEnergy: 12,
    parasitePurgeCooldown: 8,
    healthRegenDelay: 5,
    healthRegenRate: 1.6,
    healthRegenEnergy: 0.22,
    predatorSizeRatio: 1.12,
    predatorDamage: 12,
    attackCooldown: 1.1,
  },

  collision: {
    enabled: true,
    stiffness: 0.55,       // какая доля перекрытия исправляется за кадр
    maxPush: 2.6,          // предел смещения за один контакт
    restitution: 0.12,     // среда вязкая — почти без отскока
    playerScale: 0.95,     // радиус столкновений игрока от его визуального
  },

  camera: {
    follow: 6.2,           // жёсткость следования
    zoomFollow: 2.9,
    baseZoom: 1.75,
    refRadius: 30,         // радиус, при котором зум = baseZoom
    zoomPower: 0.34,
    zoomMin: 0.62,
    zoomMax: 2.1,
    lead: 0.30,            // насколько камера смотрит вперёд по движению
    maxLead: 130,
    shakeDecay: 7.5,
  },

  sim: {
    step: 1 / 60,
    maxSteps: 5,
  },

  render: {
    maxDpr: 1.75,
    mobileDpr: 1.5,
    lowEndDpr: 1.4,
    lowEndMobileDpr: 1.2,
    moteAlpha: 0.9,
    lowEndMoteScale: 0.65,
  },
};
