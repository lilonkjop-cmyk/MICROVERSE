import { clamp } from '../core/math.js';

/**
 * Столкновения тел.
 *
 * Каждый организм — не точка и не круг: у палочки два круга по оси, у нити
 * и цепочки — несколько вдоль тела, у колонии один большой. Такая аппроксимация
 * дешёвая и не даёт «пустым» концам нити проходить сквозь соседей.
 *
 * Столкновения мягкие: тела не отскакивают как бильярдные шары, а слегка
 * расходятся и передают друг другу импульс. Для микромира это правильнее —
 * вязкая среда гасит удары.
 */
export class CollisionSystem {
  constructor(cfg) {
    this.cfg = cfg;
    this.checks = 0;
    this.contacts = 0;
  }

  resolve(population, player, world) {
    const cfg = this.cfg;
    if (!cfg.enabled) return;

    const bodies = population.entities;
    const grid = population.grid;
    this.checks = 0;
    this.contacts = 0;

    let maxBroad = 8;
    for (let i = 0; i < bodies.length; i++) {
      this._prepare(bodies[i]);
      if (bodies[i].broadRadius > maxBroad) maxBroad = bodies[i].broadRadius;
    }

    // Тела между собой: обрабатываем пару один раз, сравнивая id.
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.fade < 0.55 || a.captured) continue;
      const reach = a.broadRadius + maxBroad + 2;
      grid.queryCircle(a.x, a.y, reach, (b) => {
        if (b.id <= a.id || b.fade < 0.55 || b.captured) return;
        this.checks++;
        this._resolvePair(a, b);
      });
    }

    // Игрок: он тяжёлый, поэтому расшвыривает мелочь, а сам почти не сдвигается.
    const shim = {
      id: -1,
      x: player.x,
      y: player.y,
      vx: player.vx,
      vy: player.vy,
      angle: 0,
      mass: Math.PI * Math.pow(player.radius * cfg.playerScale, 2) * 8 * (player.evolution?.collisionMass || 1),
      broadRadius: player.radius * cfg.playerScale,
      colliders: [{ x: 0, r: player.radius * cfg.playerScale }],
    };
    this._prepare(shim);
    grid.queryCircle(shim.x, shim.y, shim.broadRadius + maxBroad + 2, (b) => {
      if (b.fade < 0.55 || b.captured || b.playerAttached) return;
      this.checks++;
      this._resolvePair(shim, b);
    });

    player.x = clamp(shim.x, 6, world.width - 6);
    player.y = clamp(shim.y, 6, world.height - 6);
    player.vx = shim.vx;
    player.vy = shim.vy;

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.x = clamp(b.x, 4, world.width - 4);
      b.y = clamp(b.y, 4, world.height - 4);
    }
  }

  /** Мировые координаты кругов тела на этот кадр. */
  _prepare(body) {
    if (!body._circles || body._circles.length !== body.colliders.length) {
      body._circles = body.colliders.map(() => ({ x: 0, y: 0, r: 0 }));
    }
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    for (let i = 0; i < body.colliders.length; i++) {
      const c = body.colliders[i];
      const o = body._circles[i];
      o.x = body.x + c.x * cos;
      o.y = body.y + c.x * sin;
      o.r = c.r;
    }
  }

  _resolvePair(a, b) {
    const cfg = this.cfg;
    let overlap = 0;
    let nx = 0;
    let ny = 0;

    // Берём самое глубокое перекрытие пары кругов — этого достаточно.
    for (let i = 0; i < a._circles.length; i++) {
      const ca = a._circles[i];
      for (let j = 0; j < b._circles.length; j++) {
        const cb = b._circles[j];
        const dx = cb.x - ca.x;
        const dy = cb.y - ca.y;
        const dist = Math.hypot(dx, dy);
        const depth = ca.r + cb.r - dist;
        if (depth > overlap) {
          overlap = depth;
          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            nx = 1;
            ny = 0;
          }
        }
      }
    }
    if (overlap <= 0) return;
    this.contacts++;

    const imA = 1 / Math.max(0.0001, a.mass);
    const imB = 1 / Math.max(0.0001, b.mass);
    const sum = imA + imB;

    const push = Math.min(overlap * cfg.stiffness, cfg.maxPush);
    const moveA = push * (imA / sum);
    const moveB = push * (imB / sum);

    a.x -= nx * moveA;
    a.y -= ny * moveA;
    b.x += nx * moveB;
    b.y += ny * moveB;

    // Круги сдвигаем вместе с телом, иначе следующие пары посчитаются по устаревшим.
    this._shift(a, -nx * moveA, -ny * moveA);
    this._shift(b, nx * moveB, ny * moveB);

    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const j = (-(1 + cfg.restitution) * vn) / sum;
      a.vx -= j * nx * imA;
      a.vy -= j * ny * imA;
      b.vx += j * nx * imB;
      b.vy += j * ny * imB;

      // Импульс не должен разгонять организмы выше их собственной скорости.
      if (b.maxSpeed) {
        const sp = Math.hypot(b.vx, b.vy);
        const cap = b.maxSpeed * 1.6;
        if (sp > cap) {
          const k = cap / sp;
          b.vx *= k;
          b.vy *= k;
        }
      }
    }
  }

  _shift(body, dx, dy) {
    for (let i = 0; i < body._circles.length; i++) {
      body._circles[i].x += dx;
      body._circles[i].y += dy;
    }
  }
}
