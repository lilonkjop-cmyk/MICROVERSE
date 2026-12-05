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
    note: 'Спиралевидные, быстрые. Идут змейкой и почти не стоят на месте.',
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
