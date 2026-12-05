/**
 * Детерминированный генератор случайных чисел.
 *
 * Мир должен быть воспроизводимым: один и тот же seed даёт одну и ту же
 * экосистему, иначе отладку и баланс не проверить.
 */

/** mulberry32 — быстрый 32-битный PRNG, достаточный для игры. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Обёртка с удобными хелперами. */
export function makeRng(seed) {
  const next = mulberry32(seed);
  const rng = () => next();
  rng.range = (a, b) => a + (b - a) * next();
  rng.int = (a, b) => Math.floor(a + (b - a + 1) * next());
  rng.sign = () => (next() < 0.5 ? -1 : 1);
  rng.pick = (arr) => arr[Math.floor(next() * arr.length)];
  rng.chance = (p) => next() < p;
  return rng;
}

/**
 * Набор гармоник для органической формы: сумма синусов с целыми частотами.
 * Целые частоты важны — контур остаётся замкнутым и бесшовным.
 */
export function harmonicSet(rng, waves) {
  return waves.map((w) => ({
    amp: w.amp,
    freq: w.freq,
    speed: w.speed * rng.range(0.75, 1.3),
    phase: rng.range(0, Math.PI * 2),
  }));
}

/** Сумма гармоник в точке theta в момент времени t. Возвращает ~[-1, 1]. */
export function radialField(set, theta, t) {
  let v = 0;
  for (let i = 0; i < set.length; i++) {
    const h = set[i];
    v += h.amp * Math.sin(h.freq * theta + h.speed * t + h.phase);
  }
  return v;
}
