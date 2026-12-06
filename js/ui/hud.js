/**
 * HUD на DOM, а не на canvas: текст остаётся резким на любом DPR,
 * а игровой холст не тратит кадр на набор текста.
 */
export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.statsEl = document.getElementById('stats');
    this.stageEl = document.getElementById('stage');
    this.zoneEl = document.getElementById('zone');
    this.debugEl = document.getElementById('debug');
    this.acc = 0;
    this.debug = false;
  }

  setDebug(on) {
    this.debug = on;
    document.body.classList.toggle('debug', on);
  }

  update(game, fps) {
    // Обновляем не чаще 8 раз в секунду — этого достаточно и дёшево.
    this.acc += 1 / Math.max(1, fps || 60);
    if (this.acc < 0.125) return;
    this.acc = 0;

    const p = game.player;
    const speed = Math.hypot(p.vx, p.vy);
    const stage = this._stageName(p.radius);

    this.stageEl.textContent = stage;
    this.statsEl.innerHTML =
      `<span class="stat"><b>${p.mass.toFixed(2)}</b><i>масса</i></span>` +
      `<span class="stat"><b>${Math.round(p.energy)}%</b><i>энергия</i></span>` +
      `<span class="stat"><b>${Math.round(p.radius * 2)}</b><i>мкм</i></span>` +
      `<span class="stat"><b>${Math.round(speed)}</b><i>скорость</i></span>` +
      `<span class="stat"><b>${game.population.count}</b><i>тел</i></span>` +
      `<span class="stat"><b>${Math.round(fps)}</b><i>fps</i></span>`;

    const zone = game.world.zoneAt(p.x, p.y);
    this.zoneEl.textContent = zone ? zone.type.name : 'открытая вода';
    if (p.capture.active) this.zoneEl.textContent += ' · поглощение';

    if (this.debug) {
      const census = [...game.population.census()]
        .map(([id, n]) => `${id} ${n}`)
        .join('  ');
      this.debugEl.textContent =
        `x ${p.x.toFixed(0)}  y ${p.y.toFixed(0)}\n` +
        `zoom ${game.camera.zoom.toFixed(2)}  r ${p.radius.toFixed(1)}\n` +
        `vx ${p.vx.toFixed(0)}  vy ${p.vy.toFixed(0)}\n` +
        `boost ${p.boost.toFixed(2)}  pts ${p.outline().length}\n` +
        `render ${game.renderMs.toFixed(2)} ms  bodies ${game.population.count}\n` +
        `contacts ${game.collisions.contacts}  checks ${game.collisions.checks}\n` +
        `${census}\n` +
        `grid ${game.population.grid.cells.size} cells  motes ${game.world.motes.length}`;
    }
  }

  _stageName(radius) {
    if (radius < 34) return 'стадия I · ювенильная клетка';
    if (radius < 58) return 'стадия II · молодая клетка';
    if (radius < 90) return 'стадия III · развитая клетка';
    if (radius < 140) return 'стадия IV · хищная клетка';
    return 'стадия V · доминирующая клетка';
  }
}
