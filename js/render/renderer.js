import { CONFIG } from '../config.js';
import { BackgroundRenderer } from './backgroundRenderer.js';
import { CellRenderer } from './cellRenderer.js';
import { BacteriaRenderer } from './bacteriaRenderer.js';

/**
 * Сборка кадра: фон -> мир -> организм -> атмосферные оверлеи -> тач-UI.
 * Рендер не знает ничего о физике; он получает готовое состояние.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.bg = new BackgroundRenderer();
    this.cell = new CellRenderer();
    this.bacteria = new BacteriaRenderer();
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    const deviceDpr = window.devicePixelRatio || 1;
    const compactScreen = window.matchMedia?.('(max-width: 720px), (pointer: coarse)')?.matches || Math.min(window.innerWidth, window.innerHeight) < 600;
    const deviceMemory = navigator.deviceMemory || 4;
    const hardwareThreads = navigator.hardwareConcurrency || 4;
    const lowEnd = deviceMemory <= 2 || hardwareThreads <= 4;
    const qualityCap = compactScreen
      ? (lowEnd ? CONFIG.render.lowEndMobileDpr : CONFIG.render.mobileDpr)
      : (lowEnd ? CONFIG.render.lowEndDpr : CONFIG.render.maxDpr);
    const dpr = Math.min(deviceDpr, qualityCap);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.bg.resize(w, h, dpr);
    this.bacteria.setDpr(dpr);
  }

  render(world, player, camera, alpha, time, input, population, feeding) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    this.bg.draw(ctx, camera, world, time);

    ctx.save();
    camera.apply(ctx);
    this.bg.drawMotes(ctx, world, camera);
    if (population) this.bacteria.draw(ctx, population.entities, time, camera.viewBounds(60));
    const pos = player.interpolated(alpha);
    this.cell.draw(ctx, player, pos.x, pos.y, time);
    ctx.restore();

    this.bg.drawVignette(ctx, w, h);
    this._drawTouchUi(ctx, input);
  }

  _drawTouchUi(ctx, input) {
    if (!input) return;
    const ui = input.touchUi();
    if (!ui.visible) return;
    const s = ui.stick;

    if (s.active) {
      const r = s.r;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(s.ox, s.oy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(180,255,225,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s.ox + s.dx * r, s.oy + s.dy * r, r * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(150,245,205,0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,255,232,0.8)';
      ctx.stroke();
      ctx.restore();
    }

    const c = ui.capture;
    ctx.save();
    ctx.globalAlpha = c.held ? 0.78 : 0.42;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(180,235,205,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,255,230,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(225,255,240,0.92)';
    ctx.font = `600 ${Math.max(11, c.r * 0.34)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ЕСТЬ', c.x, c.y);
    ctx.restore();

    const b = ui.boost;
    ctx.save();
    ctx.globalAlpha = b.held ? 0.55 : 0.3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(110,235,190,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,255,228,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = b.held ? 0.95 : 0.6;
    ctx.fillStyle = 'rgba(225,255,240,0.9)';
    ctx.beginPath();
    ctx.moveTo(b.x - b.r * 0.18, b.y - b.r * 0.3);
    ctx.lineTo(b.x + b.r * 0.26, b.y);
    ctx.lineTo(b.x - b.r * 0.18, b.y + b.r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
