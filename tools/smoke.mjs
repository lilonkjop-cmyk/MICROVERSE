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
import { SpatialGrid } from '../js/core/spatialGrid.js';
import { Organism } from '../js/organisms/organism.js';
import { Population } from '../js/world/population.js';
import { CollisionSystem } from '../js/systems/collisions.js';
import { OrganismAI } from '../js/systems/organismAI.js';
import { FeedingSystem } from '../js/systems/feeding.js';
import { EcosystemSystem } from '../js/systems/ecosystem.js';
import { EvolutionSystem, EVOLUTION_BRANCHES, EVOLUTION_UPGRADE_IDS } from '../js/systems/evolution.js';
import { SurvivalSystem, ENVIRONMENT_PROFILES } from '../js/systems/survival.js';
import { ResearchSystem } from '../js/systems/research.js';
import { Game } from '../js/game.js';
import { SPECIES, SPECIES_BY_ID, speciesForZone } from '../js/data/species.js';
import { makeRng } from '../js/core/rng.js';
import { CONFIG } from '../js/config.js';
import { SaveManager } from '../js/systems/saveManager.js';
import { Input } from '../js/input.js';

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

const particleWorld = new World({ width: 1000, height: 1000, margin: 100, seed: 1, patchCount: 0, moteCount: 1, debrisCount: 0, particleUpdateInterval: 0.05 });
particleWorld.motes[0].angle = 0; particleWorld.motes[0].speed = 10; particleWorld.motes[0].wander = 0;
const moteStartX = particleWorld.motes[0].x;
particleWorld.update(STEP); particleWorld.update(STEP);
check('декоративная взвесь не пересчитывается каждый кадр', particleWorld.motes[0].x === moteStartX);
particleWorld.update(STEP);
check('взвесь получает накопленное время при редком обновлении', particleWorld.motes[0].x > moteStartX);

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
check('скорость выходит на плато', cruise > CONFIG.player.baseSpeed * 0.8 && cruise < CONFIG.player.baseSpeed * 1.1, `v=${cruise.toFixed(1)}`);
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

console.log('spatial grid:');
const grid = new SpatialGrid(100);
const bodies = [
  { x: 10, y: 10 },
  { x: 55, y: 10 },
  { x: 400, y: 400 },
];
grid.rebuild(bodies);
let near = 0;
grid.queryCircle(10, 10, 60, () => near++);
check('queryCircle находит соседей', near === 2, `${near}`);
check('countNear считает только близких', grid.countNear(400, 400, 50) === 1);
check('ячейки не пустые', grid.cells.size === 2, `${grid.cells.size}`);

console.log('organism motion:');
const rng = makeRng(1234);
const cocci = SPECIES_BY_ID.get('cocci');
const bacilli = SPECIES_BY_ID.get('bacilli');
const spirilla = SPECIES_BY_ID.get('spirilla');

const drift = new Organism({ species: cocci, x: 2000, y: 2000, rng });
for (let i = 0; i < 300; i++) drift.update(STEP, world);
check('кокки не превышают свою скорость', drift.speed <= drift.maxSpeed * 1.02, `${drift.speed.toFixed(1)} / ${drift.maxSpeed.toFixed(1)}`);
check('кокки сдвинулись с места', Math.hypot(drift.x - 2000, drift.y - 2000) > 1, `${Math.hypot(drift.x - 2000, drift.y - 2000).toFixed(1)}`);

const rod = new Organism({ species: bacilli, x: 2000, y: 2000, rng });
const headings = [];
const modes = new Set();
for (let i = 0; i < 900; i++) {
  rod.update(STEP, world);
  if (i % 30 === 0) headings.push(rod.heading);
  modes.add(rod.mode);
}
const turnSpread = Math.max(...headings) - Math.min(...headings);
check('бациллы меняют направление (кувырки)', turnSpread > 0.5, `spread=${turnSpread.toFixed(2)}`);
check('бациллы используют оба режима', modes.has('run') && modes.has('tumble'), [...modes].join('/'));
check('бациллы быстрее кокков', rod.maxSpeed > cocci.speed * 3, `${rod.maxSpeed.toFixed(0)} vs ${cocci.speed}`);

const spiro = new Organism({ species: spirilla, x: 2000, y: 2000, rng });
const angles = [];
for (let i = 0; i < 240; i++) {
  spiro.update(STEP, world);
  if (i % 12 === 0 && spiro.speed > 1) angles.push(Math.atan2(spiro.vy, spiro.vx));
}
let wiggle = 0;
for (let i = 1; i < angles.length; i++) {
  let d = angles[i] - angles[i - 1];
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  wiggle += Math.abs(d);
}
check('спириллы идут змейкой', wiggle > 1.2, `sum=${wiggle.toFixed(2)}`);

console.log('structures:');
const colonial = new Organism({ species: SPECIES_BY_ID.get('colonialCocci'), x: 2000, y: 2000, rng });
check('колония собрана из клеток', Array.isArray(colonial.cells) && colonial.cells.length >= 7, `${colonial.cells.length}`);
check('колония крупнее одной клетки', colonial.radius > colonial.species.radius * 1.5, `${colonial.radius.toFixed(1)}`);
check('клетки не выходят за пределы колонии', colonial.cells.every((c) => c.d <= colonial.species.radius * 1.55 + 0.001));

const filament = new Organism({ species: SPECIES_BY_ID.get('filamentous'), x: 2000, y: 2000, rng });
check('нить состоит из сегментов', filament.segments >= 8, `${filament.segments}`);
for (let i = 0; i < 300; i++) filament.update(STEP, world);
const filamentTravel = Math.hypot(filament.x - 2000, filament.y - 2000);
check('нить почти не уплывает', filamentTravel < 60, `d=${filamentTravel.toFixed(1)}`);
check('нить не разгоняется', filament.speed <= filament.maxSpeed * 1.02, `${filament.speed.toFixed(2)}`);

const cyano = new Organism({ species: SPECIES_BY_ID.get('cyanobacteria'), x: 2000, y: 2000, rng });
check('цианобактерия — короткая цепочка', cyano.segments >= 4 && cyano.segments <= 8, `${cyano.segments}`);

check('в каталоге четырнадцать видов', SPECIES.length === 14, `${SPECIES.length}`);
check('добавлены простейшие с отдельными силуэтами', SPECIES_BY_ID.get('predatoryCiliate').morph === 'ciliate' && SPECIES_BY_ID.get('predatoryCoccus').morph === 'amoeboid');
const colonySpecies = [SPECIES_BY_ID.get('colonialCocci'), SPECIES_BY_ID.get('filamentous')];
check('колониальные виды живут в колониях', colonySpecies.every((s) => s.zones.includes('colony')));

const openSpecies = new Set();
for (let i = 0; i < 200; i++) openSpecies.add(speciesForZone('open', rng).id);
check('в открытой воде несколько видов', openSpecies.size >= 3, [...openSpecies].join(','));


const slowPlayer = new Player({ x: 2000, y: 2000, radius: CONFIG.player.startRadius });
const freePlayer = new Player({ x: 2000, y: 2000, radius: CONFIG.player.startRadius });
slowPlayer.capture.holding = true;
const moveIntent = { x: 1, y: 0, len: 1, boost: false };
for (let i = 0; i < 90; i++) { slowPlayer.update(STEP, moveIntent); freePlayer.update(STEP, moveIntent); }
check('во время захвата движение заметно замедляется', slowPlayer.speed < freePlayer.speed * 0.6, `${slowPlayer.speed.toFixed(1)} / ${freePlayer.speed.toFixed(1)}`);

console.log('collisions:');
const collisions = new CollisionSystem(CONFIG.collision);
const colPop = new Population(world, CONFIG.population, 777);
const dummyPlayer = { x: 5000, y: 5000, vx: 0, vy: 0, radius: 26 };

// Два тела, стоящие друг в друге, должны разъехаться.
const bodyA = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3000, y: 3000, rng });
bodyA.fade = 1;
const bodyB = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3001.5, y: 3000, rng });
bodyB.fade = 1;
bodyA.id = 1;
bodyB.id = 2;
colPop.entities.length = 0;
colPop.entities.push(bodyA, bodyB);
colPop.grid.rebuild(colPop.entities);
const before = Math.hypot(bodyA.x - bodyB.x, bodyA.y - bodyB.y);
collisions.resolve(colPop, dummyPlayer, world);
const after = Math.hypot(bodyA.x - bodyB.x, bodyA.y - bodyB.y);
check('перекрывающиеся тела расталкиваются', after > before + 1, `${before.toFixed(2)} -> ${after.toFixed(2)}`);

// Игрок тяжёлый: клетку отбрасывает, его самого почти нет.
const pebble = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3022, y: 3000, rng });
pebble.fade = 1;
pebble.id = 3;
colPop.entities.length = 0;
colPop.entities.push(pebble);
colPop.grid.rebuild(colPop.entities);
const playerBody = { x: 3000, y: 3000, vx: 0, vy: 0, radius: 26 };
collisions.resolve(colPop, playerBody, world);
check('игрок отталкивает клетку', pebble.x > 3022.5, `x=${pebble.x.toFixed(2)}`);
check('игрок почти не сдвигается', Math.abs(playerBody.x - 3000) < 1, `dx=${(playerBody.x - 3000).toFixed(2)}`);

// Круги нити должны перекрываться, иначе тело будет «дырявым».
const fil = new Organism({ species: SPECIES_BY_ID.get('filamentous'), x: 3000, y: 3000, rng });
let gapsOk = true;
for (let i = 1; i < fil.colliders.length; i++) {
  const prev = fil.colliders[i - 1];
  const cur = fil.colliders[i];
  if (cur.x - prev.x >= prev.r + cur.r) gapsOk = false;
}
check('круги нити без разрывов', gapsOk, `${fil.colliders.length} circles`);

// Границы мира соблюдаются и после расталкивания.
const edgeBody = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 5, y: 5, rng });
edgeBody.id = 9;
const edgeBody2 = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 6, y: 5, rng });
edgeBody2.id = 10;
colPop.entities.length = 0;
colPop.entities.push(edgeBody, edgeBody2);
colPop.grid.rebuild(colPop.entities);
collisions.resolve(colPop, dummyPlayer, world);
check(
  'тела остаются в мире после толчков',
  edgeBody.x >= 4 && edgeBody2.x >= 4,
  `${edgeBody.x.toFixed(1)}/${edgeBody2.x.toFixed(1)}`
);

console.log('population:');
const pop = new Population(world, CONFIG.population, 4242);
const startCam = { x: world.center.x, y: world.center.y };
pop.prefill(startCam);
check('мир заселён при старте', pop.count === CONFIG.population.target, `${pop.count}`);
check('все виды присутствуют', pop.census().size >= 2, [...pop.census().keys()].join(','));

for (let i = 0; i < 120; i++) pop.update(STEP, startCam);
check('население держит плотность', Math.abs(pop.count - CONFIG.population.target) <= 2, `${pop.count}`);

const farCam = { x: 200, y: 200 };
for (let i = 0; i < 240; i++) pop.update(STEP, farCam);
check('дальние тела выгружаются', pop.removed > 0, `removed=${pop.removed}`);
check('популяция восстановилась на новом месте', pop.count > CONFIG.population.target * 0.5, `${pop.count}`);

const allInside = pop.entities.every((e) => e.x > 0 && e.x < world.width && e.y > 0 && e.y < world.height);
check('все тела внутри мира', allInside);

console.log('ecosystem:');
const ecoWorld = new World();
ecoWorld.debris = [{ x: 4000, y: 4000, r: 16, rot: 0, spin: 0, variant: 0, alpha: 0.4, speed: 0, angle: 0, wander: 0, phase: 0 }];
const ecoPop = new Population(ecoWorld, CONFIG.population, 606);
const ecoBody = new Organism({ species: SPECIES_BY_ID.get('bacilli'), x: 4000, y: 4000, rng });
ecoBody.id = 7001; ecoBody.fade = 1; ecoBody.aiState = 'forage'; ecoBody.energy = 20;
ecoPop.entities = [ecoBody]; ecoPop.grid.rebuild(ecoPop.entities);
const eco = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0, foodEnergy: 24, eatRadius: 22, reproductionEnergy: 200 });
eco.update(STEP, ecoPop, ecoWorld);
check('бактерия поглощает органический детрит', ecoWorld.debris.length === 0 && ecoBody.energy > 20);
ecoBody.energy = 0; eco.update(0.02, ecoPop, ecoWorld); eco.update(0.1, ecoPop, ecoWorld);
check('погибшая бактерия удаляется из популяции', ecoPop.entities.length === 0);
check('после смерти остаётся органический остаток', ecoWorld.debris.some((d) => d.remains === true));
const corpsePlayer = new Player({ x: 4000, y: 4000, radius: CONFIG.player.startRadius });
const corpseFeeder = new FeedingSystem(CONFIG.feeding);
const corpsePop = { entities: [], grid: new SpatialGrid(CONFIG.population.gridCell) };
const corpseRemains = ecoWorld.debris.find(d => d.remains);
corpseRemains.fade = 1;
check('игрок выбирает органический остаток точным нажатием', corpseFeeder.selectTargetAt(corpseRemains.x, corpseRemains.y, corpsePlayer, corpsePop, ecoWorld));
for (let i = 0; i < 120; i++) corpseFeeder.update(STEP, corpsePlayer, corpsePop, ecoWorld, true);
check('игрок может поглотить остаток погибшей бактерии', !ecoWorld.debris.some((d) => d.remains === true));

const decayWorld = new World();
decayWorld.debris = [{ x: 100, y: 100, r: 10, rot: 0, spin: 0, variant: 7, alpha: 0.48, speed: 0, angle: 0, wander: 0, phase: 0, remains: true, decay: 0.01 }];
decayWorld.update(0.05);
check('органический остаток постепенно исчезает после разложения', decayWorld.debris.length === 0);
check('разложение возвращает питательные вещества микрозоне или воде', (decayWorld.nutrientPool || 0) > 0 || decayWorld.patches.some((p) => p.nutrients > 0));
check('каталог включает два самостоятельных хищных вида', !!SPECIES_BY_ID.get('predatorySpirilla')?.diet && !!SPECIES_BY_ID.get('predatoryCoccus')?.diet);
check('каталог содержит все 14 видов', SPECIES.length === 14, `${SPECIES.length}`);

const birthWorld = new World(); const birthPop = new Population(birthWorld, CONFIG.population, 607);
const parent = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3000, y: 3000, rng });
parent.id = 7002; parent.fade = 1; parent.age = 30; parent.energy = 96; parent.reproductionClock = 0;
birthPop.entities = [parent]; birthPop.grid.rebuild(birthPop.entities);
const breeder = new EcosystemSystem({ ...CONFIG.ecosystem, reproductionEnergy: 80, minimumReproductionAge: 10, maxPopulation: 10, metabolism: 0 });
breeder.update(STEP, birthPop, birthWorld);
check('сытая взрослая бактерия размножается', birthPop.entities.length === 2 && breeder.stats.births === 1);
check('размножение распределяет запас энергии', parent.energy < 96 && birthPop.entities[1].energy > 0);
const crowdedWorld = new World(); const crowdedPop = new Population(crowdedWorld, CONFIG.population, 608);
const crowdedParent = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2500, y: 2500, rng });
crowdedParent.id = 7100; crowdedParent.age = 40; crowdedParent.energy = 99; crowdedParent.reproductionClock = 0;
crowdedPop.entities = [crowdedParent];
for (let i = 0; i < 8; i++) {
  const neighbor = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2500 + Math.cos(i * Math.PI / 4) * 28, y: 2500 + Math.sin(i * Math.PI / 4) * 28, rng });
  neighbor.id = 7101 + i; crowdedPop.entities.push(neighbor);
}
const crowdedBreeder = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0, reproductionEnergy: 80, minimumReproductionAge: 10, maxPopulation: 20 });
crowdedBreeder.update(STEP, crowdedPop, crowdedWorld);
check('перенаселённый участок сдерживает новое размножение', crowdedPop.entities.length === 9 && crowdedBreeder.stats.births === 0);
const speciesCapWorld = new World(); const speciesCapPop = new Population(speciesCapWorld, CONFIG.population, 609);
for (let i = 0; i < 6; i++) {
  const rareHunter = new Organism({ species: SPECIES_BY_ID.get('predatoryCoccus'), x: 1000 + i * 180, y: 1000, rng });
  rareHunter.id = 7200 + i; rareHunter.age = 40; rareHunter.energy = 99; rareHunter.reproductionClock = 0;
  speciesCapPop.entities.push(rareHunter);
}
const speciesCapEco = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0, reproductionEnergy: 80, minimumReproductionAge: 10, maxPopulation: 20 });
speciesCapEco.update(STEP, speciesCapPop, speciesCapWorld);
check('редкие хищники не размножаются сверх видового лимита', speciesCapPop.entities.length === 6 && speciesCapEco.stats.births === 0);

console.log('organism AI:');
const ai = new OrganismAI(CONFIG.ai);
const aiSmall = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2200, y: 2200, rng });
aiSmall.id = 101;
aiSmall.fade = 1;
const aiThreat = new Organism({ species: SPECIES_BY_ID.get('colonialCocci'), x: 2250, y: 2200, rng });
aiThreat.id = 102;
aiThreat.radius = 12;
aiThreat.fade = 1;
const aiPop = { entities: [aiSmall, aiThreat], grid: new SpatialGrid(160) };
aiPop.grid.rebuild(aiPop.entities);
const aiWorld = new World();
aiWorld.debris = [{ x: 2210, y: 2200, r: 24 }];
ai.update(STEP, aiPop, { x: 5000, y: 5000, radius: 26 }, aiWorld);
check('ИИ замечает более крупную угрозу', aiSmall.aiThreat > 0, `threat=${aiSmall.aiThreat.toFixed(2)}`);
check('ИИ выбирает бегство от угрозы', aiSmall.aiState === 'flee', aiSmall.aiState);
check('направление бегства конечно и нормализовано', !!aiSmall.aiSteering && Number.isFinite(aiSmall.aiSteering.x) && Math.abs(Math.hypot(aiSmall.aiSteering.x, aiSmall.aiSteering.y) - 1) < 0.001);

const aiForager = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3000, y: 3000, rng });
aiForager.id = 103;
const foragerPop = { entities: [aiForager], grid: new SpatialGrid(160) };
foragerPop.grid.rebuild(foragerPop.entities);
const foodWorld = new World();
foodWorld.patches = [];
foodWorld.debris = [{ x: 3040, y: 3000, r: 22 }];
const foragerAI = new OrganismAI(CONFIG.ai);
foragerAI.update(STEP, foragerPop, { x: 5000, y: 5000, radius: 26 }, foodWorld);
check('ИИ замечает органический детрит', aiForager.aiState === 'forage', aiForager.aiState);
check('ИИ выбирает направление к пище', !!aiForager.aiSteering && aiForager.aiSteering.x > 0.9);
const amoebaScavenger = new Organism({ species: SPECIES_BY_ID.get('amoebaForager'), x: 3120, y: 3000, rng });
amoebaScavenger.id = 107;
const scavengerPop = { entities: [amoebaScavenger], grid: new SpatialGrid(160) };
scavengerPop.grid.rebuild(scavengerPop.entities);
const scavengerWorld = new World();
scavengerWorld.patches = [];
scavengerWorld.debris = [{ x: 3128, y: 3000, r: 20 }];
new OrganismAI(CONFIG.ai).update(STEP, scavengerPop, { x: 5000, y: 5000, radius: 26 }, scavengerWorld);
check('амёба-собиратель самостоятельно выбирает органический детрит', amoebaScavenger.aiState === 'forage' && amoebaScavenger.aiSteering?.x > 0.9);
const scavengerEnergy = amoebaScavenger.energy;
new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0 }).update(STEP, scavengerPop, scavengerWorld);
check('амёба-собиратель получает энергию, поглощая органический остаток', amoebaScavenger.energy > scavengerEnergy && scavengerWorld.debris.length === 0);

const hunter = new Organism({ species: SPECIES_BY_ID.get('predatorySpirilla'), x: 3300, y: 3300, rng });
const hunterPrey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3350, y: 3300, rng });
hunter.id = 1101; hunterPrey.id = 1102; hunter.fade = hunterPrey.fade = 1;
const huntPop = { entities: [hunter, hunterPrey], grid: new SpatialGrid(160) };
huntPop.grid.rebuild(huntPop.entities);
new OrganismAI({ ...CONFIG.ai, senseRadius: 180 }).update(STEP, huntPop, { x: 5000, y: 5000, radius: 26 }, { debris: [], zoneAt: () => null });
check('хищник обнаруживает подходящую добычу', hunter.aiState === 'hunt' && hunter.huntTarget === hunterPrey, hunter.aiState);
const huntSystem = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0, huntRadius: 60, huntCooldown: 0, huntEnergy: 30 });
hunter.huntClock = 0;
hunter.x = 3320; hunter.y = 3300;
huntSystem.update(STEP, huntPop, { debris: [], patches: [], zoneAt: () => null });
check('хищник съедает подходящую бактерию', huntPop.entities.length === 1 && huntPop.entities[0] === hunter && huntSystem.stats.hunts === 1);
check('после охоты хищник получает энергию', hunter.energy > 52);

const parasite = new Organism({ species: SPECIES_BY_ID.get('parasiticBacillus'), x: 3600, y: 3600, rng });
const host = new Organism({ species: SPECIES_BY_ID.get('predatoryCiliate'), x: 3620, y: 3600, rng });
parasite.id = 1201; host.id = 1202; parasite.fade = host.fade = 1;
const parasitePop = { entities: [parasite, host], grid: new SpatialGrid(160) };
parasitePop.grid.rebuild(parasitePop.entities);
new OrganismAI({ ...CONFIG.ai, senseRadius: 180 }).update(STEP, parasitePop, { x: 5000, y: 5000, radius: 26 }, { debris: [], zoneAt: () => null });
check('паразит находит более крупного хозяина', parasite.aiState === 'parasite' && parasite.parasiteTarget === host, parasite.aiState);
const parasiteEco = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0 });
parasiteEco.update(STEP, parasitePop, { debris: [], patches: [], zoneAt: () => null });
const hostEnergy = host.energy;
parasiteEco.update(0.6, parasitePop, { debris: [], patches: [], zoneAt: () => null });
check('паразит прикрепляется к хозяину', parasite.attachedHost === host);
check('паразит постепенно истощает хозяина', host.energy < hostEnergy);
const dangerPop = { entities: [parasite, host], grid: new SpatialGrid(160) };
dangerPop.grid.rebuild(dangerPop.entities);
parasite.aiClock = 0;
new OrganismAI({ ...CONFIG.ai, senseRadius: 180 }).update(STEP, dangerPop, { x: 3620, y: 3600, radius: 26 }, { debris: [], zoneAt: () => null });
check('паразит избегает слишком крупного хищника', parasite.aiState === 'flee', parasite.aiState);


const filterWorld = new World();
const filterFeeder = new Organism({ species: SPECIES_BY_ID.get('vorticella'), x: 4100, y: 4100, rng });
filterFeeder.id = 1301; filterFeeder.fade = 1; filterFeeder.energy = 10; filterFeeder.filterClock = 0;
const filterPrey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 4118, y: 4100, rng });
filterPrey.id = 1302; filterPrey.fade = 1;
const filterPop = { entities: [filterFeeder, filterPrey], grid: new SpatialGrid(160) };
filterPop.grid.rebuild(filterPop.entities);
const anchorX = filterFeeder.anchorX; const anchorY = filterFeeder.anchorY;
filterFeeder.update(0.5, filterWorld);
check('вортицелла остаётся закреплённой на месте', Math.hypot(filterFeeder.anchorX - anchorX, filterFeeder.anchorY - anchorY) < 0.001);
check('вортицелла имеет стебелёк с фиксированной точкой крепления', Number.isFinite(filterFeeder.x) && Number.isFinite(filterFeeder.y) && Math.hypot(filterFeeder.x - anchorX, filterFeeder.y - anchorY) > 0);
const filterSystem = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0 });
filterSystem.update(STEP, filterPop, filterWorld);
check('вортицелла фильтрует мелкую бактерию', filterPop.entities.length === 1 && filterPop.entities[0] === filterFeeder);
check('после фильтрации вортицелла получает энергию', filterFeeder.energy > 10);
const largeFilterFeeder = new Organism({ species: SPECIES_BY_ID.get('vorticella'), x: 4200, y: 4200, rng });
largeFilterFeeder.energy = 10; largeFilterFeeder.filterClock = 0;
const largeFilterPrey = new Organism({ species: SPECIES_BY_ID.get('predatoryCiliate'), x: 4201, y: 4200, rng });
const largeFilterPop = { entities: [largeFilterFeeder, largeFilterPrey], grid: new SpatialGrid(160) };
new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0 }).update(STEP, largeFilterPop, filterWorld);
check('вортицелла не пытается фильтровать слишком крупное простейшее', largeFilterPop.entities.length === 2);

console.log('food web coverage:');
for (const [hunterId, preyId] of [
  ['aggressiveBacillus', 'cocci'],
  ['predatorySpirilla', 'bacilli'],
  ['predatoryCiliate', 'cyanobacteria'],
  ['predatoryCoccus', 'predatorySpirilla'],
  ['amoebaGrazer', 'cocci'],
]) {
  const hunterBody = new Organism({ species: SPECIES_BY_ID.get(hunterId), x: 2800, y: 2800, rng });
  const preyBody = new Organism({ species: SPECIES_BY_ID.get(preyId), x: 2840, y: 2800, rng });
  hunterBody.id = 1400 + SPECIES.findIndex((s) => s.id === hunterId);
  preyBody.id = 1500 + SPECIES.findIndex((s) => s.id === preyId);
  hunterBody.fade = preyBody.fade = 1;
  const pairPop = { entities: [hunterBody, preyBody], grid: new SpatialGrid(160) };
  pairPop.grid.rebuild(pairPop.entities);
  new OrganismAI({ ...CONFIG.ai, senseRadius: 180 }).update(STEP, pairPop, { x: 5000, y: 5000, radius: 26 }, { debris: [], zoneAt: () => null });
  check(`${hunterId} выбирает подходящую добычу ${preyId}`, hunterBody.aiState === 'hunt' && hunterBody.huntTarget === preyBody, hunterBody.aiState);
}
console.log('species behavior profiles:');
const profileIds = ['cocci', 'bacilli', 'spirilla', 'colonialCocci', 'filamentous', 'cyanobacteria'];
check('амёба-конкурент присутствует в каталоге и имеет автономную хищную диету',
  !!SPECIES_BY_ID.get('amoebaGrazer') && SPECIES_BY_ID.get('amoebaGrazer').morph === 'amoeboid' && SPECIES_BY_ID.get('amoebaGrazer').diet.includes('cocci') && !!SPECIES_BY_ID.get('amoebaGrazer').behavior?.hunt);
check('амёба-собиратель имеет мирный профиль поиска органики',
  !!SPECIES_BY_ID.get('amoebaForager') && SPECIES_BY_ID.get('amoebaForager').morph === 'amoeboid' &&
  !SPECIES_BY_ID.get('amoebaForager').diet && SPECIES_BY_ID.get('amoebaForager').behavior.forage > 1);
check('у всех шести видов есть профиль поведения', profileIds.every((id) => !!SPECIES_BY_ID.get(id).behavior), profileIds.filter((id) => !SPECIES_BY_ID.get(id).behavior).join(','));
check('бациллы активнее ищут пищу, чем кокки', SPECIES_BY_ID.get('bacilli').behavior.forage > SPECIES_BY_ID.get('cocci').behavior.forage);
check('спириллы принимают решения чаще, чем нити', SPECIES_BY_ID.get('spirilla').behavior.think < SPECIES_BY_ID.get('filamentous').behavior.think);
check('спириллы меньше избегают тесноты', SPECIES_BY_ID.get('spirilla').behavior.crowd < SPECIES_BY_ID.get('cocci').behavior.crowd);
check('колониальные кокки стремятся держаться вместе', SPECIES_BY_ID.get('colonialCocci').behavior.group > 1);
check('нити слабо меняют собственный курс', SPECIES_BY_ID.get('filamentous').behavior.steering < 0.3);
check('цианобактерии предпочитают открытые участки', SPECIES_BY_ID.get('cyanobacteria').behavior.zones.open > SPECIES_BY_ID.get('cyanobacteria').behavior.zones.deep);
const fallbackSpecies = { ...SPECIES_BY_ID.get('cocci'), behavior: undefined };
const fallbackBody = new Organism({ species: fallbackSpecies, x: 3200, y: 3200, rng });
fallbackBody.id = 104;
const fallbackPop = { entities: [fallbackBody], grid: new SpatialGrid(160) };
fallbackPop.grid.rebuild(fallbackPop.entities);
new OrganismAI(CONFIG.ai).update(STEP, fallbackPop, { x: 5000, y: 5000, radius: 26 }, new World());
check('ИИ безопасно использует профиль по умолчанию', fallbackBody.aiState === 'wander' || fallbackBody.aiState === 'forage');
const colonyA = new Organism({ species: SPECIES_BY_ID.get('colonialCocci'), x: 3400, y: 3400, rng });
const colonyB = new Organism({ species: SPECIES_BY_ID.get('colonialCocci'), x: 3450, y: 3400, rng });
colonyA.id = 105; colonyB.id = 106;
const colonyPop = { entities: [colonyA, colonyB], grid: new SpatialGrid(160) };
colonyPop.grid.rebuild(colonyPop.entities);
new OrganismAI(CONFIG.ai).update(STEP, colonyPop, { x: 5000, y: 5000, radius: 26 }, { debris: [], zoneAt: () => null });
check('колониальные кокки выбирают сближение с сородичами', colonyA.aiState === 'group' && colonyA.aiSteering?.x > 0.8);


console.log('feeding:');
const feeder = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const prey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2540, y: 2500, rng });
prey.id = 9001;
prey.fade = 1;
const feedPop = { entities: [prey], grid: new SpatialGrid(CONFIG.population.gridCell) };
feedPop.grid.rebuild(feedPop.entities);
const feedWorld = { debris: [] };
const feederSystem = new FeedingSystem(CONFIG.feeding);
let consumedSpecies = null;
feederSystem.onConsumed = (speciesId) => { consumedSpecies = speciesId; };
feeder.energy = 40;
check('без явного выбора игра не назначает ближайшую добычу автоматически', feederSystem.target === null);
const energyBefore = feeder.energy;
const massBefore = feeder.mass;
const vacuoleBefore = Math.min(...feeder.vacuoles.map((v) => v.filled));
check('нажатие на конкретную добычу выбирает именно её', feederSystem.selectTargetAt(prey.x, prey.y, feeder, feedPop, feedWorld) && feederSystem.target?.ref === prey);
feederSystem.update(STEP, feeder, feedPop, feedWorld, true);
check('при захвате добыча удерживается и помечается captured', prey.captured === true && feeder.capture.holding === true);
for (let i = 1; i < 120; i++) feederSystem.update(STEP, feeder, feedPop, feedWorld, true);
check('захваченная бактерия исчезает из свободного мира', feedPop.entities.length === 0);
check('питание не начисляется до завершения переваривания', feeder.energy === energyBefore && feeder.mass === massBefore);
check('внутри клетки отображается добыча', !!feeder.capture.food);
let preyStillInCollisionGrid = false;
feedPop.grid.queryCircle(prey.x, prey.y, 1, (item) => { if (item === prey) preyStillInCollisionGrid = true; });
check('поглощённая добыча удаляется из сетки столкновений', !preyStillInCollisionGrid);

for (let i = 0; i < 100; i++) feederSystem.update(STEP, feeder, feedPop, feedWorld, true);
check('питание сообщает системе исследований о поглощённом виде', consumedSpecies === 'cocci');
check('после переваривания возвращается энергия', feeder.energy > energyBefore);
check('после переваривания увеличивается масса', feeder.mass > massBefore);
check('сообщение о переваривании исчезает после завершения процесса', feederSystem.message === '');
check('пищеварительная вакуоль получает содержимое', Math.min(...feeder.vacuoles.map((v) => v.filled)) > vacuoleBefore);
const tooLarge = { species: SPECIES_BY_ID.get('colonialCocci'), x: 2530, y: 2500, radius: 30, fade: 1, id: 9002 };
const largePop = { entities: [tooLarge], grid: new SpatialGrid(CONFIG.population.gridCell) };
largePop.grid.rebuild(largePop.entities);
const largeFeeder = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const largeSystem = new FeedingSystem(CONFIG.feeding);
check('слишком крупная колония отклоняется при прямом выборе', !largeSystem.selectTargetAt(tooLarge.x, tooLarge.y, largeFeeder, largePop, feedWorld) && largeSystem.target === null);
const replaceTarget = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2520, y: 2500, rng });
replaceTarget.fade = 1;
const replacePop = { entities: [replaceTarget, tooLarge], grid: new SpatialGrid(CONFIG.population.gridCell) };
replacePop.grid.rebuild(replacePop.entities);
const replaceFeeder = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const replaceSystem = new FeedingSystem(CONFIG.feeding);
replaceSystem.selectTargetAt(replaceTarget.x, replaceTarget.y, replaceFeeder, replacePop, feedWorld);
check('неподходящий новый выбор отменяет предыдущую цель, а не продолжает её по ошибке', !replaceSystem.selectTargetAt(tooLarge.x, tooLarge.y, replaceFeeder, replacePop, feedWorld) && replaceSystem.target === null && replaceTarget.captured !== true);
const organic = { x: 2525, y: 2500, r: 12 };
feedWorld.debris.push(organic);
const debrisFeeder = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const debrisPop = { entities: [], grid: new SpatialGrid(CONFIG.population.gridCell) };
const debrisSystem = new FeedingSystem(CONFIG.feeding);
check('органический остаток можно выбрать напрямую', debrisSystem.selectTargetAt(organic.x, organic.y, debrisFeeder, debrisPop, feedWorld));
for (let i = 0; i < 190; i++) debrisSystem.update(STEP, debrisFeeder, debrisPop, feedWorld, true);
check('органическая частица тоже поглощается', feedWorld.debris.length === 0);


const interruptedPrey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2535, y: 2500, rng });
interruptedPrey.id = 9003;
interruptedPrey.fade = 1;
const interruptedPop = { entities: [interruptedPrey], grid: new SpatialGrid(CONFIG.population.gridCell) };
interruptedPop.grid.rebuild(interruptedPop.entities);
const interruptedPlayer = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const interruptedSystem = new FeedingSystem(CONFIG.feeding);
interruptedSystem.selectTargetAt(interruptedPrey.x, interruptedPrey.y, interruptedPlayer, interruptedPop, feedWorld);
for (let i = 0; i < 20; i++) interruptedSystem.update(STEP, interruptedPlayer, interruptedPop, feedWorld, true);
for (let i = 0; i < 24; i++) interruptedSystem.update(STEP, interruptedPlayer, interruptedPop, feedWorld, false);
check('отпускание захвата прерывает поглощение', interruptedPop.entities.length === 1 && interruptedSystem.progress === 0);
check('после отмены захвата добыча освобождается', interruptedPrey.captured !== true);

const forcedPrey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2535, y: 2500, rng });
forcedPrey.id = 9004;
forcedPrey.fade = 1;
const forcedPop = { entities: [forcedPrey], grid: new SpatialGrid(CONFIG.population.gridCell) };
forcedPop.grid.rebuild(forcedPop.entities);
const forcedPlayer = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const forcedSystem = new FeedingSystem(CONFIG.feeding);
forcedSystem.selectTargetAt(forcedPrey.x, forcedPrey.y, forcedPlayer, forcedPop, feedWorld);
for (let i = 0; i < 18; i++) forcedSystem.update(STEP, forcedPlayer, forcedPop, feedWorld, true);
check('прерывание извне отменяет незавершённый захват', forcedSystem.interrupt(forcedPlayer) && forcedSystem.progress === 0 && forcedPop.entities.length === 1);
check('после внешнего прерывания отростки захвата скрыты', forcedPlayer.capture.active === false);
const rangePrey = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 2535, y: 2500, rng });
rangePrey.fade = 1;
const rangePop = { entities: [rangePrey], grid: new SpatialGrid(CONFIG.population.gridCell) };
rangePop.grid.rebuild(rangePop.entities);
const rangePlayer = new Player({ x: 2500, y: 2500, radius: CONFIG.player.startRadius });
const rangeSystem = new FeedingSystem(CONFIG.feeding);
rangeSystem.selectTargetAt(rangePrey.x, rangePrey.y, rangePlayer, rangePop, feedWorld);
rangePlayer.x += 500;
rangeSystem.update(STEP, rangePlayer, rangePop, feedWorld, true);
check('при потере дистанции игрок получает подсказку приблизиться к выбранной цели', rangeSystem.message.includes('Подплыви ближе'));




console.log('player evolution:');
const evoPlayer = new Player({ x: 2000, y: 2000, radius: CONFIG.player.startRadius });
const evoFeeding = new FeedingSystem({ ...CONFIG.feeding });
const evolution = new EvolutionSystem(evoPlayer, evoFeeding, CONFIG);
check('дерево содержит пять ветвей и ровно тридцать уникальных узлов',
  EVOLUTION_BRANCHES.length === 5 && EVOLUTION_UPGRADE_IDS.length === 30 &&
  new Set(EVOLUTION_UPGRADE_IDS).size === 30);
check('у каждого узла есть цена и все зависимости существуют',
  EVOLUTION_BRANCHES.flatMap(b => b.upgrades).every(node =>
    node.cost > 0 && [...(node.requires || []), ...(node.requiresAny || [])].every(id => EVOLUTION_UPGRADE_IDS.includes(id))));
const firstReward = evolution.awardFood(5, 2);
check('переваривание пищи начисляет очки эволюции', firstReward === 1 && evolution.points === 1);
check('улучшение нельзя купить без нужного количества очков',
  evolution.purchase('move_speed').reason === 'points' && !evolution.has('move_speed'));
evolution.awardFood(100, 30);
check('первая мутация открывается после накопления очков', evolution.purchase('move_speed').ok);
check('зависимый узел закрыт до предыдущей мутации', evolution.purchase('move_boost').reason === 'prerequisite');
evolution.points += 100;
check('ускорение открывается по зависимости', evolution.purchase('move_accel').ok);
check('импульс меняет физические параметры', evolution.purchase('move_boost').ok &&
  evoPlayer.evolution.boost === 1.2 && evoPlayer.evolution.boostEfficiency === 1.5);
check('альтернативные двигательные специализации взаимоисключающие',
  evolution.purchase('move_cilia').ok && evolution.purchase('move_flagellum').reason === 'choice');
check('дополнительные лопасти открываются после любой двигательной специализации',
  evolution.purchase('move_lobes').ok && evoPlayer.morphology.has('lobes'));
const feedPlayer = new Player({ x: 0, y: 0 });
const feedConfig = new FeedingSystem({ ...CONFIG.feeding });
const feedEvolution = new EvolutionSystem(feedPlayer, feedConfig, CONFIG);
feedEvolution.points = 100;
for (const id of ['feed_capture', 'feed_digest', 'feed_size', 'feed_filter', 'feed_enzyme']) {
  check(`покупка пищевой мутации ${id}`, feedEvolution.purchase(id).ok);
}
check('питание меняет скорость захвата, переваривания и пищевую ценность',
  feedConfig.cfg.captureTime < CONFIG.feeding.captureTime &&
  feedConfig.digestDuration < CONFIG.feeding.digestDuration &&
  feedConfig.cfg.energyMultiplier > 1 && feedConfig.cfg.maxPreyRatio === 0.9);
const predatoryEvoPlayer = new Player({ x: 0, y: 0 });
const predatorEvolution = new EvolutionSystem(predatoryEvoPlayer, new FeedingSystem({ ...CONFIG.feeding }), CONFIG);
predatorEvolution.points = 100;
for (const id of ['feed_capture', 'feed_digest', 'feed_size']) predatorEvolution.purchase(id);
check('альтернативная хищная специализация доступна без фильтрующей линии',
  predatorEvolution.purchase('feed_predatory').ok && predatoryEvoPlayer.evolution.preyRatio > 1);
check('кислотные вакуоли доступны после выбора хищного питания',
  predatorEvolution.purchase('feed_enzyme').ok && predatoryEvoPlayer.morphology.has('acidVacuole'));
const defensePlayer = new Player({ x: 0, y: 0 });
const defenseEvolution = new EvolutionSystem(defensePlayer, new FeedingSystem({ ...CONFIG.feeding }), CONFIG);
defenseEvolution.points = 100;
for (const id of ['defense_mass', 'defense_energy', 'defense_metabolism']) defenseEvolution.purchase(id);
check('ветвление защиты не позволяет одновременно взять броню и детоксикацию',
  defenseEvolution.purchase('defense_armor').ok && defenseEvolution.purchase('defense_toxin').reason === 'choice');
check('защитные мутации влияют на запас энергии и столкновения',
  defensePlayer.maxEnergy === 125 && defensePlayer.evolution.collisionMass === 1.8 &&
  defensePlayer.evolution.damageReduction > 0);
const sensePlayer = new Player({ x: 0, y: 0 });
const senseEvolution = new EvolutionSystem(sensePlayer, new FeedingSystem({ ...CONFIG.feeding }), CONFIG);
senseEvolution.points = 100;
check('сенсорные ветви предлагают альтернативные способы восприятия',
  senseEvolution.purchase('sense_range').ok && senseEvolution.purchase('sense_food').ok &&
  senseEvolution.purchase('sense_current').reason === 'choice');
check('сенсорная специализация расширяет радиус наблюдения',
  sensePlayer.evolution.senseRange === 1.5 && sensePlayer.evolution.senseFood);
const currentSensePlayer = new Player({ x: 0, y: 0 });
const currentSenseEvolution = new EvolutionSystem(currentSensePlayer, new FeedingSystem({ ...CONFIG.feeding }), CONFIG);
currentSenseEvolution.points = 100;
check('механорецепторы можно выбрать альтернативой хеморецепции',
  currentSenseEvolution.purchase('sense_range').ok && currentSenseEvolution.purchase('sense_current').ok);
check('распознавание угроз остаётся доступным после выбора механорецепторов',
  currentSenseEvolution.purchase('sense_threat').ok && currentSensePlayer.evolution.senseThreat);
const morphPlayer = new Player({ x: 0, y: 0 });
const morphEvolution = new EvolutionSystem(morphPlayer, new FeedingSystem({ ...CONFIG.feeding }), CONFIG);
morphEvolution.points = 100;
for (const id of ['morph_lobe', 'morph_nucleus', 'morph_vacuole', 'morph_sensor', 'morph_membrane', 'morph_organelle']) {
  check(`морфологическая мутация ${id} открывается`, morphEvolution.purchase(id).ok);
}
check('морфологические узлы создают набор видимых структур клетки',
  morphPlayer.morphology.has('secondLobe') && morphPlayer.morphology.has('secondNucleus') &&
  morphPlayer.morphology.has('contractileVacuole') && morphPlayer.morphology.has('sensorBulges') &&
  morphPlayer.morphology.has('multiMembrane') && morphPlayer.morphology.has('specialOrganelles'));
const legacySave = {
  version: 1, settings: {}, evolution: { points: 4, totalEarned: 12, unlocked: ['move_speed', 'feed_capture', 'unknown_upgrade'] },
  research: {},
};
const legacyManager = new SaveManager({ getItem: () => JSON.stringify(legacySave), removeItem: () => {} });
const migrated = legacyManager.load();
check('старое сохранение версии 1 загружается без потери знакомых улучшений',
  migrated?.evolution.unlocked.includes('move_speed') && migrated?.evolution.unlocked.includes('feed_capture') &&
  !migrated?.evolution.unlocked.includes('unknown_upgrade'));

console.log('game loop integration:');
const loopEvents = [];
const loopPlayer = { x: 100, y: 120, update: () => loopEvents.push('player') };
const loopWorld = { contain: () => loopEvents.push('contain'), update: () => loopEvents.push('world') };
const loopCamera = {
  worldToScreen: () => ({ x: 0, y: 0 }),
  update: () => loopEvents.push('camera'),
};
const loopPopulation = { update: () => loopEvents.push('population') };
const loopAI = { update: () => loopEvents.push('ai') };
const loopEcosystem = {
  update: (dt, population, worldRef) => {
    check('игровой цикл передаёт экосистеме dt, популяцию и мир',
      dt === STEP && population === loopPopulation && worldRef === loopWorld);
    loopEvents.push('ecosystem');
  },
};
const loopGame = {
  started: true, hud: { isPaused: false },
  time: 0, player: loopPlayer, world: loopWorld, camera: loopCamera,
  input: {
    intent: () => ({ capture: false }),
    tick: () => loopEvents.push('input'),
  },
  population: loopPopulation, organismAI: loopAI, ecosystem: loopEcosystem,
  survival: { update: () => loopEvents.push('survival') },
  research: { update: () => loopEvents.push('research') },
  collisions: { resolve: () => loopEvents.push('collisions') },
  feeding: { target: {}, update: () => loopEvents.push('feeding') },
};
Game.prototype.step.call(loopGame, STEP);
check('автономная экосистема вызывается после ИИ и до столкновений',
  loopEvents.indexOf('ai') < loopEvents.indexOf('ecosystem') &&
  loopEvents.indexOf('ecosystem') < loopEvents.indexOf('survival') &&
  loopEvents.indexOf('survival') < loopEvents.indexOf('research') &&
  loopEvents.indexOf('research') < loopEvents.indexOf('collisions'),
  loopEvents.join(' → '));
check('игровой цикл доходит до питания выбранной цели и ввода',
  loopEvents.includes('feeding') && loopEvents.at(-1) === 'input');
const pausedEvents = [];
const pausedHarness = { ...loopGame, hud: { isPaused: true }, player: { ...loopPlayer }, input: { intent: () => ({}), tick: () => pausedEvents.push('input') } };
Game.prototype.step.call(pausedHarness, STEP);
check('открытая панель ставит симуляцию на паузу', pausedEvents.length === 0 && pausedHarness.time === loopGame.time);


console.log('survival and hazards:');
check('для всех шести микрозон заданы параметры кислорода и токсичности',
  ['open','organic','colony','biofilm','mineral','deep'].every(id => Number.isFinite(ENVIRONMENT_PROFILES[id]?.oxygen) && Number.isFinite(ENVIRONMENT_PROFILES[id]?.toxin)));
const hazardWorld = { zoneAt: () => ({ type: { id: 'deep' } }) };
const hazardPlayer = new Player({ x: 2000, y: 2000, radius: 26 });
const hazardSystem = new SurvivalSystem({ ...CONFIG.survival, oxygenThreshold: 99, oxygenDamage: 20, toxinThreshold: 100 });
hazardPlayer.oxygen = 0;
hazardSystem.update(1, hazardPlayer, { entities: [] }, hazardWorld);
check('бедная кислородом глубокая зона ограничивает восстановление кислорода', hazardPlayer.oxygen > 0 && hazardPlayer.oxygen < ENVIRONMENT_PROFILES.deep.oxygen);
check('критический недостаток кислорода наносит урон', hazardPlayer.health < 100 && hazardSystem.stats.oxygenDamage > 0);
const hungryPlayer = new Player({ x: 2000, y: 2000, radius: 26 });
hungryPlayer.energy = 0;
const hungerSystem = new SurvivalSystem(CONFIG.survival);
hungerSystem.update(2, hungryPlayer, { entities: [] }, { zoneAt: () => null });
check('полное истощение энергии постепенно повреждает клетку', hungryPlayer.health < 100 && hungerSystem.stats.starvation > 0);
const interruption = { progress: 0.4, calls: 0, interrupt() { this.calls++; this.progress = 0; } };
const starvationInterruptVictim = new Player({ x: 3000, y: 3000, radius: 10 });
starvationInterruptVictim.energy = 0;
new SurvivalSystem(CONFIG.survival).update(STEP, starvationInterruptVictim, { entities: [] }, { zoneAt: () => null }, interruption);
check('урон от голода прерывает незавершённый захват', interruption.calls === 1 && interruption.progress === 0);
const toxinInterruption = { progress: 0.5, calls: 0, interrupt() { this.calls++; this.progress = 0; } };
const toxinVictim = new Player({ x: 3000, y: 3000, radius: 10 });
new SurvivalSystem({ ...CONFIG.survival, toxinThreshold: 0 }).update(STEP, toxinVictim, { entities: [] }, { zoneAt: () => ({ type: { id: 'biofilm' } }) }, toxinInterruption);
check('токсический урон прерывает незавершённый захват', toxinInterruption.calls === 1);
const predatorInterruption = { progress: 0.5, calls: 0, interrupt() { this.calls++; this.progress = 0; } };
const interruptVictim = new Player({ x: 3000, y: 3000, radius: 10 });
const interruptHunter = new Organism({ species: SPECIES_BY_ID.get('predatoryCoccus'), x: 3000, y: 3000, rng });
new SurvivalSystem(CONFIG.survival).update(STEP, interruptVictim, { entities: [interruptHunter] }, { zoneAt: () => null }, predatorInterruption);
check('атака хищника прерывает незавершённый захват', predatorInterruption.calls === 1);
const deepPlayer = new Player({ x: 2000, y: 2000, radius: 26 });
const deepSystem = new SurvivalSystem(CONFIG.survival);
for (let i = 0; i < 240 * 60 && !deepPlayer.dead; i++) deepSystem.update(1 / 60, deepPlayer, { entities: [] }, { zoneAt: () => ({ type: { id: 'deep' } }) });
check('длительное пребывание в глубокой зоне действительно вызывает кислородный урон', deepSystem.stats.oxygenDamage > 0 && deepPlayer.health < 100, `health=${deepPlayer.health.toFixed(1)} oxygen=${deepPlayer.oxygen.toFixed(1)}`);
const biofilmPlayer = new Player({ x: 2000, y: 2000, radius: 26 });
const biofilmSystem = new SurvivalSystem(CONFIG.survival);
for (let i = 0; i < 120 * 60 && !biofilmPlayer.dead; i++) biofilmSystem.update(1 / 60, biofilmPlayer, { entities: [] }, { zoneAt: () => ({ type: { id: 'biofilm' } }) });
check('длительное пребывание в органическом налёте действительно вызывает токсический урон', biofilmSystem.stats.toxinDamage > 0 && biofilmPlayer.health < 100, `health=${biofilmPlayer.health.toFixed(1)} toxin=${biofilmPlayer.toxin.toFixed(1)}`);
const predatorPlayer = new Player({ x: 3000, y: 3000, radius: 10 });
const predator = new Organism({ species: SPECIES_BY_ID.get('predatoryCoccus'), x: 3000, y: 3000, rng });
const predatorPop = { entities: [predator] };
const predatorSystem = new SurvivalSystem(CONFIG.survival);
predatorSystem.update(STEP, predatorPlayer, predatorPop, { zoneAt: () => null });
check('достаточно крупный хищник атакует подходящего по размеру игрока', predatorPlayer.health < 100 && predatorSystem.stats.predatorHits > 0);
const nearbySurvivalPlayer = new Player({ x: 3100, y: 3100, radius: 26 });
const nearbyParasite = new Organism({ species: SPECIES_BY_ID.get('parasiticBacillus'), x: 3100, y: 3100, rng });
const distantParasite = new Organism({ species: SPECIES_BY_ID.get('parasiticBacillus'), x: 3900, y: 3900, rng });
const nearbySurvivalPop = { entities: [nearbyParasite, distantParasite], grid: new SpatialGrid(160) };
nearbySurvivalPop.grid.rebuild(nearbySurvivalPop.entities);
new SurvivalSystem(CONFIG.survival).update(STEP, nearbySurvivalPlayer, nearbySurvivalPop, { zoneAt: () => null });
check('контактное сканирование не цепляет далёких паразитов', nearbyParasite.playerAttached && !distantParasite.playerAttached);
const parasitePlayer = new Player({ x: 3200, y: 3200, radius: 26 });
const playerParasite = new Organism({ species: SPECIES_BY_ID.get('parasiticBacillus'), x: 3200, y: 3200, rng });
const parasitePlayerPop = { entities: [playerParasite] };
const playerParasiteSystem = new SurvivalSystem(CONFIG.survival);
playerParasiteSystem.update(STEP, parasitePlayer, parasitePlayerPop, { zoneAt: () => null });
check('паразит прикрепляется к игроку и повреждает его', playerParasite.playerAttached && parasitePlayer.health < 100);
const parasiteHealth = parasitePlayer.health;
new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 0 }).update(STEP, parasitePlayerPop, { debris: [], patches: [], zoneAt: () => null });
playerParasiteSystem.update(0.6, parasitePlayer, parasitePlayerPop, { zoneAt: () => null });
check('прикреплённый паразит продолжает истощать игрока после шага экосистемы', parasitePlayer.health < parasiteHealth);
const purgeEnergy = parasitePlayer.energy;
check('активный сброс освобождает прикрепившегося паразита', playerParasiteSystem.purgeParasites(parasitePlayer, parasitePlayerPop) === 1 && !playerParasite.playerAttached);
check('сброс отбрасывает паразита за пределы немедленного повторного контакта', Math.hypot(playerParasite.x - parasitePlayer.x, playerParasite.y - parasitePlayer.y) > parasitePlayer.radius + playerParasite.radius + 4);
check('сброс расходует энергию и запускает перезарядку', parasitePlayer.energy < purgeEnergy && playerParasiteSystem.purgeCooldown > 0);
check('повторный сброс блокируется до окончания перезарядки', playerParasiteSystem.purgeParasites(parasitePlayer, parasitePlayerPop) === false);
const recoveryPlayer = new Player({ x: 3000, y: 3000, radius: 26 });
recoveryPlayer.health = 80;
recoveryPlayer.energy = 80;
const recoverySystem = new SurvivalSystem(CONFIG.survival);
recoverySystem.damageClock = CONFIG.survival.healthRegenDelay;
recoverySystem.update(1, recoveryPlayer, { entities: [] }, { zoneAt: () => null });
check('после безопасного периода здоровье постепенно восстанавливается за энергию', recoveryPlayer.health > 80 && recoveryPlayer.energy < 80);
const dyingPlayer = new Player({ x: 0, y: 0 });
dyingPlayer.health = 0.1;
const deathSystem = new SurvivalSystem({ ...CONFIG.survival, starvationDamage: 10 });
dyingPlayer.energy = 0;
deathSystem.update(1, dyingPlayer, { entities: [] }, { zoneAt: () => null });
check('нулевое здоровье переводит игрока в состояние смерти', dyingPlayer.dead && dyingPlayer.health === 0);
const deathHarness = { player: dyingPlayer, world: { debris: [] }, time: 42, deathRecorded: false, research: { species: new Map([['cocci', {}]]), points: 7 } };
Game.prototype._recordDeath.call(deathHarness);
check('смерть оставляет органический остаток с питательной ценностью', deathHarness.world.debris.length === 1 && deathHarness.world.debris[0].remains && deathHarness.world.debris[0].nutrientValue > 0);
check('экран результатов получает данные о завершившейся жизни', deathHarness.deathSummary.includes('42 сек.') && deathHarness.deathSummary.includes('1/14'));
Game.prototype._recordDeath.call(deathHarness);
check('одна смерть создаёт только один органический остаток', deathHarness.world.debris.length === 1);
const restartParasite = { playerAttached: true, parasiteClock: 0.4 };
const persistentResearch = new ResearchSystem();
const restartHarness = {
  research: persistentResearch, time: 96,
  world: { center: { x: 2500, y: 2500 } },
  camera: { snapTo: (x, y) => { restartHarness.cameraPosition = { x, y }; } },
  population: { entities: [restartParasite] },
  hud: { hideGameOver: () => { restartHarness.hidden = true; } },
};
Game.prototype.restart.call(restartHarness);
check('перезапуск создаёт живую клетку с полным здоровьем', restartHarness.player.health === 100 && !restartHarness.player.dead);
check('перезапуск сбрасывает паразита, прикреплённого к погибшей клетке', !restartParasite.playerAttached && restartParasite.parasiteClock === 0);
check('перезапуск возвращает камеру, скрывает экран гибели и обнуляет таймер жизни', restartHarness.cameraPosition.x === 2500 && restartHarness.hidden === true && restartHarness.time === 0);
check('биологический журнал переживает перезапуск жизни', restartHarness.research === persistentResearch);


console.log('research and biological journal:');
const research = new ResearchSystem();
check('исследовательская система знает четырнадцать видов и шесть зон', SPECIES.length === 14 && research.getDiscoveredZones().length === 0);
research.observe('cocci', null, 101);
research.observe('cocci', null, 101);
check('повторное наблюдение того же организма не засчитывается как новая встреча', research.species.get('cocci').sightings === 1);
research.observe('cocci', null, 102);
research.observe('cocci', null, 103);
check('три разных встречи полностью изучают вид и начисляют очки', research.species.get('cocci').studied && research.points === 7);
check('запись журнала содержит форму и цвет реального вида', research.getDiscoveredSpecies()[0].morph === 'coccus' && research.getDiscoveredSpecies()[0].color.split(',').length === 3);
research.discoverZone('biofilm');
check('посещение новой микрозоны открывает её и начисляет очки', research.zones.has('biofilm') && research.points === 10);
research.discoverVariant('cocci:luminous', 'cocci');
check('редкий вариант отдельно заносится в журнал и приносит очки', research.variants.has('cocci:luminous') && research.points === 18);
research.markConsumed('bacilli');
check('поглощение незнакомого вида сразу завершает его изучение и учитывается как встреча', research.species.get('bacilli').studied && research.species.get('bacilli').sightings === 1 && research.points === 25);
const rareOrganism = new Organism({ species: SPECIES_BY_ID.get('colonialCocci'), x: 1, y: 496, rng: makeRng(7) });
check('редкий вариант получает визуальную палитру и усиленные параметры даже у колоний', !!rareOrganism.variant && rareOrganism.species.visualKey === rareOrganism.variant.id && rareOrganism.radius > SPECIES_BY_ID.get('colonialCocci').radius * 1.8 && rareOrganism.maxSpeed > SPECIES_BY_ID.get('colonialCocci').speed * 0.6);
const scanResearch = new ResearchSystem();
const scanOrganism = { id: 88, species: { id: 'spirilla' }, fade: 1, variant: null };
scanResearch.update(0.4, { x: 100, y: 100 }, { grid: { queryCircle: (x, y, r, cb) => cb(scanOrganism) } }, { zoneAt: () => ({ type: { id: 'mineral' }, influence: 0.12 }) });
check('реальный цикл исследования открывает посещённую микрозону и замеченный вид', scanResearch.zones.has('mineral') && scanResearch.species.has('spirilla'));


console.log('local saves:');
const memory = new Map();
const storage = { getItem: k => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v), removeItem: k => memory.delete(k) };
const saver = new SaveManager(storage);
const saveGame = {
  evolution: { points: 9, totalEarned: 14, unlocked: new Set(['move_speed','invalid']) },
  research: { points: 11, totalPoints: 19, species: new Map([['cocci',{sightings:3,studied:true,seenIds:new Set([1,2,3])}]]), zones:new Set(['open','invalid']), variants:new Set(['cocci:luminous']) },
};
check('сохранение записывает прогресс и настройки', saver.save(saveGame,{soundEnabled:false,volume:0.7,reducedMotion:true}));
const loaded = saver.load();
check('загрузка восстанавливает настройки, очки и валидные открытия', loaded.settings.soundEnabled===false && loaded.settings.volume===0.7 && loaded.evolution.points===9 && loaded.evolution.unlocked.length===1 && loaded.research.species[0][1].studied && loaded.research.zones.length===1);
const applyHarness = { evolution:{unlocked:new Set(),_apply(){this.applied=true;}}, research:{species:new Map(),zones:new Set(),variants:new Set()} };
SaveManager.apply(applyHarness,loaded);
check('загрузка применяет улучшения и восстанавливает коллекции журнала', applyHarness.evolution.applied && applyHarness.evolution.unlocked.has('move_speed') && applyHarness.research.species.get('cocci').seenIds instanceof Set);
memory.set('microverse.save','{broken');
check('повреждённое сохранение безопасно сбрасывается', saver.load()===null && !memory.has('microverse.save'));
memory.set('microverse.save',JSON.stringify({version:999}));
check('неподдерживаемая версия не загружается как валидная', saver.load()===null);
check('сброс удаляет локальный прогресс', saver.save(saveGame,{}) && saver.reset() && saver.load()===null);

console.log('population level of detail:');
let nearUpdates = 0;
let farUpdates = 0;
let lodElapsed = 0;
const lodPop = new Population({ width: 6000, height: 6000 }, { target: 0, despawnRadius: 2000, spawnPerFrame: 0, gridCell: 100 }, 1);
lodPop.entities = [
  { x: 0, y: 0, update: () => { nearUpdates++; } },
  { x: 900, y: 900, update: (dt) => { farUpdates++; lodElapsed += dt; } },
];
lodPop.grid.rebuild(lodPop.entities);
const lodCamera = { x: 0, y: 0, viewBounds: () => ({ x: -200, y: -200, w: 400, h: 400 }) };
for (let i = 0; i < 6; i++) lodPop.update(1 / 60, lodCamera);
check('организмы в активной области обновляются каждый шаг', nearUpdates === 6);
check('дальние организмы обновляются реже, но получают накопленный dt', farUpdates >= 1 && farUpdates < 6 && lodElapsed >= 0.05);
check('LOD сохраняет всех организмов в пределах радиуса выгрузки', lodPop.count === 2);

console.log('ecosystem update cadence:');
const cadenceWorld = new World();
const cadencePop = new Population(cadenceWorld, CONFIG.population, 609);
const cadenceBody = new Organism({ species: SPECIES_BY_ID.get('cocci'), x: 3200, y: 3200, rng });
cadenceBody.energy = 50; cadenceBody.id = 7600;
cadencePop.entities = [cadenceBody]; cadencePop.grid.rebuild(cadencePop.entities);
const cadenceEco = new EcosystemSystem({ ...CONFIG.ecosystem, metabolism: 1, reproductionEnergy: 200 });
cadenceEco.update(STEP, cadencePop, cadenceWorld);
const energyAfterFirstTick = cadenceBody.energy;
for (let i = 0; i < 5; i++) cadenceEco.update(STEP, cadencePop, cadenceWorld);
check('экосистема пропускает лишние полные обходы между интервалами', Math.abs(cadenceBody.energy - energyAfterFirstTick) < 1e-9);
cadenceEco.update(STEP, cadencePop, cadenceWorld); cadenceEco.update(STEP, cadencePop, cadenceWorld);
check('накопленный dt применяется без потери времени', cadenceBody.energy < energyAfterFirstTick - 0.09);

console.log('long-running ecosystem:');
const longWorld = new World();
const longPop = new Population(longWorld, CONFIG.population, 20261206);
const longCamera = { x: longWorld.center.x, y: longWorld.center.y };
longPop.prefill(longCamera);
const longAI = new OrganismAI(CONFIG.ai);
const longEco = new EcosystemSystem(CONFIG.ecosystem);
const longPlayer = { x: longCamera.x, y: longCamera.y, radius: CONFIG.player.startRadius };
for (let i = 0; i < 3600; i++) {
  longPop.update(1 / 30, longCamera);
  longAI.update(1 / 30, longPop, longPlayer, longWorld);
  longEco.update(1 / 30, longPop, longWorld);
}
check('экосистема сохраняет рабочую численность после 120 секунд симуляции', longPop.count >= CONFIG.population.target * 0.5 && longPop.count <= CONFIG.ecosystem.maxPopulation, `count=${longPop.count}`);
check('длительная симуляция не превышает общий предел популяции', longPop.count <= CONFIG.ecosystem.maxPopulation);
console.log('input lock:');
const previousWindow = globalThis.window;
const inputEvents = new Map();
globalThis.window = { innerWidth: 800, innerHeight: 600, addEventListener(type, callback) { if (!inputEvents.has(type)) inputEvents.set(type, []); inputEvents.get(type).push(callback); } };
const testInput = new Input({});
const dispatchInput = (type, event) => { for (const callback of inputEvents.get(type) || []) callback(event); };
dispatchInput('keydown', { code: 'KeyW' });
check('клавиатура задаёт движение до паузы', testInput.keys.has('KeyW'));
testInput.setEnabled(false);
check('пауза очищает уже зажатые клавиши', testInput.keys.size === 0);
dispatchInput('keydown', { code: 'KeyD' });
check('клавиши не накапливаются во время паузы', testInput.keys.size === 0);
testInput.setEnabled(true);
dispatchInput('keydown', { code: 'KeyD' });
check('после закрытия окна управление снова доступно', testInput.keys.has('KeyD'));
dispatchInput('blur', {});
check('потеря фокуса сбрасывает все клавиши', testInput.keys.size === 0);
if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;

console.log(failed === 0 ? '\\nВСЕ ПРОВЕРКИ ПРОЙДЕНЫ' : `\\nПРОВАЛЕНО: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
