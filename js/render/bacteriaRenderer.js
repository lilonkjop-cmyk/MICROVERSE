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
    if (species.morph === 'ciliate') return { w: r * 3.8, h: r * 3.2 };
    if (species.morph === 'amoeboid') return { w: r * 3.5, h: r * 3.5 };
    return { w: r * 3.6, h: r * 3.6 };
  }

  _sprite(species) {
    const cacheKey = species.visualKey || species.id;
    const cached = this.cache.get(cacheKey);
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
    else if (species.morph === 'spirillum' && species.id === 'predatorySpirilla') this._drawPredatorySpirillum(g, species);
    else if (species.morph === 'spirillum') this._drawSpirillum(g, species);
    else if (species.morph === 'ciliate') this._drawCiliate(g, species);
    else if (species.morph === 'amoeboid') this._drawAmoeboid(g, species);
    else this._drawCoccus(g, species);

    const sprite = { canvas, w: dim.w, h: dim.h };
    this.cache.set(cacheKey, sprite);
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

  _drawCiliate(g, species) {
    const r = species.radius;
    const p = species.palette;
    this._halo(g, p.hull, r * 2.0);
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * TAU;
      const x = Math.cos(a) * r * 1.08;
      const y = Math.sin(a) * r * 0.72;
      const wave = Math.sin(i * 2.1) * r * 0.12;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * r * 0.28, y + Math.sin(a) * r * 0.28, x + Math.cos(a) * (r * 0.48 + wave), y + Math.sin(a) * (r * 0.48 + wave));
      g.strokeStyle = rgba(p.rim, 0.78);
      g.lineWidth = Math.max(0.45, r * 0.075);
      g.stroke();
    }
    g.restore();
    g.beginPath();
    g.ellipse(0, 0, r * 1.12, r * 0.78, 0, 0, TAU);
    const grad = g.createRadialGradient(-r * 0.3, -r * 0.28, r * 0.08, 0, 0, r * 1.35);
    grad.addColorStop(0, rgba(p.hull, 0.96));
    grad.addColorStop(0.58, rgba(p.core, 0.9));
    grad.addColorStop(1, rgba(p.rim, 0.94));
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = Math.max(0.5, r * 0.12);
    g.strokeStyle = rgba(p.rim, 0.95);
    g.stroke();
    g.beginPath();
    g.ellipse(-r * 0.18, 0, r * 0.35, r * 0.22, -0.35, 0, TAU);
    g.fillStyle = rgba(p.granule, 0.7);
    g.fill();
    g.beginPath();
    g.arc(r * 0.36, -r * 0.12, r * 0.12, 0, TAU);
    g.fillStyle = rgba(p.hull, 0.8);
    g.fill();
  }

  _drawAmoeboid(g, species) {
    const r = species.radius;
    const p = species.palette;
    this._halo(g, p.hull, r * 1.95);
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * TAU;
      const wave = 1 + 0.16 * Math.sin(a * 3 + 0.7) + 0.09 * Math.sin(a * 5 + 2.2) + 0.045 * Math.sin(a * 8);
      pts.push({ x: Math.cos(a) * r * wave, y: Math.sin(a) * r * wave });
    }
    traceClosedSpline(g, pts);
    const grad = g.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.08, 0, 0, r * 1.3);
    grad.addColorStop(0, rgba(p.hull, 0.94));
    grad.addColorStop(0.55, rgba(p.core, 0.88));
    grad.addColorStop(1, rgba(p.rim, 0.94));
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = Math.max(0.55, r * 0.13);
    g.strokeStyle = rgba(p.rim, 0.96);
    g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = i * 2.399;
      const x = Math.cos(a) * r * 0.48;
      const y = Math.sin(a) * r * 0.4;
      g.beginPath();
      g.arc(x, y, r * (0.075 + (i % 2) * 0.025), 0, TAU);
      g.fillStyle = rgba(p.granule, 0.62);
      g.fill();
    }
    // Ядро — крупная внутренняя структура, заметная даже в небольшом спрайте.
    const nucleus = g.createRadialGradient(-r * 0.28, -r * 0.22, r * 0.025, -r * 0.12, -r * 0.08, r * 0.29);
    nucleus.addColorStop(0, rgba(p.hull, 0.94));
    nucleus.addColorStop(0.62, rgba(p.core, 0.9));
    nucleus.addColorStop(1, rgba(p.rim, 0.86));
    g.beginPath();
    g.arc(-r * 0.12, -r * 0.08, r * 0.25, 0, TAU);
    g.fillStyle = nucleus;
    g.fill();
    g.lineWidth = Math.max(0.5, r * 0.045);
    g.strokeStyle = rgba(p.granule, 0.62);
    g.stroke();

    // Пищеварительная вакуоль и тонкие потоки цитоплазмы.
    g.beginPath();
    g.ellipse(r * 0.43, r * 0.34, r * 0.19, r * 0.14, -0.35, 0, TAU);
    g.fillStyle = rgba(p.hull, 0.48);
    g.fill();
    g.strokeStyle = rgba(p.granule, 0.56);
    g.lineWidth = Math.max(0.45, r * 0.035);
    g.stroke();
    g.beginPath();
    g.moveTo(-r * 0.52, r * 0.34);
    g.quadraticCurveTo(-r * 0.08, r * 0.58, r * 0.28, r * 0.48);
    g.moveTo(-r * 0.48, -r * 0.48);
    g.quadraticCurveTo(r * 0.02, -r * 0.62, r * 0.48, -r * 0.28);
    g.strokeStyle = rgba(p.granule, 0.28);
    g.lineWidth = Math.max(0.45, r * 0.035);
    g.stroke();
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

  /** Более плотная, клеточная спираль хищника — без вида длинной волнистой колбаски. */
  _drawPredatorySpirillum(g, species) {
    const r = species.radius;
    const p = species.palette;
    const len = r * 2 * (species.lengthMul || 3.8);
    const amp = r * 0.48;
    const waves = 2.05;
    this._halo(g, p.hull, len * 0.48);

    const point = (t) => ({
      x: -len * 0.5 + t * len,
      y: Math.sin(t * TAU * waves) * amp * (0.88 + 0.12 * Math.sin(t * Math.PI)),
    });
    const trace = () => {
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const q = point(i / 64);
        if (i === 0) g.moveTo(q.x, q.y);
        else g.lineTo(q.x, q.y);
      }
    };

    g.lineCap = 'round';
    g.lineJoin = 'round';
    trace();
    g.lineWidth = r * 1.22;
    g.strokeStyle = rgba(p.core, 0.94);
    g.stroke();

    trace();
    g.lineWidth = r * 0.86;
    g.strokeStyle = rgba(p.hull, 0.98);
    g.stroke();

    // Узкая светлая мембранная кромка и небольшие внутриклеточные гранулы.
    trace();
    g.lineWidth = Math.max(0.7, r * 0.13);
    g.strokeStyle = rgba(p.granule, 0.58);
    g.stroke();
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const q = point(t);
      g.beginPath();
      g.ellipse(q.x, q.y, r * 0.12, r * 0.085, 0, 0, TAU);
      g.fillStyle = rgba(p.granule, 0.72);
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

  /** Спрайт одной клетки — общий для колоний и цепочек. */
  _cellSprite(species) {
    const key = (species.visualKey || species.id) + '#cell';
    const cached = this.cache.get(key);
    if (cached) return cached;

    const dim = { w: species.radius * 3.4, h: species.radius * 3.4 };
    const dpr = this.dpr;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.ceil(dim.w * dpr));
    canvas.height = Math.max(2, Math.ceil(dim.h * dpr));
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(dim.w / 2, dim.h / 2);
    this._drawCoccus(g, { radius: species.radius * 0.9, palette: species.palette });

    const sprite = { canvas, w: dim.w, h: dim.h };
    this.cache.set(key, sprite);
    return sprite;
  }

  /**
   * Колония: клетки живут внутри одного тела, покачиваются и медленно
   * проворачиваются. Двигается и сталкивается колония как единый организм.
   */
  _drawColony(ctx, e, time) {
    const sprite = this._cellSprite(e.species);
    const k = e.scale;

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    ctx.globalAlpha = e.fade * (0.42 + e.depth * 0.55);

    for (let i = 0; i < e.cells.length; i++) {
      const c = e.cells[i];
      const a = c.a + time * c.spin * 0.5;
      const d = c.d * k * (1 + 0.05 * Math.sin(time * 0.8 + c.phase));
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.92;
      const s = sprite.w * c.s * k;
      ctx.drawImage(sprite.canvas, x - s / 2, y - s / 2, s, s);
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** Цепочка цианобактерий: клетки в ряд, слегка волной, с мягким свечением. */
  _drawChain(ctx, e, time) {
    const sprite = this._cellSprite(e.species);
    const k = e.scale;
    const n = e.segments;
    const step = e.segLen * k;
    const span = step * n;

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);

    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, span * 0.62 + 6);
    glow.addColorStop(0, rgba(e.species.palette.hull, 0.13));
    glow.addColorStop(1, rgba(e.species.palette.hull, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.globalCompositeOperation = 'source-over';

    ctx.globalAlpha = e.fade * (0.42 + e.depth * 0.55);
    for (let i = 0; i < n; i++) {
      const t = i - (n - 1) / 2;
      const x = t * step;
      const y = Math.sin(time * 0.9 + e.swayPhase + i * 0.55) * e.swayAmp * k;
      const s = sprite.w * 0.95 * k;
      ctx.drawImage(sprite.canvas, x - s / 2, y - s / 2, s, s);
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** Нить: рисуется путём, поэтому качается как водоросль, а не как картинка. */
  _drawFilament(ctx, e, time) {
    const k = e.scale;
    const n = e.segments;
    const len = e.segLen * n * k;
    const amp = e.swayAmp * k;
    const r = e.species.radius;

    const pointAt = (t) => {
      const x = t * len;
      // Две волны разной частоты: нить изгибается, а не качается как маятник.
      const y =
        Math.sin(time * 0.7 + e.swayPhase + t * 3.6) * amp * (0.45 + Math.abs(t) * 1.3) +
        Math.sin(t * 1.9 + e.swayPhase * 0.7) * amp * 0.55;
      return { x, y };
    };

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    ctx.globalAlpha = e.fade * (0.42 + e.depth * 0.55);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const trace = () => {
      ctx.beginPath();
      for (let i = 0; i <= n * 2; i++) {
        const p = pointAt(i / (n * 2) - 0.5);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    };

    trace();
    ctx.lineWidth = r * 1.9 * k;
    ctx.strokeStyle = rgba(e.species.palette.core, 0.8);
    ctx.stroke();

    trace();
    ctx.lineWidth = r * 1.15 * k;
    ctx.strokeStyle = rgba(e.species.palette.hull, 0.92);
    ctx.stroke();

    // Бугорки на месте каждой клетки: нить читается как цепочка, а не как шнур.
    ctx.fillStyle = rgba(e.species.palette.hull, 0.9);
    for (let i = 0; i <= n; i++) {
      const p = pointAt(i / n - 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.92 * k, 0, TAU);
      ctx.fill();
    }

    // Тонкие перетяжки между клетками.
    ctx.fillStyle = rgba(e.species.palette.core, 0.45);
    for (let i = 1; i < n; i++) {
      const p = pointAt(i / n - 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.22 * k, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
    ctx.globalAlpha = 1;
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

      const morph = e.species.morph;
      if (e.species.id === 'vorticella') {
        const ax = e.anchorX ?? e.x;
        const ay = e.anchorY ?? e.y;
        ctx.save();
        ctx.globalAlpha = e.fade * (0.5 + e.depth * 0.42);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo((ax + e.x) * 0.5 + Math.sin(time + e.contractPhase) * 2,
          (ay + e.y) * 0.5, e.x, e.y);
        ctx.strokeStyle = rgba(e.species.palette.core, 0.72);
        ctx.lineWidth = Math.max(1.2, e.radius * 0.12);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(2, e.radius * 0.16), 0, TAU);
        ctx.fillStyle = rgba(e.species.palette.rim, 0.7);
        ctx.fill();
        ctx.restore();
      }
      if (morph === 'colony') {
        this._drawColony(ctx, e, time);
        continue;
      }
      if (morph === 'filament') {
        this._drawFilament(ctx, e, time);
        continue;
      }
      if (morph === 'cyanobacteria') {
        this._drawChain(ctx, e, time);
        continue;
      }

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
