/** Небольшой набор математики, общий для всех систем. */

export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Кадронезависимое сглаживание: k — «жёсткость» в 1/сек. */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const smoothstep = (t) => t * t * (3 - 2 * t);
export const smoothstepRange = (edge0, edge1, x) =>
  smoothstep(clamp((x - edge0) / (edge1 - edge0), 0, 1));

export const len2 = (x, y) => Math.sqrt(x * x + y * y);

/** Нормализация вектора; нулевой вектор остаётся нулевым. */
export function normalize(x, y) {
  const l = Math.hypot(x, y);
  return l > 1e-6 ? { x: x / l, y: y / l, len: l } : { x: 0, y: 0, len: 0 };
}

/** Кратчайшая разница углов в диапазоне (-PI, PI]. */
export function angleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Замкнутая сглаженная кривая через точки (Catmull-Rom -> Bézier). */
export function traceClosedSpline(ctx, pts) {
  const n = pts.length;
  if (n < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
  }
  ctx.closePath();
}

/** Точка на окружности с учётом масштаба по осям (для эллипсов без ctx.scale). */
export function polar(cx, cy, r, a) {
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}
