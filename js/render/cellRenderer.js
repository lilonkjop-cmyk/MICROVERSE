import { TAU, traceClosedSpline } from '../core/math.js';

/**
 * Отрисовка живой клетки.
 *
 * Слои: внешнее свечение -> тень -> цитоплазма -> внутренняя глубина ->
 * гранулы -> вакуоли -> ядро -> мембрана -> блик.
 * Мембрана строится по тем же точкам, что отдаёт физика, поэтому форма
 * не расходится с коллизиями.
 */
export class CellRenderer {
  constructor() {
    this.glow = this._makeRadial(256, [
      [0, 'rgba(150,255,212,0.55)'],
      [0.4, 'rgba(110,235,190,0.16)'],
      [1, 'rgba(90,220,180,0)'],
    ]);
    this.shadow = this._makeRadial(256, [
      [0, 'rgba(0,10,14,0.55)'],
      [0.55, 'rgba(0,10,14,0.22)'],
      [1, 'rgba(0,10,14,0)'],
    ]);
  }

  _makeRadial(size, stops) {
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [pos, color] of stops) grad.addColorStop(pos, color);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return cv;
  }

  draw(ctx, player, x, y, time) {
    const R = player.radius;
    const pts = player.outline(time);
    const pulse = 0.5 + 0.5 * Math.sin(time * 1.9 + 0.7);

    ctx.save();
    ctx.translate(x, y);

    // 1. Внешнее свечение.
    const gs = R * (4.2 + pulse * 0.4);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.14 + pulse * 0.05 + player.boost * 0.24;
    ctx.drawImage(this.glow, -gs / 2, -gs / 2, gs, gs);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // 2. Мягкая тень — клетка «висит» в толще воды.
    const ss = R * 2.6;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this.shadow, -ss / 2 + R * 0.12, -ss / 2 + R * 0.24, ss, ss);
    ctx.globalAlpha = 1;

    // 3. Цитоплазма.
    traceClosedSpline(ctx, pts);
    const body = ctx.createRadialGradient(-R * 0.32, -R * 0.38, R * 0.05, 0, 0, R * 1.08);
    body.addColorStop(0, 'rgba(206,255,230,0.40)');
    body.addColorStop(0.45, 'rgba(120,226,190,0.24)');
    body.addColorStop(0.8, 'rgba(64,178,164,0.26)');
    body.addColorStop(1, 'rgba(40,140,140,0.34)');
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 4. Внутренняя глубина у мембраны.
    const depth = ctx.createRadialGradient(0, 0, R * 0.42, 0, 0, R * 1.02);
    depth.addColorStop(0, 'rgba(6,40,46,0)');
    depth.addColorStop(0.72, 'rgba(6,36,44,0.14)');
    depth.addColorStop(1, 'rgba(3,22,30,0.46)');
    ctx.fillStyle = depth;
    ctx.fillRect(-R * 1.6, -R * 1.6, R * 3.2, R * 3.2);

    // 5. Гранулы — мелкие включения в цитоплазме.
    for (let i = 0; i < player.granules.length; i++) {
      const gr = player.granules[i];
      const drift = Math.sin(time * gr.speed + gr.phase) * 0.03;
      const a = gr.angle + drift;
      const d = gr.dist * R * (1 + 0.015 * Math.sin(time * gr.speed * 0.7 + gr.phase));
      const gx = Math.cos(a) * d;
      const gy = Math.sin(a) * d;
      const rr = gr.size * (0.7 + R / 90);
      ctx.beginPath();
      ctx.arc(gx, gy, rr, 0, TAU);
      ctx.fillStyle = `rgba(216,255,238,${gr.alpha * 0.75})`;
      ctx.fill();
    }

    // 6. Пищеварительные вакуоли.
    for (const v of player.vacuoles) {
      const a = v.angle + time * v.speed * 0.28;
      const orbit = v.orbit * R;
      const wob = 1 + 0.05 * Math.sin(time * 0.9 + v.phase);
      const vx = Math.cos(a) * orbit * wob;
      const vy = Math.sin(a) * orbit * wob * 0.9;
      const vr = v.size * R;

      const vg = ctx.createRadialGradient(vx - vr * 0.3, vy - vr * 0.35, vr * 0.1, vx, vy, vr);
      vg.addColorStop(0, 'rgba(235,255,244,0.34)');
      vg.addColorStop(0.6, 'rgba(150,235,208,0.20)');
      vg.addColorStop(1, 'rgba(60,160,150,0.28)');
      ctx.beginPath();
      ctx.arc(vx, vy, vr, 0, TAU);
      ctx.fillStyle = vg;
      ctx.fill();
      ctx.lineWidth = Math.max(0.7, R * 0.02);
      ctx.strokeStyle = 'rgba(210,255,235,0.30)';
      ctx.stroke();

      // Содержимое вакуоли — перевариваемая органика.
      const fx = vx + Math.cos(v.phase + time * 0.3) * vr * 0.28;
      const fy = vy + Math.sin(v.phase * 1.7 + time * 0.24) * vr * 0.28;
      ctx.beginPath();
      ctx.arc(fx, fy, vr * 0.3 * (0.6 + v.filled * 0.7), 0, TAU);
      ctx.fillStyle = 'rgba(255,236,190,0.20)';
      ctx.fill();
    }

    // 7. Перевариваемая добыча внутри формирующейся пищеварительной вакуоли.
    if (player.capture?.active && player.capture.food) {
      const food = player.capture.food;
      const digest = player.capture.digestProgress || 0;
      const angle = Math.atan2(player.capture.targetY - player.y, player.capture.targetX - player.x);
      const orbit = R * (0.18 + digest * 0.12);
      const fx = Math.cos(angle) * orbit;
      const fy = Math.sin(angle) * orbit;
      const fr = Math.max(1.2, Math.min(R * 0.22, food.radius * 0.48) * (1 - digest * 0.58));
      ctx.beginPath();
      ctx.arc(fx, fy, fr * (1.18 + 0.06 * Math.sin(time * 4)), 0, TAU);
      ctx.fillStyle = 'rgba(220,255,235,0.12)';
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, R * 0.025);
      ctx.strokeStyle = 'rgba(220,255,238,0.32)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, TAU);
      ctx.fillStyle = food.color;
      ctx.globalAlpha = 1 - digest * 0.5;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 8. Ядро.
    const nx = player.nucleus.ox + Math.cos(time * 0.24 + player.nucleus.angle) * R * 0.04;
    const ny = player.nucleus.oy + Math.sin(time * 0.31 + player.nucleus.angle) * R * 0.04;
    const nr = R * 0.30;
    const ng = ctx.createRadialGradient(nx - nr * 0.3, ny - nr * 0.35, nr * 0.1, nx, ny, nr);
    ng.addColorStop(0, 'rgba(186,240,200,0.62)');
    ng.addColorStop(0.65, 'rgba(120,196,170,0.48)');
    ng.addColorStop(1, 'rgba(64,140,128,0.42)');
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, TAU);
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, R * 0.022);
    ctx.strokeStyle = 'rgba(220,255,232,0.26)';
    ctx.stroke();

    // Ядрышко.
    ctx.beginPath();
    ctx.arc(nx + nr * 0.28, ny - nr * 0.18, nr * 0.34, 0, TAU);
    ctx.fillStyle = 'rgba(52,118,104,0.55)';
    ctx.fill();

    ctx.restore();

    // 8. Псевдоподии захвата: два мягких отростка обхватывают добычу.
    if (player.capture?.active && player.capture.target) {
      const tx = player.capture.targetX - player.x;
      const ty = player.capture.targetY - player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 1) {
        const a = Math.atan2(ty, tx);
        const reach = Math.min(dist, R * (1.25 + player.capture.progress * 2.6));
        const spread = 0.38 + 0.22 * Math.sin(player.capture.phase);
        ctx.save();
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          const startA = a + side * spread;
          const sx = Math.cos(startA) * R * 0.78;
          const sy = Math.sin(startA) * R * 0.78;
          const ex = Math.cos(a) * reach + Math.cos(a + side * 0.24) * R * 0.18;
          const ey = Math.sin(a) * reach + Math.sin(a + side * 0.24) * R * 0.18;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(Math.cos(a + side * 0.5) * R * 1.5, Math.sin(a + side * 0.5) * R * 1.5, ex, ey);
          ctx.strokeStyle = 'rgba(175,255,218,0.22)';
          ctx.lineWidth = Math.max(4, R * 0.22);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(220,255,235,0.62)';
          ctx.lineWidth = Math.max(1.5, R * 0.07);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 9. Мембрана: тонкая светлая линия + мягкое свечение вокруг.
    traceClosedSpline(ctx, pts);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, R * 0.26);
    ctx.strokeStyle = 'rgba(120,240,195,0.09)';
    ctx.stroke();
    traceClosedSpline(ctx, pts);
    ctx.lineWidth = Math.max(1.5, R * 0.072);
    ctx.strokeStyle = 'rgba(198,255,228,0.62)';
    ctx.stroke();

    // 9. Блик сверху слева — намёк на объём.
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.74, -2.45, -1.62);
    ctx.lineWidth = Math.max(1.6, R * 0.13);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(238,255,246,0.26)';
    ctx.stroke();

    ctx.restore();
  }
}
