import { CONFIG } from '../config.js';
import { makeRng } from '../core/rng.js';
import { TAU, clamp, traceClosedSpline } from '../core/math.js';

const TILE = 512;

/**
 * Фон микромира.
 *
 * Всё, что статично, запекается в текстуры один раз: тайл «микроскопической
 * взвеси», виньетка и спрайты частиц. В кадре остаются только блиты и
 * несколько градиентов микрозон — это дешевле, чем рисовать шум каждый раз.
 */
export class BackgroundRenderer {
  constructor() {
    this.pattern = null;
    this.vignette = null;
    this.baseGrad = null;
    this.moteSprites = new Map();
    this.glowSprite = null;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this._buildTile();
    this._buildMoteSprites();
    this._buildDebrisSprites();
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this._buildBase(w, h);
    this._buildVignette(w, h, dpr);
  }

  _buildTile() {
    const cv = document.createElement('canvas');
    cv.width = TILE;
    cv.height = TILE;
    const g = cv.getContext('2d');
    const rng = makeRng(918273);

    // Мягкие органические пятна, бесшовно повторяющиеся по краям.
    for (let i = 0; i < 34; i++) {
      const x = rng.range(0, TILE);
      const y = rng.range(0, TILE);
      const r = rng.range(40, 168);
      const a = rng.range(0.02, 0.07);
      const hue = rng.range(0, 1);
      const col = hue < 0.5 ? '150,220,190' : '120,180,220';
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const px = x + ox * TILE;
          const py = y + oy * TILE;
          if (px + r < 0 || px - r > TILE || py + r < 0 || py - r > TILE) continue;
          const grad = g.createRadialGradient(px, py, 0, px, py, r);
          grad.addColorStop(0, `rgba(${col},${a})`);
          grad.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = grad;
          g.fillRect(px - r, py - r, r * 2, r * 2);
        }
      }
    }

    // Тонкие волокна органики.
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = rng.range(0, TILE);
      const y = rng.range(0, TILE);
      const len = rng.range(30, 130);
      const ang = rng.range(0, TAU);
      const bend = rng.range(-0.7, 0.7);
      const a = rng.range(0.02, 0.055);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          g.save();
          g.translate(ox * TILE, oy * TILE);
          g.strokeStyle = `rgba(170,225,205,${a})`;
          g.lineWidth = rng.range(0.6, 1.8);
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(
            x + Math.cos(ang + bend) * len * 0.5,
            y + Math.sin(ang + bend) * len * 0.5,
            x + Math.cos(ang) * len,
            y + Math.sin(ang) * len
          );
          g.stroke();
          g.restore();
        }
      }
    }

    // Крупная расфокусированная «пыль» в толще воды.
    for (let i = 0; i < 16; i++) {
      const x = rng.range(0, TILE);
      const y = rng.range(0, TILE);
      const r = rng.range(6, 22);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(210,245,235,0.10)');
      grad.addColorStop(1, 'rgba(210,245,235,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const probe = document.createElement('canvas').getContext('2d');
    this.pattern = probe.createPattern(cv, 'repeat');
  }

  _buildMoteSprites() {
    const tints = ['200,245,235', '170,225,245', '225,240,200', '195,215,255'];
    for (const tint of tints) {
      const size = 64;
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const g = cv.getContext('2d');
      const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, `rgba(${tint},1)`);
      grad.addColorStop(0.35, `rgba(${tint},0.65)`);
      grad.addColorStop(1, `rgba(${tint},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
      this.moteSprites.set(tint, cv);
    }

    // Мягкое свечение вокруг клетки.
    const gs = 256;
    const glow = document.createElement('canvas');
    glow.width = gs;
    glow.height = gs;
    const gg = glow.getContext('2d');
    const grad = gg.createRadialGradient(gs / 2, gs / 2, 0, gs / 2, gs / 2, gs / 2);
    grad.addColorStop(0, 'rgba(150,255,212,0.55)');
    grad.addColorStop(0.4, 'rgba(110,235,190,0.16)');
    grad.addColorStop(1, 'rgba(90,220,180,0)');
    gg.fillStyle = grad;
    gg.fillRect(0, 0, gs, gs);
    this.glowSprite = glow;
  }

  _buildDebrisSprites() {
    const rng = makeRng(515151);
    const palettes = [
      ['rgba(178,214,170,0.72)', 'rgba(96,142,104,0.10)'],
      ['rgba(214,200,150,0.66)', 'rgba(132,116,74,0.10)'],
      ['rgba(160,206,206,0.62)', 'rgba(84,136,146,0.10)'],
      ['rgba(208,226,190,0.55)', 'rgba(112,138,100,0.08)'],
    ];
    this.debrisSprites = [];

    for (let v = 0; v < 8; v++) {
      const size = 128;
      const c = size / 2;
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const g = cv.getContext('2d');

      // Неровный контур: гармоники дают органический силуэт, а не кружок.
      const ph = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
      const pts = [];
      const n = 18;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const r =
          c *
          0.66 *
          (1 +
            0.2 * Math.sin(3 * a + ph[0]) +
            0.11 * Math.sin(5 * a + ph[1]) +
            0.06 * Math.sin(7 * a + ph[2]));
        pts.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r });
      }

      const [hi, lo] = palettes[v % palettes.length];
      const grad = g.createRadialGradient(c * 0.72, c * 0.68, 2, c, c, c * 1.02);
      grad.addColorStop(0, hi);
      grad.addColorStop(0.7, lo);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      traceClosedSpline(g, pts);
      g.fillStyle = grad;
      g.fill();

      // Вкрапления: органика неоднородна.
      for (let i = 0; i < 9; i++) {
        const a = rng.range(0, TAU);
        const d = Math.sqrt(rng()) * c * 0.5;
        g.beginPath();
        g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, rng.range(1.4, 4.6), 0, TAU);
        g.fillStyle = `rgba(238,252,220,${rng.range(0.08, 0.3)})`;
        g.fill();
      }

      this.debrisSprites.push(cv);
    }
  }

  _buildBase(w, h) {
    const ctx = document.createElement('canvas').getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0b2632');
    grad.addColorStop(0.45, '#071a25');
    grad.addColorStop(1, '#040f16');
    this.baseGrad = grad;

    const rad = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.max(w, h) * 0.75);
    rad.addColorStop(0, 'rgba(38,102,110,0.34)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    this.baseRadial = rad;
  }

  _buildVignette(w, h, dpr) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const rad = g.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.28,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    rad.addColorStop(0, 'rgba(0,8,12,0)');
    rad.addColorStop(0.65, 'rgba(0,8,12,0.16)');
    rad.addColorStop(1, 'rgba(0,6,10,0.58)');
    g.fillStyle = rad;
    g.fillRect(0, 0, w, h);
    this.vignette = cv;
  }

  draw(ctx, camera, world, time) {
    ctx.fillStyle = this.baseGrad;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.fillStyle = this.baseRadial;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.save();
    camera.apply(ctx);
    const view = camera.viewBounds(240);

    // Микрозоны — большие мягкие пятна света.
    ctx.globalCompositeOperation = 'lighter';
    for (const p of world.patches) {
      if (p.x + p.r < view.x || p.x - p.r > view.x + view.w) continue;
      if (p.y + p.r < view.y || p.y - p.r > view.y + view.h) continue;
      const breathe = 1 + Math.sin(time * p.drift + p.phase) * 0.05;
      const r = p.r * breathe;
      const [cr, cg, cb] = p.type.tint;
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${p.strength * 0.55})`);
      grad.addColorStop(0.5, `rgba(${cr},${cg},${cb},${p.strength * 0.24})`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Текстура взвеси.
    if (this.pattern) {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = this.pattern;
      ctx.fillRect(view.x, view.y, view.w, view.h);
      ctx.globalAlpha = 1;
    }

    this.drawDebris(ctx, world, camera);
    ctx.restore();
  }

  drawDebris(ctx, world, camera) {
    if (!this.debrisSprites || !this.debrisSprites.length) return;
    const view = camera.viewBounds(120);
    for (let i = 0; i < world.debris.length; i++) {
      const d = world.debris[i];
      if (d.x + d.r < view.x || d.x - d.r > view.x + view.w) continue;
      if (d.y + d.r < view.y || d.y - d.r > view.y + view.h) continue;
      const s = d.r * 2.4;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = d.alpha;
      ctx.drawImage(this.debrisSprites[d.variant], -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawMotes(ctx, world, camera) {
    const view = camera.viewBounds(120);
    const sprites = this.moteSprites;
    for (let i = 0; i < world.motes.length; i++) {
      const m = world.motes[i];
      if (m.x < view.x || m.x > view.x + view.w) continue;
      if (m.y < view.y || m.y > view.y + view.h) continue;
      const sprite = sprites.get(m.tint.join(','));
      if (!sprite) continue;
      ctx.globalAlpha = m.alpha * CONFIG.render.moteAlpha;
      ctx.drawImage(sprite, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(ctx, w, h) {
    if (!this.vignette) return;
    ctx.drawImage(this.vignette, 0, 0, w, h);
  }
}
