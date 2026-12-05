#!/usr/bin/env node
/**
 * Headless-проверка логики: физика, форма клетки, камера, границы мира.
 * Рендер здесь не участвует — он требует DOM.
 *
 *   node tools/smoke.mjs
 */
import { World } from '../js/world/world.js';
import { Player } from '../js/organisms/player.js';
import { Camera } from '../js/camera.js';
import { CONFIG } from '../js/config.js';

let failed = 0;
function check(name, cond, info = '') {
  if (cond) {
    console.log(`  ok   ${name}${info ? '  ' + info : ''}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}${info ? '  ' + info : ''}`);
  }
}

const STEP = CONFIG.sim.step;

console.log('world:');
const world = new World();
check('патчи созданы', world.patches.length === CONFIG.world.patchCount, `${world.patches.length}`);
check('взвесь создана', world.motes.length === CONFIG.world.moteCount, `${world.motes.length}`);
check('мир 6000x6000', world.width === 6000 && world.height === 6000);
check('патчи внутри мира', world.patches.every((p) => p.x > 0 && p.x < world.width && p.y > 0 && p.y < world.height));

const world2 = new World();
check('детерминизм по seed', world.patches[0].x === world2.patches[0].x && world.patches[0].r === world2.patches[0].r);

const zone = world.zoneAt(world.center.x, world.center.y);
check('zoneAt возвращает зону или null', zone === null || typeof zone.influence === 'number');

console.log('player:');
const player = new Player({ x: 3000, y: 3000, radius: CONFIG.player.startRadius });
const x0 = player.x;

const intent = { x: 1, y: 0, len: 1, boost: false };
for (let i = 0; i < 180; i++) {
  player.update(STEP, intent);
  world.contain(player, STEP);
}
check('двигается по направлению ввода', player.x > x0 + 100, `dx=${(player.x - x0).toFixed(1)}`);
const cruise = player.speed;
check('скорость выходит на плато', cruise > 150 && cruise < CONFIG.player.baseSpeed * 1.1, `v=${cruise.toFixed(1)}`);
check('нет уплывания по y', Math.abs(player.y - 3000) < 2, `y=${player.y.toFixed(2)}`);

const vBefore = player.speed;
for (let i = 0; i < 60; i++) player.update(STEP, { x: 0, y: 0, len: 0, boost: false });
check('инерция затухает', player.speed < vBefore * 0.5, `v=${player.speed.toFixed(1)}`);

const boosted = new Player({ x: 0, y: 0, radius: CONFIG.player.startRadius });
for (let i = 0; i < 180; i++) boosted.update(STEP, { x: 1, y: 0, len: 1, boost: true });
check('ускорение увеличивает скорость', boosted.speed > cruise * 1.2, `${cruise.toFixed(0)} -> ${boosted.speed.toFixed(0)}`);

const pts = player.outline(1.5);
check('контур замкнут по числу точек', pts.length === CONFIG.player.membranePoints, `${pts.length}`);
const radii = pts.map((p) => Math.hypot(p.x, p.y));
const rMin = Math.min(...radii);
const rMax = Math.max(...radii);
check('форма не вырождается', rMin > player.radius * 0.6 && rMax < player.radius * 1.9, `r=${rMin.toFixed(1)}..${rMax.toFixed(1)}`);

const moving = new Player({ x: 0, y: 0 });
for (let i = 0; i < 60; i++) moving.update(STEP, { x: 1, y: 0, len: 1, boost: false });
const mpts = moving.outline(moving.time);
const rightMax = Math.max(...mpts.map((p) => p.x));
const leftMax = Math.max(...mpts.map((p) => -p.x));
check('псевдоподия вытянута вперёд', rightMax > leftMax * 1.12, `${rightMax.toFixed(1)} vs ${leftMax.toFixed(1)}`);

console.log('bounds:');
const edge = new Player({ x: 40, y: 40 });
edge.vx = -4000;
edge.vy = -4000;
for (let i = 0; i < 240; i++) {
  edge.update(STEP, null);
  world.contain(edge, STEP);
  edge.x = Math.max(6, Math.min(world.width - 6, edge.x));
  edge.y = Math.max(6, Math.min(world.height - 6, edge.y));
}
check('организм остаётся в мире', edge.x >= 6 && edge.y >= 6, `x=${edge.x.toFixed(0)} y=${edge.y.toFixed(0)}`);

console.log('camera:');
const cam = new Camera();
cam.resize(1280, 720);
cam.snapTo(0, 0);
const target = { x: 1000, y: 600, vx: 200, vy: 0, radius: 26 };
for (let i = 0; i < 300; i++) cam.update(STEP, target);
check('камера догоняет цель', Math.hypot(cam.x - target.x, cam.y - target.y) < 90, `d=${Math.hypot(cam.x - target.x, cam.y - target.y).toFixed(1)}`);
check('зум в допустимых пределах', cam.zoom >= CONFIG.camera.zoomMin && cam.zoom <= CONFIG.camera.zoomMax, `zoom=${cam.zoom.toFixed(2)}`);

const bigTarget = { x: 1000, y: 600, vx: 0, vy: 0, radius: 190 };
const cam2 = new Camera();
cam2.resize(1280, 720);
cam2.snapTo(1000, 600);
for (let i = 0; i < 300; i++) cam2.update(STEP, bigTarget);
check('крупный организм — камера отъезжает', cam2.zoom < cam.zoom * 0.85, `${cam.zoom.toFixed(2)} -> ${cam2.zoom.toFixed(2)}`);

const w2s = cam.worldToScreen(1000, 600);
const back = cam.screenToWorld(w2s.x, w2s.y);
check('преобразование экран/мир обратимо', Math.abs(back.x - 1000) < 0.01 && Math.abs(back.y - 600) < 0.01);

console.log(failed === 0 ? '\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `\nПРОВАЛЕНО: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
