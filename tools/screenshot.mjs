#!/usr/bin/env node
/**
 * Снимок игры через Chrome DevTools Protocol.
 *
 * Нужен для проверки рендера в headless-браузере: обычный `--screenshot`
 * зависает на бесконечном requestAnimationFrame, а CDP даёт контроль
 * над моментом кадра и доступ к диагностике страницы.
 *
 *   node tools/screenshot.mjs <url> <out.png> [w] [h] [waitMs]
 */
const [url = 'http://127.0.0.1:8123/', out = 'shot.png', w = '1280', h = '760', waitMs = '2600', preScript = ''] =
  process.argv.slice(2);
const CDP_PORT = Number(process.env.CDP_PORT || 9222);

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('нет вкладки для подключения');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('не удалось подключиться к CDP'));
  });

  let seq = 0;
  const pending = new Map();
  const events = [];

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  };

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: Number(w),
    height: Number(h),
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, Number(waitMs)));

  // Необязательный сценарий перед снимком (например, имитация нажатия клавиши).
  if (preScript) {
    const res = await send('Runtime.evaluate', {
      expression: preScript,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.result && res.result.value !== undefined) {
      console.log('EVAL', JSON.stringify(res.result.value));
    }
    await new Promise((r) => setTimeout(r, 1600));
  }

  const probe = await send('Runtime.evaluate', {
    expression: `(() => {
      const g = window.__MICROVERSE__;
      const el = (id) => document.getElementById(id);
      return JSON.stringify({
        booted: !!g,
        fatalShown: el('fatal').hidden === false,
        fatalText: el('fatal').textContent.slice(0, 200),
        stage: el('stage').textContent,
        stats: el('stats').textContent,
        zone: el('zone').textContent,
        canvas: [el('scene').width, el('scene').height],
        zoom: g ? +g.camera.zoom.toFixed(3) : null,
        player: g ? { x: +g.player.x.toFixed(1), y: +g.player.y.toFixed(1), r: g.player.radius } : null,
        patches: g ? g.world.patches.length : 0,
        motes: g ? g.world.motes.length : 0
      });
    })()`,
    returnByValue: true,
  });
  console.log('DIAG', probe.result.value);

  const errors = events.filter(
    (e) =>
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
  );
  if (errors.length) {
    console.log('ERRORS', JSON.stringify(errors).slice(0, 2500));
  } else {
    console.log('ERRORS none');
  }

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('WROTE', out);
  ws.close();
}

main().catch((err) => {
  console.error('FAIL', err.message);
  process.exit(1);
});
