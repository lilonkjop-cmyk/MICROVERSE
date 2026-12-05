import { Game } from './game.js';
import { startLoop } from './core/loop.js';
import { CONFIG } from './config.js';

function fatal(err) {
  const el = document.getElementById('fatal');
  if (!el) return;
  el.hidden = false;
  el.textContent =
    'MICROVERSE не запустился: ' + (err && err.message ? err.message : String(err));
}

try {
  const canvas = document.getElementById('scene');
  const game = new Game(canvas);
  window.__MICROVERSE__ = game;

  const loop = startLoop({
    step: CONFIG.sim.step,
    maxSteps: CONFIG.sim.maxSteps,
    onStep: (dt) => game.step(dt),
    onRender: (alpha, time, fps) => game.render(alpha, time, fps),
  });

  loop.start();
  document.body.classList.add('ready');

  // В фоновой вкладке не жжём батарею.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loop.stop();
    else loop.start();
  });
} catch (err) {
  console.error(err);
  fatal(err);
}
