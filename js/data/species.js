/**
 * Каталог видов.
 *
 * Вид — это данные, а не код: морфология, моторика, среда, плотность.
 * Добавление бактерии должно быть строкой в таблице, а не новой веткой
 * в рендере и физике.
 *
 * Поля:
 *   morph   — какой силуэт рисовать (coccus | bacillus | spirillum)
 *   motor   — как двигаться (drift | tumble | spiral)
 *   radius  — базовый радиус тела в мировых единицах
 *   density — относительный вес при заселении (не абсолютное число)
 *   zones   — в каких микрозонах вид встречается
 */

export const SPECIES = [
  {
    id: 'cocci',
    name: 'Кокки',
    morph: 'coccus',
    motor: 'drift',
    radius: 3.6,
    radiusVar: 0.26,
    speed: 5,
    density: 1.0,
    zones: ['organic', 'colony', 'biofilm', 'open'],
    palette: {
      hull: [196, 250, 220],
      rim: [150, 236, 200],
      core: [104, 196, 158],
      granule: [226, 255, 236],
    },
    motion: { wander: 0.85, jitter: 9, accel: 16, drag: 1.7 },
    behavior: { forage: 0.82, threat: 1.08, crowd: 0.82, zone: 0.9, group: 0.12, steering: 0.48, think: 1.12, zones: { organic: 1.2, colony: 1.18, biofilm: 1.15 } },
    note: 'Мелкие круглые клетки. Держатся скоплениями, почти не плавают сами.',
  },
  {
    id: 'bacilli',
    name: 'Бациллы',
    morph: 'bacillus',
    motor: 'tumble',
    radius: 3.9,
    radiusVar: 0.22,
    lengthMul: 2.6,
    speed: 32,
    density: 0.72,
    zones: ['open', 'organic', 'biofilm', 'mineral', 'colony'],
    palette: {
      hull: [212, 238, 186],
      rim: [164, 212, 150],
      core: [118, 168, 116],
      granule: [234, 252, 208],
    },
    motion: { run: [0.7, 2.1], tumble: [0.1, 0.24], turnRate: 6, sway: 0.5 },
    behavior: { forage: 1.25, threat: 1.0, crowd: 0.72, zone: 0.95, group: 0.04, steering: 0.86, think: 0.9, zones: { organic: 1.3, biofilm: 1.18, open: 0.85 } },
    note: 'Палочки. Плывут рывками и меняют направление кувырком.',
  },
  {
    id: 'spirilla',
    name: 'Спириллы',
    morph: 'spirillum',
    motor: 'spiral',
    radius: 2.9,
    radiusVar: 0.2,
    lengthMul: 4.6,
    speed: 66,
    density: 0.42,
    zones: ['open', 'deep', 'mineral', 'organic'],
    palette: {
      hull: [172, 214, 234],
      rim: [122, 178, 208],
      core: [104, 158, 190],
      granule: [216, 238, 250],
    },
    motion: { turnRate: 0.75, wave: 7.5, waveAmp: 0.75 },
    behavior: { forage: 0.78, threat: 0.92, crowd: 0.42, zone: 0.55, group: 0, steering: 0.72, think: 0.78, zones: { open: 1.25, deep: 1.12, mineral: 1.08 } },
    note: 'Спиралевидные, быстрые. Идут змейкой и почти не стоят на месте.',
  },
  {
    id: 'colonialCocci',
    name: 'Колониальные кокки',
    morph: 'colony',
    motor: 'drift',
    radius: 3.1,
    radiusVar: 0.18,
    cells: [7, 15],
    speed: 2.4,
    density: 0.55,
    zones: ['colony', 'organic', 'biofilm'],
    palette: {
      hull: [188, 246, 208],
      rim: [138, 218, 172],
      core: [92, 178, 138],
      granule: [224, 255, 230],
    },
    motion: { wander: 0.5, jitter: 5, accel: 9, drag: 1.9 },
    behavior: { forage: 0.92, threat: 0.68, crowd: 0.48, zone: 1.28, group: 1.35, steering: 0.42, think: 1.22, zones: { colony: 1.45, biofilm: 1.25, organic: 1.18 } },
    note: 'Скопление клеток, которое держится вместе и медленно дрейфует как одно тело.',
  },
  {
    id: 'filamentous',
    name: 'Нитчатые бактерии',
    morph: 'filament',
    motor: 'glide',
    radius: 2.9,
    radiusVar: 0.2,
    segments: [8, 14],
    speed: 6,
    density: 0.3,
    zones: ['biofilm', 'colony', 'organic', 'mineral'],
    palette: {
      hull: [198, 214, 164],
      rim: [150, 172, 120],
      core: [108, 132, 88],
      granule: [228, 240, 196],
    },
    motion: { wander: 0.35, turn: 0.22 },
    behavior: { forage: 0.58, threat: 0.72, crowd: 0.28, zone: 1.18, group: 0.35, steering: 0.24, think: 1.45, zones: { biofilm: 1.5, mineral: 1.2, colony: 1.12 } },
    note: 'Длинные цепочки. Почти не плавают, качаются в воде и служат укрытием.',
  },
  {
    id: 'cyanobacteria',
    name: 'Цианобактерии',
    morph: 'cyanobacteria',
    motor: 'drift',
    radius: 2.6,
    radiusVar: 0.16,
    segments: [4, 8],
    speed: 4,
    density: 0.36,
    zones: ['open', 'organic', 'mineral'],
    palette: {
      hull: [176, 244, 232],
      rim: [120, 214, 208],
      core: [76, 168, 176],
      granule: [216, 255, 248],
    },
    motion: { wander: 0.75, jitter: 7, accel: 11, drag: 1.8 },
    behavior: { forage: 0.62, threat: 0.78, crowd: 0.45, zone: 0.82, group: 0.72, steering: 0.34, think: 1.28, zones: { open: 1.25, mineral: 1.08, deep: 0.35 } },
    note: 'Короткие цепочки фотосинтетиков. Светятся слабее остальных, но зеленее.',
  },
  {
    id: 'predatorySpirilla',
    name: 'Спирилла-хищник',
    morph: 'spirillum',
    motor: 'spiral',
    radius: 8.2,
    radiusVar: 0.14,
    lengthMul: 3.8,
    speed: 48,
    density: 0.10,
    zones: ['open', 'organic', 'biofilm', 'deep'],
    diet: ['cocci', 'bacilli', 'cyanobacteria'],
    palette: {
      hull: [236, 174, 188],
      rim: [220, 112, 148],
      core: [156, 62, 112],
      granule: [255, 220, 226],
    },
    motion: { turnRate: 0.95, wave: 8.2, waveAmp: 0.88 },
    behavior: { forage: 0.55, threat: 0.78, crowd: 0.3, zone: 0.65, group: 0, steering: 0.92, think: 0.72, hunt: 1.25, zones: { open: 1.15, organic: 1.2, biofilm: 1.1 } },
    note: 'Крупная быстрая спираль. Выслеживает мелкие бактерии и прекращает погоню, если добыча недоступна.',
  },
  {
    id: 'predatoryCoccus',
    name: 'Крупный хищник',
    morph: 'amoeboid',
    motor: 'tumble',
    radius: 14.5,
    radiusVar: 0.12,
    speed: 25,
    density: 0.055,
    zones: ['organic', 'biofilm', 'deep', 'colony'],
    diet: ['cocci', 'bacilli', 'spirilla', 'cyanobacteria', 'predatorySpirilla', 'predatoryCiliate', 'aggressiveBacillus'],
    preySizeRatio: 0.72,
    palette: {
      hull: [226, 190, 244],
      rim: [190, 132, 226],
      core: [112, 72, 156],
      granule: [246, 224, 255],
    },
    motion: { run: [1.0, 2.6], tumble: [0.16, 0.3], turnRate: 4.8, sway: 0.42 },
    behavior: { forage: 0.25, threat: 0.72, crowd: 0.3, zone: 0.7, group: 0, steering: 0.86, think: 0.82, hunt: 1.35, zones: { organic: 1.25, biofilm: 1.2, deep: 1.1 } },
    note: 'Крупная амёбоподобная клетка. Медленно преследует бактерий и мелких простейших, захватывая их всем телом.',
  },
  {
    id: 'aggressiveBacillus',
    name: 'Агрессивная бактерия',
    morph: 'bacillus',
    motor: 'tumble',
    radius: 6.4,
    radiusVar: 0.18,
    lengthMul: 3.1,
    speed: 58,
    density: 0.075,
    zones: ['open', 'organic', 'biofilm', 'mineral'],
    diet: ['cocci', 'cyanobacteria'],
    preySizeRatio: 0.92,
    palette: {
      hull: [248, 188, 142],
      rim: [232, 124, 86],
      core: [164, 76, 54],
      granule: [255, 226, 196],
    },
    motion: { run: [0.55, 1.6], tumble: [0.08, 0.2], turnRate: 6.8, sway: 0.62 },
    behavior: { forage: 0.2, threat: 0.82, crowd: 0.42, zone: 0.58, group: 0, steering: 1.0, think: 0.68, hunt: 1.1, zones: { open: 1.08, organic: 1.22, biofilm: 1.12 } },
    note: 'Очень подвижная бактерия, способная охотиться на самые мелкие клетки. Не рискует нападать на крупную добычу.',
  },
  {
    id: 'parasiticBacillus',
    name: 'Паразитическая бактерия',
    morph: 'bacillus',
    motor: 'tumble',
    radius: 4.6, radiusVar: 0.16, lengthMul: 2.8, speed: 28, density: 0.06,
    zones: ['organic', 'biofilm', 'colony', 'open'], role: 'parasite',
    palette: { hull: [220, 196, 164], rim: [190, 142, 104], core: [126, 86, 66], granule: [248, 226, 196] },
    motion: { run: [0.8, 1.8], tumble: [0.12, 0.22], turnRate: 5.6, sway: 0.46 },
    behavior: { forage: 0.1, threat: 0.9, crowd: 0.5, zone: 0.7, group: 0, steering: 0.82, think: 0.88, parasite: 1.15, zones: { organic: 1.2, biofilm: 1.25, colony: 1.1 } },
    note: 'Ищет более крупного хозяина, прикрепляется к поверхности и постепенно истощает его.',
  },
  {
    id: 'predatoryCiliate',
    name: 'Хищная инфузория',
    morph: 'ciliate',
    motor: 'tumble',
    radius: 10.8,
    radiusVar: 0.12,
    speed: 38,
    density: 0.045,
    zones: ['organic', 'biofilm', 'open', 'colony'],
    diet: ['cocci', 'bacilli', 'cyanobacteria', 'aggressiveBacillus'],
    preySizeRatio: 0.72,
    palette: {
      hull: [190, 220, 246],
      rim: [116, 174, 224],
      core: [74, 112, 170],
      granule: [224, 242, 255],
    },
    motion: { run: [0.9, 2.3], tumble: [0.12, 0.25], turnRate: 5.2, sway: 0.5 },
    behavior: { forage: 0.18, threat: 0.86, crowd: 0.4, zone: 0.68, group: 0, steering: 0.9, think: 0.78, hunt: 1.3, zones: { organic: 1.2, biofilm: 1.18, colony: 1.08 } },
    note: 'Подвижное простейшее с ресничками. Активно собирает мелкие бактерии и уходит от более крупных хищников.',
  },
  {
    id: 'amoebaForager',
    name: 'Амёба-собиратель',
    morph: 'amoeboid',
    motor: 'tumble',
    radius: 8.8,
    radiusVar: 0.18,
    speed: 16,
    density: 0.085,
    zones: ['organic', 'biofilm', 'colony', 'deep'],
    palette: {
      hull: [220, 226, 184],
      rim: [174, 184, 118],
      core: [112, 132, 82],
      granule: [246, 244, 204],
    },
    motion: { run: [1.0, 2.4], tumble: [0.14, 0.28], turnRate: 4.2, sway: 0.34 },
    behavior: { forage: 1.08, threat: 1.22, crowd: 0.62, zone: 1.05, group: 0.08, steering: 0.72, think: 1.08, zones: { organic: 1.35, biofilm: 1.24, colony: 1.12, deep: 0.72 } },
    note: 'Небольшая амёбоподобная клетка-собиратель. Ищет органические остатки, избегает крупных хищников и не охотится на соседей.',
  },
  {
    id: 'amoebaGrazer',
    name: 'Амёба-конкурент',
    morph: 'amoeboid',
    motor: 'tumble',
    radius: 10.4,
    radiusVar: 0.16,
    speed: 22,
    density: 0.075,
    zones: ['organic', 'biofilm', 'colony', 'open'],
    diet: ['cocci', 'bacilli', 'cyanobacteria'],
    preySizeRatio: 0.86,
    palette: {
      hull: [194, 232, 218],
      rim: [112, 184, 166],
      core: [66, 126, 122],
      granule: [230, 250, 226],
    },
    motion: { run: [0.85, 2.0], tumble: [0.12, 0.24], turnRate: 4.9, sway: 0.38 },
    behavior: { forage: 0.28, threat: 1.02, crowd: 0.5, zone: 0.82, group: 0.04, steering: 0.78, think: 0.94, hunt: 0.82, zones: { organic: 1.28, biofilm: 1.18, colony: 1.08 } },
    note: 'Свободноживущая амёбоподобная клетка. Самостоятельно ищет мелкую добычу и конкурирует за неё с другими обитателями.',
  },
  {
    id: 'vorticella',
    name: 'Вортицелла',
    morph: 'ciliate',
    motor: 'glide',
    radius: 9.2, radiusVar: 0.1, speed: 3.2, density: 0.065,
    zones: ['organic', 'biofilm', 'colony'],
    palette: { hull: [210, 230, 190], rim: [154, 198, 130], core: [104, 150, 92], granule: [236, 250, 214] },
    motion: { wander: 0.18, turn: 0.12 },
    behavior: { forage: 1.05, threat: 1.15, crowd: 0.55, zone: 1.1, group: 0, steering: 0.25, think: 1.3, zones: { organic: 1.3, biofilm: 1.3, colony: 1.1 } },
    note: 'Медленная фильтрующая клетка. Собирает мелкие органические частицы и держится богатых участков.',
  },
];

const BY_ZONE = new Map();

for (const species of SPECIES) {
  for (const zone of species.zones) {
    if (!BY_ZONE.has(zone)) BY_ZONE.set(zone, []);
    BY_ZONE.get(zone).push(species);
  }
}

export const SPECIES_BY_ID = new Map(SPECIES.map((s) => [s.id, s]));

/**
 * Кто может появиться в данной микрозоне.
 * Если зона неизвестна — берём виды открытой воды, чтобы мир не пустел.
 */
export function speciesForZone(zoneId, rng) {
  const list = BY_ZONE.get(zoneId) || BY_ZONE.get('open') || SPECIES;
  const total = list.reduce((sum, s) => sum + s.density, 0);
  let ticket = rng() * total;
  for (const species of list) {
    ticket -= species.density;
    if (ticket <= 0) return species;
  }
  return list[list.length - 1];
}
