import { World } from './world/world.js';
import { Player } from './organisms/player.js';
import { Population } from './world/population.js';
import { CollisionSystem } from './systems/collisions.js';
import { OrganismAI } from './systems/organismAI.js';
import { FeedingSystem } from './systems/feeding.js';
import { EcosystemSystem } from './systems/ecosystem.js';
import { EvolutionSystem } from './systems/evolution.js';
import { SurvivalSystem } from './systems/survival.js';
import { ResearchSystem } from './systems/research.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { Renderer } from './render/renderer.js';
import { Hud } from './ui/hud.js';
import { clamp } from './core/math.js';
import { CONFIG } from './config.js';
import { SaveManager } from './systems/saveManager.js';
import { AudioManager } from './systems/audio.js';
import { SPECIES } from './data/species.js';

/**
 * Сборка игры: мир + организм + камера + ввод + рендер.
 * Логика шага отделена от отрисовки, чтобы позже добавить сюда системы
 * питания, ИИ и экосистемы без переписывания цикла.
 */
export class Game {
  constructor(canvas) {
    const deviceMemory = typeof navigator !== 'undefined' ? (navigator.deviceMemory || 4) : 4;
    const hardwareThreads = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
    const lowEndDevice = deviceMemory <= 2 || hardwareThreads <= 4;
    const moteScale = lowEndDevice ? (CONFIG.render.lowEndMoteScale || 0.65) : 1;
    this.world = new World({
      ...CONFIG.world,
      moteCount: Math.max(500, Math.round(CONFIG.world.moteCount * moteScale)),
    });
    this.world.update(0);

    const spawn = {
      x: this.world.width * 0.5,
      y: this.world.height * 0.5,
    };

    this.player = new Player({
      x: spawn.x,
      y: spawn.y,
      radius: CONFIG.player.startRadius,
      seed: 4242,
    });

    this.camera = new Camera();
    this.camera.snapTo(spawn.x, spawn.y);

    this.population = new Population(this.world, CONFIG.population);
    this.population.prefill(this.camera);
    this.collisions = new CollisionSystem(CONFIG.collision);
    this.organismAI = new OrganismAI(CONFIG.ai);
    this.feeding = new FeedingSystem({ ...CONFIG.feeding });
    this.evolution = new EvolutionSystem(this.player, this.feeding, CONFIG);
    this.feeding.onDigested = (reward) => { this.evolution.awardFood(reward.energy, reward.mass); this.persist(); };
    this.ecosystem = new EcosystemSystem(CONFIG.ecosystem);
    this.survival = new SurvivalSystem(CONFIG.survival);
    this.research = new ResearchSystem();
    this.feeding.onConsumed = (speciesId, variantId) => { this.audio?.cue('consume'); this.research.markConsumed(speciesId, variantId); };

    this.saveManager = new SaveManager();
    this.savedState = this.saveManager.load();
    this.settings = this.savedState?.settings || { soundEnabled: true, volume: 0.35, reducedMotion: false };
    this.audio = new AudioManager({ enabled: this.settings.soundEnabled, volume: this.settings.volume });
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.hud = new Hud();
    this.hud.applySettings(this.settings);
    SaveManager.apply(this, this.savedState);
    this.research.onChange = () => { this.audio.cue('discover'); this.persist(); };
    this.hud.onSettingsChange = (settings) => { this.settings = settings; this.audio.setEnabled(settings.soundEnabled); this.audio.setVolume(settings.volume); this.persist(); };
    this.started = false;
    this.hud.onStart = async () => { await this.audio.unlock(); this.input.clear(); this.input.setEnabled(true); this.started = true; this.hud.hideMainMenu(); };
    this.hud.onResetSave = () => { this.saveManager.reset(); location.reload(); };
    this.hud.onUpgrade = () => { this.audio.cue('evolve'); this.persist(); };
    this.hud.onPauseChange = (paused) => this.input.setEnabled(!paused);

    this.time = 0;
    this.debug = false;
    this.renderMs = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.input.onPress('KeyU', () => this.hud.toggleEvolution());
    this.input.onPress('KeyQ', () => this._purgeParasites());
    this.hud.onPurgeParasite = () => this._purgeParasites();
    this.input.onTargetSelect = (point) => {
      if (!this.started || this.hud.isPaused || this.player.dead) return;
      const worldPoint = this.camera.screenToWorld(point.x, point.y);
      this.feeding.selectTargetAt(worldPoint.x, worldPoint.y, this.player, this.population, this.world);
    };
    this.hud.onRestart = () => this.restart();
    this.input.onPress('F1', () => {
      this.debug = !this.debug;
      this.hud.setDebug(this.debug);
    });
    this.input.onPress('BracketLeft', () => this._scaleRadius(0.88));
    this.input.onPress('BracketRight', () => this._scaleRadius(1.14));
  }

  resize() {
    this.renderer.resize();
    this.camera.resize(this.renderer.w, this.renderer.h);
    this.input.resize(this.renderer.w, this.renderer.h);
  }

  /** Отладочный рост: проверяем, что зум и форма честно реагируют на размер. */
  _scaleRadius(k) {
    const cfg = CONFIG.player;
    this.player.radius = clamp(this.player.radius * k, cfg.minRadius, cfg.maxRadius);
  }

  step(dt) {
    if (!this.started || this.hud.isPaused || this.player.dead) return;
    this.time += dt;
    const p = this.player;

    const screen = this.camera.worldToScreen(p.x, p.y);
    const intent = this.input.intent(screen.x, screen.y);

    p.update(dt, intent);
    this.world.contain(p, dt);
    p.x = clamp(p.x, 6, this.world.width - 6);
    p.y = clamp(p.y, 6, this.world.height - 6);

    this.world.update(dt);
    this.population.update(dt, this.camera);
    this.organismAI.update(dt, this.population, this.player, this.world);
    // ИИ задаёт цели, экосистема выполняет автономные действия, затем
    // столкновения работают уже с актуальным составом популяции.
    this.ecosystem.update(dt, this.population, this.world);
    this.survival.update(dt, this.player, this.population, this.world, this.feeding);
    this.research.update(dt, this.player, this.population, this.world);
    if (this.player.dead) { this._recordDeath(); return; }
    this.collisions.resolve(this.population, this.player, this.world);
    this.feeding.update(dt, this.player, this.population, this.world, !!this.feeding.target);
    this.camera.update(dt, p);
    this.input.tick(dt);
  }

  _purgeParasites() {
    const result = this.survival.purgeParasites(this.player, this.population);
    if (result) this.persist();
    return result;
  }

  _recordDeath() {
    if (this.deathRecorded) return;
    this.deathRecorded = true;
    this.input?.setEnabled(false);
    const p = this.player;
    const radius = Math.max(8, p.radius * 0.72);
    this.world.debris.push({
      x: p.x, y: p.y, r: radius, rot: 0, spin: 0.12,
      variant: 3, alpha: 0.72, baseAlpha: 0.72, speed: 1.2,
      angle: 0.4, wander: 0.35, phase: this.time,
      decay: CONFIG.ecosystem.remainsLifetime, remains: true,
      nutrientValue: CONFIG.ecosystem.remainsNutrient * Math.max(1, p.mass / 3),
    });
    this.audio?.cue('death');
    this.persist?.();
    this.deathSummary = `Жизнь: ${Math.floor(this.time)} сек. · масса: ${p.mass.toFixed(1)} · виды: ${this.research.species.size}/${SPECIES.length} · очки исследований: ${this.research.points}`;
  }

  restart() {
    const spawn = this.world.center;
    this.player = new Player({ x: spawn.x, y: spawn.y, radius: CONFIG.player.startRadius, seed: 4242 });
    this.time = 0;
    this.deathRecorded = false;
    this.deathSummary = '';
    this.camera.snapTo(spawn.x, spawn.y);
    this.feeding = new FeedingSystem({ ...CONFIG.feeding });
    this.evolution = new EvolutionSystem(this.player, this.feeding, CONFIG);
    this.feeding.onDigested = (reward) => { this.evolution.awardFood(reward.energy, reward.mass); this.persist(); };
    this.feeding.onConsumed = (speciesId, variantId) => { this.audio?.cue('consume'); this.research.markConsumed(speciesId, variantId); };
    this.survival = new SurvivalSystem(CONFIG.survival);
    for (const organism of this.population.entities) {
      if (organism.playerAttached) { organism.playerAttached = false; organism.parasiteClock = 0; }
    }
    this.hud.evolutionSignature = null;
    this.savedState = this.saveManager?.load?.() || this.savedState;
    SaveManager.apply(this, this.savedState);
    this.started = true;
    this.input?.clear();
    this.input?.setEnabled(true);
    this.persist?.();
    this.hud.hideGameOver();
  }

  persist() {
    const ok = this.saveManager?.save(this, this.settings) ?? false;
    const status = document.getElementById('save-status');
    if (status) status.textContent = ok ? 'Прогресс сохранён в этом браузере.' : (this.saveManager?.lastError || 'Сохранение недоступно.');
    return ok;
  }

  render(alpha, now, fps) {
    const t0 = performance.now();
    this.renderer.render(
      this.world,
      this.player,
      this.camera,
      alpha,
      this.time,
      this.input,
      this.population,
      this.feeding
    );
    const ms = performance.now() - t0;
    this.renderMs = this.renderMs ? this.renderMs + (ms - this.renderMs) * 0.15 : ms;
    this.hud.update(this, fps);
    if (this.player.dead && !this.hud.gameOverEl.hidden) return;
    if (this.player.dead) this.hud.showGameOver(this.deathSummary || '');
  }
}
