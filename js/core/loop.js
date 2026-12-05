/**
 * Игровой цикл с фиксированным шагом симуляции.
 *
 * Симуляция идёт с постоянным dt (иначе ИИ и физика будут вести себя
 * по-разному на 60 и 144 Гц дисплеях), а отрисовка происходит каждый кадр
 * с интерполяцией по остатку времени.
 */
export function startLoop({ step, maxSteps, onStep, onRender }) {
  let acc = 0;
  let last = 0;
  let raf = 0;
  let running = false;
  let fpsFrames = 0;
  let fpsTime = 0;
  let fps = 0;

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);

    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;

    // Вкладка была в фоне или случился фриз — не разгоняем симуляцию.
    if (dt > 0.25) dt = 0.25;
    if (dt < 0) dt = 0;

    acc += dt;
    let steps = 0;
    while (acc >= step && steps < maxSteps) {
      onStep(step);
      acc -= step;
      steps++;
    }
    // Защита от «спирали смерти»: если не успеваем, долг сбрасываем.
    if (steps === maxSteps) acc = 0;

    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fps = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
    }

    onRender(acc / step, now / 1000, fps);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      acc = 0;
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    get fps() {
      return fps;
    },
  };
}
