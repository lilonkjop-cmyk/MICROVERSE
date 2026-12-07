import { TAU, traceClosedSpline } from '../core/math.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const angleDiff = (a, b) => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/**
 * Отрисовка живой клетки.
 *
 * Слои: внешнее свечение -> тень -> цитоплазма -> внутренняя глубина ->
 * гранулы -> вакуоли -> ядро -> мембрана -> блик.
 * Мембрана строится по тем же точкам, что отдаёт физика, поэтому форма
 * не расходится с коллизиями.
 *
 * Захват добычи: сама мембрана выпячивается ложноножкой к добыче и
 * обволакивает её (_wrapCapture), добыча втягивается внутрь и
 * растворяется в пищеварительной вакуоли.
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

  /**
   * Выпячивает мембрану в сторону удерживаемой добычи. Выступ покрывает
   * добычу целиком и сжимается вместе с ней, пока она уходит внутрь.
   */
  _wrapCapture(pts, player, R) {
    const cap = player.capture;
    if (!cap.active || !cap.target || cap.food || !(cap.progress > 0)) return;
    const tx = cap.targetX - player.x;
    const ty = cap.targetY - player.y;
    const d = Math.hypot(tx, ty);
    if (d < 0.5) return;
    const a = Math.atan2(ty, tx);
    const pr = cap.targetR || 4;

    const ext = smooth(0, 0.3, cap.progress);
    const add = Math.min(R * 2.2, Math.max(0, d + pr * 1.4 - R)) * ext;
    if (add < 0.05) return;
    const sigma = Math.min(0.8, Math.max(0.22, Math.atan2(pr * 1.6 + R * 0.22, Math.max(d, R * 0.7)) * 0.8));

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const da = angleDiff(p.a, a) / sigma;
      const g = Math.exp(-da * da);
      if (g < 0.01) continue;
      const len = Math.hypot(p.x, p.y) || 1;
      const k = 1 + (add * g) / len;
      p.x *= k;
      p.y *= k;
    }
  }

  draw(ctx, player, x, y, time) {
    const R = player.radius;
    const pts = player.outline(time);
    this._wrapCapture(pts, player, R);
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

    // 6а. Формирующаяся вакуоль вокруг втягиваемой добычи.
    const cap = player.capture;
    if (cap && cap.active && cap.target && !cap.food && cap.progress > 0.35) {
      const k = smooth(0.35, 0.95, cap.progress);
      const cx = cap.targetX - player.x;
      const cy = cap.targetY - player.y;
      const rr = ((cap.targetR || 4) * 1.5 + 1.5) * (1.35 - 0.35 * k);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, TAU);
      ctx.fillStyle = `rgba(190,255,225,${0.05 + 0.08 * k})`;
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, R * 0.025);
      ctx.strokeStyle = `rgba(220,255,238,${0.12 + 0.3 * k})`;
      ctx.stroke();
    }

    // 7. Проглоченная добыча в пищеварительной вакуоли: растворяется.
    if (cap && cap.active && cap.food) {
      const food = cap.food;
      const digest = cap.digestProgress || 0;
      const angle = cap.angle !== undefined
        ? cap.angle
        : Math.atan2(cap.targetY - player.y, cap.targetX - player.x);
      const orbit = R * (0.46 + digest * 0.06);
      const fx = Math.cos(angle) * orbit;
      const fy = Math.sin(angle) * orbit;
      const fr = Math.max(1.4, Math.min(R * 0.24, food.radius * 0.75) * (1 - digest * 0.7));
      ctx.beginPath();
      ctx.arc(fx, fy, fr * (1.35 + 0.06 * Math.sin(time * 4)), 0, TAU);
      ctx.fillStyle = 'rgba(220,255,235,0.12)';
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, R * 0.025);
      ctx.strokeStyle = 'rgba(220,255,238,0.32)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, TAU);
      ctx.fillStyle = food.color;
      ctx.globalAlpha = 1 - digest * 0.6;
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

    // Эволюционные органеллы: появляются только после покупки соответствующих узлов.
    const morph = player.morphology || new Set();
    if (morph.has('secondNucleus')) {
      const sx = -R * 0.38, sy = R * 0.36, sr = R * 0.17;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fillStyle = 'rgba(142,210,180,0.48)'; ctx.fill();
      ctx.lineWidth = Math.max(0.8, R * 0.02);
      ctx.strokeStyle = 'rgba(225,255,235,0.35)'; ctx.stroke();
    }
    if (morph.has('contractileVacuole') || morph.has('regenVacuole') || morph.has('acidVacuole')) {
      const phase = time * 0.7;
      const vx = Math.cos(phase) * R * 0.48, vy = Math.sin(phase * 0.8) * R * 0.42;
      const vr = R * (morph.has('contractileVacuole') ? 0.16 : 0.12);
      ctx.beginPath(); ctx.arc(vx, vy, vr * (1 + 0.08 * Math.sin(time * 2.4)), 0, TAU);
      ctx.fillStyle = morph.has('acidVacuole') ? 'rgba(230,190,130,0.26)' : 'rgba(130,220,245,0.22)';
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, R * 0.025);
      ctx.strokeStyle = 'rgba(205,250,255,0.42)'; ctx.stroke();
    }
    if (morph.has('filter')) {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(-R * 0.55, i * R * 0.18, R * 0.12, R * 0.045, -0.25, 0, TAU);
        ctx.strokeStyle = 'rgba(230,255,235,0.36)';
        ctx.lineWidth = Math.max(0.8, R * 0.025);
        ctx.stroke();
      }
    }
    if (morph.has('cytostome')) {
      const a = player.moveAngle;
      const x = Math.cos(a) * R * 0.72, y = Math.sin(a) * R * 0.72;
      ctx.beginPath(); ctx.ellipse(x, y, R * 0.12, R * 0.075, a, 0, TAU);
      ctx.fillStyle = 'rgba(12,55,55,0.42)'; ctx.fill();
      ctx.strokeStyle = 'rgba(220,255,235,0.42)'; ctx.lineWidth = Math.max(1, R * 0.03); ctx.stroke();
    }
    if (morph.has('detox')) {
      for (let i = 0; i < 5; i++) {
        const a = i * TAU / 5 + time * 0.12;
        ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48, R * 0.035, 0, TAU);
        ctx.fillStyle = 'rgba(235,210,135,0.62)'; ctx.fill();
      }
    }
    if (morph.has('specialOrganelles')) {
      for (let i = 0; i < 3; i++) {
        const a = time * (0.18 + i * 0.04) + i * TAU / 3;
        const ox = Math.cos(a) * R * 0.55, oy = Math.sin(a) * R * 0.55;
        ctx.beginPath(); ctx.ellipse(ox, oy, R * 0.075, R * 0.035, a, 0, TAU);
        ctx.fillStyle = 'rgba(244,210,155,0.36)'; ctx.fill();
      }
    }
    if (morph.has('sensorNodes') || morph.has('chemoreceptors') || morph.has('mechanoreceptors')) {
      const count = morph.has('sensorNodes') ? 8 : 4;
      for (let i = 0; i < count; i++) {
        const a = i / count * TAU + time * 0.035;
        const d = R * 0.88, x = Math.cos(a) * d, y = Math.sin(a) * d;
        ctx.beginPath(); ctx.arc(x, y, R * 0.045, 0, TAU);
        ctx.fillStyle = 'rgba(205,255,224,0.78)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * R * 0.11, y + Math.sin(a) * R * 0.11);
        ctx.strokeStyle = 'rgba(175,255,220,0.34)'; ctx.lineWidth = Math.max(0.8, R * 0.018); ctx.stroke();
      }
    }

    ctx.restore();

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
    if (morph.has('multiMembrane') || morph.has('armor')) {
      traceClosedSpline(ctx, pts);
      ctx.lineWidth = Math.max(1, R * 0.035);
      ctx.strokeStyle = morph.has('armor') ? 'rgba(180,225,220,0.42)' : 'rgba(210,255,235,0.3)';
      ctx.stroke();
    }
    if (morph.has('secondLobe') || morph.has('lobes')) {
      const side = R * 0.76;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(-R * 0.12, sign * side, R * 0.2, R * 0.34, sign * -0.35, 0, TAU);
        ctx.fillStyle = 'rgba(105,220,180,0.12)'; ctx.fill();
        ctx.lineWidth = Math.max(1, R * 0.035);
        ctx.strokeStyle = 'rgba(190,255,225,0.38)'; ctx.stroke();
      }
    }
    if (morph.has('cilia')) {
      const count = 18;
      ctx.lineWidth = Math.max(0.7, R * 0.018);
      ctx.strokeStyle = 'rgba(190,255,225,0.52)';
      for (let i = 0; i < count; i++) {
        const a = i / count * TAU, x = Math.cos(a) * R, y = Math.sin(a) * R;
        const wave = Math.sin(time * 5 + i * 1.7) * R * 0.035;
        ctx.beginPath(); ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * R * 0.13 - Math.sin(a) * wave, y + Math.sin(a) * R * 0.13 + Math.cos(a) * wave);
        ctx.stroke();
      }
    }
    if (morph.has('flagellum')) {
      const a = player.moveAngle + Math.PI;
      const bx = Math.cos(a) * R * 0.82, by = Math.sin(a) * R * 0.82;
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.cos(a + 0.8) * R * 0.55, by + Math.sin(a + 0.8) * R * 0.55,
        bx + Math.cos(a) * R * (1.12 + 0.08 * Math.sin(time * 3)), by + Math.sin(a) * R * (1.12 + 0.08 * Math.sin(time * 3)));
      ctx.strokeStyle = 'rgba(190,255,225,0.7)'; ctx.lineWidth = Math.max(1, R * 0.045); ctx.stroke();
    }
    if (morph.has('sensorBulges')) {
      for (const a of [-0.8, 0.8]) {
        const x = Math.cos(a) * R * 0.96, y = Math.sin(a) * R * 0.96;
        ctx.beginPath(); ctx.arc(x, y, R * 0.11, 0, TAU);
        ctx.fillStyle = 'rgba(180,255,220,0.2)'; ctx.fill();
        ctx.strokeStyle = 'rgba(220,255,235,0.65)'; ctx.lineWidth = Math.max(1, R * 0.035); ctx.stroke();
      }
    }

    // 10. Блик сверху слева — намёк на объём.
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.74, -2.45, -1.62);
    ctx.lineWidth = Math.max(1.6, R * 0.13);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(238,255,246,0.26)';
    ctx.stroke();

    ctx.restore();
  }
}
