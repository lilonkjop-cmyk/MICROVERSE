import { CONFIG } from './config.js';
import { clamp, damp } from './core/math.js';

/**
 * Камера мира.
 *
 * Три вещи, которые делают движение «живым»:
 *  1) экспоненциальное сглаживание позиции (нет резких рывков),
 *  2) упреждение по вектору скорости (камера смотрит туда, куда плывёт клетка),
 *  3) плавный зум от размера организма.
 */
export class Camera {
  constructor(cfg = CONFIG.camera) {
    this.cfg = cfg;
    this.x = 0;
    this.y = 0;
    this.zoom = cfg.baseZoom;
    this.w = 1;
    this.h = 1;
    this.ox = 0;
    this.oy = 0;
    this.shakeAmp = 0;
    this.shakePhase = 0;
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
  }

  snapTo(x, y) {
    this.x = x;
    this.y = y;
  }

  /** Упреждение и зум — функции от состояния цели. */
  update(dt, target) {
    const cfg = this.cfg;
    const leadX = clamp(target.vx * cfg.lead, -cfg.maxLead, cfg.maxLead);
    const leadY = clamp(target.vy * cfg.lead, -cfg.maxLead, cfg.maxLead);

    this.x = damp(this.x, target.x + leadX, cfg.follow, dt);
    this.y = damp(this.y, target.y + leadY, cfg.follow, dt);

    const desired = clamp(
      cfg.baseZoom * Math.pow(cfg.refRadius / Math.max(1, target.radius), cfg.zoomPower),
      cfg.zoomMin,
      cfg.zoomMax
    );
    this.zoom = damp(this.zoom, desired, cfg.zoomFollow, dt);

    this.shakeAmp = damp(this.shakeAmp, 0, cfg.shakeDecay, dt);
    this.shakePhase += dt * 42;
    const a = this.shakeAmp;
    this.ox = Math.sin(this.shakePhase * 1.7) * a;
    this.oy = Math.cos(this.shakePhase * 2.3) * a * 0.8;
  }

  shake(amount) {
    this.shakeAmp = Math.min(28, this.shakeAmp + amount);
  }

  apply(ctx) {
    ctx.translate(this.w * 0.5 + this.ox, this.h * 0.5 + this.oy);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  /** Видимый прямоугольник в мировых координатах (с запасом под эффекты). */
  viewBounds(pad = 0) {
    const halfW = this.w / (2 * this.zoom) + pad;
    const halfH = this.h / (2 * this.zoom) + pad;
    return {
      x: this.x - halfW,
      y: this.y - halfH,
      w: halfW * 2,
      h: halfH * 2,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.w * 0.5 - this.ox) / this.zoom + this.x,
      y: (sy - this.h * 0.5 - this.oy) / this.zoom + this.y,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.x) * this.zoom + this.w * 0.5 + this.ox,
      y: (wy - this.y) * this.zoom + this.h * 0.5 + this.oy,
    };
  }
}
