import { TAU, traceClosedSpline } from '../core/math.js';

const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * Отрисовка бактерий.
 *
 * Ключевое решение по производительности: силуэт вида запекается в спрайт
 * один раз, а в кадре остаётся блит с поворотом. Пересчитывать Безье для
 * каждой из двухсот клеток каждый кадр — верный способ получить 20 fps.
 */
export class BacteriaRenderer {
  constructor() {
    this.dpr = 1;
    this.cache = new Map();
  }

  setDpr(dpr) {
    if (dpr === this.dpr) return;
    this.dpr = dpr;
    this.cache.clear();
  }

  /** Размер спрайта в CSS-пикселях при базовом радиусе вида. */
  dimensions(species) {
    const r = species.radius;
    if (species.morph === 'bacillus') {
      const len = r * 2 * (species.lengthMul || 2.5);
      return { w: len + r * 2.4, h: r * 4.4 };
    }
    if (species.morph === 'spirillum') {
      const len = r * 2 * (species.lengthMul || 4);
      return { w: len + r * 2.6, h: r * 4.6 };
    }
    return { w: r * 3.6, h: r * 3.6 };
  }

  _sprite(species) {
    const cached = this.cache.get(species.id);
    if (cached) return cached;

    const dim = this.dimensions(species);
    const dpr = this.dpr;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.ceil(dim.w * dpr));
    canvas.height = Math.max(2, Math.ceil(dim.h * dpr));
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(dim.w / 2, dim.h / 2);

    if (species.morph === 'bacillus') this._drawBacillus(g, species);
    else if (species.morph === 'spirillum') this._drawSpirillum(g, species);
    else this._drawCoccus(g, species);

    const sprite = { canvas, w: dim.w, h: dim.h };
    this.cache.set(species.id, sprite);
    return sprite;
  }

  _halo(g, color, radius) {
    const grad = g.createRadialGradient(0, 0, radius * 0.35, 0, 0, radius);
    grad.addColorStop(0, rgba(color, 0.3));
    grad.addColorStop(0.6, rgba(color, 0.1));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, radius, 0, TAU);
    g.fill();
  }

  _drawCoccus(g, species) {
    const r = species.radius;
    const p = species.palette;

    this._halo(g, p.hull, r * 1.75);

    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const rr = r * (1 + 0.05 * Math.sin(3 * a + 0.7) + 0.03 * Math.sin(5 * a + 2.1));
      pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
    }

    traceClosedSpline(g, pts);
    const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.15);
    grad.addColorStop(0, rgba(p.hull, 0.95));
    grad.addColorStop(0.55, rgba(p.core, 0.85));
    grad.addColorStop(1, rgba(p.rim, 0.92));
    g.fillStyle = grad;
    g.fill();

    g.lineWidth = Math.max(0.45, r * 0.14);
    g.strokeStyle = rgba(p.rim, 0.95);
    g.stroke();

    g.beginPath();
    g.arc(-r * 0.32, -r * 0.34, r * 0.2, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fill();
  }

  _drawBacillus(g, species) {
    const r = species.radius;
    const p = species.palette;
    const len = r * 2 * (species.lengthMul || 2.5);
    const half = len / 2 - r;

    this._halo(g, p.hull, len * 0.62);

    g.beginPath();
    g.arc(-half, 0, r, Math.PI / 2, Math.PI * 1.5);
    g.arc(half, 0, r, -Math.PI / 2, Math.PI / 2);
    g.closePath();

    const grad = g.createLinearGradient(0, -r, 0, r);
    grad.addColorStop(0, rgba(p.hull, 0.95));
    grad.addColorStop(0.45, rgba(p.core, 0.9));
    grad.addColorStop(1, rgba(p.rim, 0.9));
    g.fillStyle = grad;
    g.fill();

    g.lineWidth = Math.max(0.45, r * 0.13);
    g.strokeStyle = rgba(p.rim, 0.9);
    g.stroke();

    // Зернистость внутри палочки.
    const granules = 4;
    for (let i = 0; i < granules; i++) {
      const t = (i + 0.5) / granules;
      const x = -half + t * (half * 2);
      const y = Math.sin(t * 9.1) * r * 0.3;
      g.beginPath();
      g.arc(x, y, r * 0.17, 0, TAU);
      g.fillStyle = rgba(p.granule, 0.42);
      g.fill();
    }
  }

  _drawSpirillum(g, species) {
    const r = species.radius;
    const p = species.palette;
    const len = r * 2 * (species.lengthMul || 4);
    const amp = r * 0.78;
    const waves = 1.65;

    this._halo(g, p.hull, len * 0.6);

    const build = () => {
      g.beginPath();
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const x = -len / 2 + t * len;
        const y = Math.sin(t * TAU * waves) * amp;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    };

    g.lineCap = 'round';
    g.lineJoin = 'round';

    build();
    g.lineWidth = r * 1.7;
    g.strokeStyle = rgba(p.core, 0.85);
    g.stroke();

    build();
    g.lineWidth = r * 1.05;
    g.strokeStyle = rgba(p.hull, 0.95);
    g.stroke();
  }

  draw(ctx, entities, time, view) {
    const pad = 48;
    const left = view.x - pad;
    const right = view.x + view.w + pad;
    const top = view.y - pad;
    const bottom = view.y + view.h + pad;

    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.x < left || e.x > right || e.y < top || e.y > bottom) continue;

      const sprite = this._sprite(e.species);
      // Дальние тела мельче и бледнее — грубая, но дешёвая имитация глубины резкости.
      const k = (e.radius / e.species.radius) * (0.88 + e.depth * 0.24);
      const w = sprite.w * k;
      const h = sprite.h * k;

      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.species.morph !== 'coccus') {
        ctx.rotate(e.angle);
        // Лёгкое дыхание формы: тело не выглядит жёсткой картинкой.
        const breathe = 1 + 0.045 * Math.sin(time * 2.4 + e.phase);
        ctx.scale(breathe, 2 - breathe);
      }
      ctx.globalAlpha = e.fade * (0.42 + e.depth * 0.55);
      ctx.drawImage(sprite.canvas, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
