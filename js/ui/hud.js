import { EVOLUTION_BRANCHES } from '../systems/evolution.js';

/**
 * HUD на DOM, а не на canvas: текст остаётся резким на любом DPR,
 * а игровой холст не тратит кадр на набор текста.
 */
export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.settingsPanel = document.getElementById('settings-panel');
    this.settingsButton = document.getElementById('settings-open');
    this.menu = document.getElementById('main-menu');
    this.settings = { soundEnabled: true, volume: 0.35, reducedMotion: false };
    this.isPaused = false;
    this.onPauseChange = null;
    this.settingsButton.addEventListener('click', () => this.togglePanel(this.settingsPanel));
    document.getElementById('settings-close').addEventListener('click', () => { this.settingsPanel.hidden = true; this._syncPause(); });
    document.getElementById('start-button').addEventListener('click', () => this.onStart?.());
    document.getElementById('sound-enabled').addEventListener('change', e => this._changeSettings({ soundEnabled: e.target.checked }));
    document.getElementById('sound-volume').addEventListener('input', e => this._changeSettings({ volume: Number(e.target.value) }));
    document.getElementById('reduced-motion').addEventListener('change', e => this._changeSettings({ reducedMotion: e.target.checked }));
    document.getElementById('save-reset').addEventListener('click', () => { if (confirm('Удалить весь сохранённый прогресс и настройки? Это действие нельзя отменить.')) this.onResetSave?.(); });
    this.statsEl = document.getElementById('stats');
    this.stageEl = document.getElementById('stage');
    this.zoneEl = document.getElementById('zone');
    this.interactionEl = document.getElementById('interaction-message');
    this.debugEl = document.getElementById('debug');
    this.purgeButton = document.getElementById('purge-parasite');
    this.purgeButton.addEventListener('click', () => this.onPurgeParasite?.());
    this.gameOverEl = document.getElementById('game-over');
    this.restartButton = document.getElementById('restart-button');
    this.deathSummary = document.getElementById('death-summary');
    this.restartButton.addEventListener('click', () => this.onRestart?.());
    this.journalPanel = document.getElementById('journal-panel');
    this.journalContent = document.getElementById('journal-content');
    this.journalProgress = document.getElementById('journal-progress');
    this.researchPoints = document.getElementById('research-points');
    this.journalOpen = document.getElementById('journal-open');
    this.journalOpen.addEventListener('click', () => this.toggleJournal());
    document.getElementById('journal-close').addEventListener('click', () => { this.journalPanel.hidden = true; this._syncPause(); });
    this.evolutionPanel = document.getElementById('evolution-panel');
    this.evolutionContent = document.getElementById('evolution-content');
    this.evolutionPoints = document.getElementById('evolution-points');
    this.evolutionOpen = document.getElementById('evolution-open');
    this.evolutionOpen.addEventListener('click', () => this.toggleEvolution());
    document.getElementById('evolution-close').addEventListener('click', () => { this.evolutionPanel.hidden = true; this._syncPause(); });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && this.isPaused) {
        this.settingsPanel.hidden = true;
        this.journalPanel.hidden = true;
        this.evolutionPanel.hidden = true;
        this._syncPause();
      }
    });
    this.evolutionContent.addEventListener('click', (event) => {
      const button = event.target.closest('[data-upgrade]');
      if (!button || !this.game) return;
      const result = this.game.evolution.purchase(button.dataset.upgrade);
      if (result.ok) this.onUpgrade?.();
      this._renderEvolution();
    });
    this.acc = 0;
    this.debug = false;
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    document.getElementById('sound-enabled').checked = this.settings.soundEnabled;
    document.getElementById('sound-volume').value = this.settings.volume;
    document.getElementById('reduced-motion').checked = this.settings.reducedMotion;
    document.body.classList.toggle('reduced-motion', this.settings.reducedMotion);
  }

  _changeSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    document.body.classList.toggle('reduced-motion', this.settings.reducedMotion);
    this.onSettingsChange?.({ ...this.settings });
  }

  hideMainMenu() { this.menu.hidden = true; }

  togglePanel(panel) {
    const opening = panel.hidden;
    this.settingsPanel.hidden = true;
    this.journalPanel.hidden = true;
    this.evolutionPanel.hidden = true;
    panel.hidden = !opening;
    if (panel === this.journalPanel && !panel.hidden) this._renderJournal();
    if (panel === this.evolutionPanel && !panel.hidden) this._renderEvolution();
    this._syncPause();
  }

  _syncPause() {
    const paused = !this.settingsPanel.hidden || !this.journalPanel.hidden || !this.evolutionPanel.hidden;
    if (paused !== this.isPaused) {
      this.isPaused = paused;
      this.onPauseChange?.(paused);
    }
  }

  toggleJournal() {
    this.togglePanel(this.journalPanel);
  }

  _renderJournal() {
    const research = this.game?.research;
    if (!research) return;
    const signature = `${research.points}:${research.species.size}:${research.zones.size}:${research.variants.size}:${[...research.species.values()].map(e => `${e.sightings}-${e.studied}`).join('|')}`;
    if (signature === this.journalSignature) return;
    this.journalSignature = signature;
    const entries = research.getDiscoveredSpecies();
    const zones = research.getDiscoveredZones();
    const variants = research.getRareVariants();
    this.journalProgress.textContent = `Виды ${entries.length}/12 · зоны ${zones.length}/6 · редкие формы ${variants.length} · изучено ${entries.filter(e => e.studied).length}`;
    const speciesHtml = entries.length ? entries.map(e => `<article class="journal-entry"><span class="journal-organism-icon morph-${e.morph}" style="--journal-rgb:${e.color}"></span><b>${e.name}${e.studied ? ' · изучен' : ' · наблюдение'}</b><p>${e.description}. Питание: ${e.diet}. Поведение: ${e.behavior}.</p><small>Среда: ${e.zones.join(', ')} · опасность: ${['безопасный','низкая','умеренная','высокая','очень высокая'][e.danger]} · встреч: ${e.sightings}</small></article>`).join('') : '<p class="journal-entry journal-unknown">Пока никого не удалось рассмотреть. Подплыви ближе к обитателям.</p>';
    const zoneHtml = zones.length ? zones.map(z => `<article class="journal-entry"><b>${z.name}</b><p>Микрозона отмечена во время исследования.</p></article>`).join('') : '<p class="journal-entry journal-unknown">Микрозоны будут отмечаться по мере путешествия.</p>';
    const variantHtml = variants.length ? variants.map(v => `<article class="journal-entry"><b>${v.speciesId} · люминесцентный вариант</b><p>Редкая форма с усиленным свечением, немного крупнее и быстрее обычной.</p></article>`).join('') : '<p class="journal-entry journal-unknown">Редкие формы ещё не обнаружены.</p>';
    this.journalContent.innerHTML = `<section class="journal-section"><h3>Обитатели</h3>${speciesHtml}</section><section class="journal-section"><h3>Микрозоны</h3>${zoneHtml}</section><section class="journal-section"><h3>Редкие варианты</h3>${variantHtml}</section>`;
  }

  showGameOver(summary = '') { this.deathSummary.textContent = summary; this.gameOverEl.hidden = false; }
  hideGameOver() { this.gameOverEl.hidden = true; }

  toggleEvolution() {
    this.togglePanel(this.evolutionPanel);
  }

  _renderEvolution() {
    const evolution = this.game?.evolution;
    if (!evolution) return;
    const nodes = EVOLUTION_BRANCHES.flatMap(branch => branch.upgrades);
    const ownedCount = evolution.unlocked.size;
    const totalCost = nodes.reduce((sum, node) => sum + node.cost, 0);
    const signature = `${evolution.points}:${[...evolution.unlocked].sort().join(',')}`;
    if (signature === this.evolutionSignature) return;
    this.evolutionSignature = signature;
    this.evolutionPoints.textContent = evolution.points;
    const branchesHtml = EVOLUTION_BRANCHES.map((branch) => {
      const cards = branch.upgrades.map((upgrade) => {
        const owned = evolution.has(upgrade.id);
        const requirements = evolution.requirementsFor(upgrade.id);
        const required = requirements.all;
        const anyReady = !requirements.any.length || requirements.any.some(id => evolution.has(id));
        const ready = required.every(id => evolution.has(id)) && anyReady;
        const enabled = !owned && evolution.canPurchase(upgrade.id);
        const waitingFor = [...required.filter(id => !evolution.has(id)),
          ...(anyReady ? [] : requirements.any)].map(id => nodes.find(node => node.id === id)?.name || id);
        const choiceTaken = requirements.choiceGroup && nodes.some(node => node.choiceGroup === requirements.choiceGroup && node.id !== upgrade.id && evolution.has(node.id));
        const label = owned ? 'Открыто' : choiceTaken ? 'Выбрана другая линия' : !ready ? 'Нужен узел выше' : evolution.points < upgrade.cost ? `Нужно ${upgrade.cost} очк.` : `Открыть · ${upgrade.cost} очк.`;
        const prereq = required.length || requirements.any.length
          ? `<small class="upgrade-requires">${owned ? 'Зависимости выполнены' : choiceTaken ? 'Эта специализация несовместима с уже выбранной' : ready ? 'Условия открытия выполнены' : 'Сначала: ' + waitingFor.join(' или ')}</small>`
          : '<small class="upgrade-requires">Стартовая мутация ветви</small>';
        return `<article class="upgrade ${owned ? 'owned' : ''} ${ready && !owned ? 'available' : ''}">
          <div class="upgrade-info"><b>${upgrade.name}</b><p>${upgrade.desc}</p>${prereq}</div>
          <button type="button" data-upgrade="${upgrade.id}" ${enabled ? '' : 'disabled'}>${label}</button>
        </article>`;
      }).join('');
      return `<section class="evolution-branch"><h3>${branch.name}</h3><p class="evolution-branch-desc">${branch.description}</p>${cards}</section>`;
    }).join('');
    this.evolutionContent.innerHTML = `<div class="evolution-progress"><b>${ownedCount} / ${nodes.length}</b><span>мутаций открыто · ${evolution.points} очков осталось</span><div class="evolution-progress-track"><i style="width:${ownedCount / nodes.length * 100}%"></i></div></div>${branchesHtml}`;
  }
  setDebug(on) {
    this.debug = on;
    document.body.classList.toggle('debug', on);
  }

  update(game, fps) {
    this.game = game;
    this.evolutionPoints.textContent = game.evolution.points;
    this.researchPoints.textContent = game.research.points;
    if (!this.journalPanel.hidden) this._renderJournal();
    if (!this.evolutionPanel.hidden) this._renderEvolution();
    // Обновляем не чаще 8 раз в секунду — этого достаточно и дёшево.
    this.acc += 1 / Math.max(1, fps || 60);
    if (this.acc < 0.125) return;
    this.acc = 0;

    const p = game.player;
    const attachedParasites = game.population.entities.filter(entity => entity.playerAttached).length;
    this.purgeButton.hidden = attachedParasites === 0;
    this.purgeButton.disabled = game.survival.purgeCooldown > 0 || p.energy < (game.survival.cfg.parasitePurgeEnergy || 12);
    this.purgeButton.textContent = attachedParasites > 1 ? `СБРОСИТЬ ПАРАЗИТОВ (${attachedParasites}) · Q` : 'СБРОСИТЬ ПАРАЗИТА · Q';
    const speed = Math.hypot(p.vx, p.vy);
    const stage = this._stageName(p.radius);

    this.stageEl.textContent = stage;
    this.statsEl.innerHTML =
      `<span class="stat"><b>${p.mass.toFixed(2)}</b><i>масса</i></span>` +
      `<span class="stat"><b>${game.evolution.points}</b><i>эволюция</i></span>` +
      `<span class="stat"><b>${Math.round(p.health)}%</b><i>здоровье</i></span>` +
      `<span class="stat"><b>${Math.round(p.oxygen)}%</b><i>кислород</i></span>` +
      `<span class="stat"><b>${Math.round(p.energy / Math.max(1, p.maxEnergy) * 100)}%</b><i>энергия</i></span>` +
      `<span class="stat"><b>${Math.round(p.radius * 2)}</b><i>мкм</i></span>` +
      `<span class="stat"><b>${Math.round(speed)}</b><i>скорость</i></span>` +
      `<span class="stat"><b>${game.population.count}</b><i>тел</i></span>` +
      `<span class="stat"><b>${Math.round(fps)}</b><i>fps</i></span>`;

    const zone = game.world.zoneAt(p.x, p.y);
    this.zoneEl.textContent = zone ? zone.type.name : 'открытая вода';
    if (p.evolution?.senseFood) {
      const nutrient = zone ? Math.round(zone.influence * 100) : 0;
      this.zoneEl.textContent += ` · питательность ${nutrient}%`;
    }
    if (p.evolution?.senseRange || p.evolution?.senseThreat) {
      const range = 150 * (p.evolution.senseRange || 1);
      let nearestThreat = null;
      let threatDistance = range;
      game.population.grid.queryCircle(p.x, p.y, range, (other) => {
        const ratio = other.radius / Math.max(1, p.radius);
        const threshold = p.evolution.senseThreat ? 1.35 : 1.85;
        if (ratio <= threshold) return;
        const distance = Math.hypot(other.x - p.x, other.y - p.y);
        if (distance < threatDistance) { threatDistance = distance; nearestThreat = other; }
      });
      if (nearestThreat) this.zoneEl.textContent += ` · угроза ${Math.round(threatDistance)}`;
    }
    if (p.toxin > 10) this.zoneEl.textContent += ` · токсины ${Math.round(p.toxin)}%`;
    if (p.capture.active) this.zoneEl.textContent += ' · поглощение';
    const feedback = game.survival?.notice || game.feeding?.message || '';
    this.interactionEl.textContent = feedback;
    this.interactionEl.hidden = !feedback;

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
        `health ${p.health.toFixed(1)} oxygen ${p.oxygen.toFixed(1)} toxin ${p.toxin.toFixed(1)}\n` +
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
