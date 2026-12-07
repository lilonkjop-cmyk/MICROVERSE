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
    this.activeEvolutionBranch = EVOLUTION_BRANCHES[0].id;
    this.selectedEvolutionNode = EVOLUTION_BRANCHES[0].upgrades[0].id;
    this.evolutionContent.addEventListener('click', (event) => {
      const branchButton = event.target.closest('[data-branch]');
      if (branchButton) {
        this.activeEvolutionBranch = branchButton.dataset.branch;
        const branch = EVOLUTION_BRANCHES.find(item => item.id === this.activeEvolutionBranch);
        if (branch && !branch.upgrades.some(node => node.id === this.selectedEvolutionNode)) this.selectedEvolutionNode = branch.upgrades[0].id;
        this.evolutionSignature = '';
        this._renderEvolution();
        return;
      }
      const nodeButton = event.target.closest('[data-select-upgrade]');
      if (nodeButton) {
        this.selectedEvolutionNode = nodeButton.dataset.selectUpgrade;
        this.evolutionSignature = '';
        this._renderEvolution();
        return;
      }
      const purchaseButton = event.target.closest('[data-upgrade]');
      if (!purchaseButton || !this.game) return;
      const result = this.game.evolution.purchase(purchaseButton.dataset.upgrade);
      if (result.ok) this.onUpgrade?.();
      this.evolutionSignature = '';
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
    const branch = EVOLUTION_BRANCHES.find(item => item.id === this.activeEvolutionBranch) || EVOLUTION_BRANCHES[0];
    const nodes = branch.upgrades;
    const allNodes = EVOLUTION_BRANCHES.flatMap(item => item.upgrades);
    const ownedCount = evolution.unlocked.size;
    const signature = `${evolution.points}:${[...evolution.unlocked].sort().join(',')}:${branch.id}:${this.selectedEvolutionNode}`;
    if (signature === this.evolutionSignature) return;
    this.evolutionSignature = signature;
    this.evolutionPoints.textContent = evolution.points;
    if (!nodes.some(node => node.id === this.selectedEvolutionNode)) this.selectedEvolutionNode = nodes[0].id;
    const selected = nodes.find(node => node.id === this.selectedEvolutionNode) || nodes[0];
    const coords = {
      movement: [[300,58],[300,160],[300,262],[155,364],[445,364],[300,466]],
      feeding: [[300,58],[300,160],[300,262],[155,364],[300,466],[445,364]],
      defense: [[300,58],[300,160],[300,262],[155,364],[445,364],[300,466]],
      perception: [[300,58],[155,190],[155,322],[445,190],[300,420],[300,522]],
      morphology: [[300,58],[300,160],[300,262],[300,364],[300,466],[300,568]],
    }[branch.id] || nodes.map((_, i) => [300, 58 + i * 102]);
    const positions = new Map(nodes.map((node, i) => [node.id, coords[i] || [300, 58 + i * 102]]));
    const edges = [];
    nodes.forEach(node => {
      const requirements = [...(node.requires || []), ...(node.requiresAny || [])];
      requirements.forEach(id => {
        if (positions.has(id)) {
          const a = positions.get(id), b = positions.get(node.id);
          edges.push(`<path class="evo-link ${evolution.has(id) && evolution.has(node.id) ? 'is-owned' : ''}" d="M ${a[0]} ${a[1]} Q ${(a[0]+b[0])/2} ${(a[1]+b[1])/2-10} ${b[0]} ${b[1]}"/>`);
        }
      });
    });
    const paths = edges.join('');
    const nodeHtml = nodes.map((node, i) => {
      const [x,y] = positions.get(node.id);
      const owned = evolution.has(node.id);
      const available = evolution.canPurchase(node.id);
      const isSelected = selected.id === node.id;
      const state = owned ? 'owned' : available ? 'available' : 'locked';
      const glyph = ({movement:'≈',feeding:'◉',defense:'⬡',perception:'⌁',morphology:'✣'})[branch.id] || '◌';
      return `<button type="button" class="evo-node ${state} ${isSelected ? 'selected' : ''}" data-select-upgrade="${node.id}" style="--node-x:${x/6}%;--node-y:${y}px" aria-label="${node.name}">
        <span class="evo-cell"><i>${glyph}</i><b>${owned ? '✓' : node.cost}</b></span><span class="evo-node-label">${node.name}</span>
      </button>`;
    }).join('');
    const requirements = evolution.requirementsFor(selected.id);
    const waitingAll = requirements.all.filter(id => !evolution.has(id))
      .map(id => allNodes.find(node => node.id === id)?.name || id);
    const waitingAny = requirements.any.length && !requirements.any.some(id => evolution.has(id))
      ? requirements.any.map(id => allNodes.find(node => node.id === id)?.name || id)
      : [];
    const choiceTaken = requirements.choiceGroup && allNodes.some(node => node.choiceGroup === requirements.choiceGroup && node.id !== selected.id && evolution.has(node.id));
    const available = evolution.canPurchase(selected.id);
    const owned = evolution.has(selected.id);
    const status = owned ? 'МУТАЦИЯ ЗАКРЕПЛЕНА' : choiceTaken ? 'АЛЬТЕРНАТИВНАЯ ВЕТВЬ ЗАКРЫТА' : available ? 'ГОТОВА К АДАПТАЦИИ' : waitingAll.length ? `ТРЕБУЕТСЯ: ${waitingAll.join(' / ')}` : waitingAny.length ? `НУЖНО ВЫБРАТЬ ОДНО: ${waitingAny.join(' ИЛИ ')}` : `НУЖНО ОЧКОВ: ${selected.cost}`;
    const progress = Math.round(ownedCount / allNodes.length * 100);
    this.evolutionContent.innerHTML = `
      <div class="evo-topline"><div><span class="evo-kicker">БИОЛОГИЧЕСКАЯ АДАПТАЦИЯ</span><h2>Карта эволюции</h2><p>Выбирай направление, закрепляй мутации и меняй строение клетки</p></div><div class="evo-total"><b>${evolution.points}</b><span>очков<br>эволюции</span></div></div>
      <div class="evo-progress"><div><b>${ownedCount} / ${allNodes.length}</b><span>мутаций открыто</span></div><div class="evo-progress-track"><i style="width:${progress}%"></i></div></div>
      <nav class="evo-branches" aria-label="Ветви эволюции">${EVOLUTION_BRANCHES.map(item => `<button type="button" data-branch="${item.id}" class="${item.id === branch.id ? 'active' : ''}"><span>${({movement:'↝',feeding:'◉',defense:'⬡',perception:'⌁',morphology:'✣'})[item.id]}</span>${item.name}<small>${item.upgrades.filter(node => evolution.has(node.id)).length}/6</small></button>`).join('')}</nav>
      <div class="evo-workspace">
        <section class="evo-map-panel"><div class="evo-map-heading"><div><b>${branch.name}</b><small>${branch.description}</small></div><span>КАРТА МУТАЦИЙ</span></div>
          <div class="evo-map-scroll"><div class="evo-map" style="height:${Math.max(540, Math.max(...coords.map(point => point[1])) + 100)}px"><svg class="evo-connections" viewBox="0 0 600 ${Math.max(540, Math.max(...coords.map(point => point[1])) + 100)}" preserveAspectRatio="none">${paths}</svg>${nodeHtml}</div></div>
          <div class="evo-legend"><span><i class="legend-owned"></i>закреплено</span><span><i class="legend-ready"></i>доступно</span><span><i class="legend-locked"></i>не открыто</span></div>
        </section>
        <aside class="evo-detail"><span class="evo-kicker">ВЫБРАННАЯ МУТАЦИЯ</span><div class="evo-detail-cell"><span>${({movement:'≈',feeding:'◉',defense:'⬡',perception:'⌁',morphology:'✣'})[branch.id]}</span></div><h3>${selected.name}</h3><p>${selected.desc}</p><div class="evo-detail-status">${status}</div><div class="evo-detail-cost"><span>Стоимость открытия</span><b>${selected.cost} <small>ОЧК.</small></b></div><button type="button" class="evo-purchase" data-upgrade="${selected.id}" ${available ? '' : 'disabled'}>${owned ? 'МУТАЦИЯ УЖЕ ЗАКРЕПЛЕНА' : 'ЗАКРЕПИТЬ МУТАЦИЮ'}</button><small class="evo-detail-note">${selected.morphology ? 'Изменит видимую структуру клеточного тела.' : 'Изменит физиологию и поведение организма.'}</small></aside>
      </div>`;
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
