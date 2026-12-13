/** Tactical DOM HUD: Turn Order Strip, non-occluding Forecast Plaquette, Chronicle, Atlas & Victory Ledger. */
import { BIOMES, CAMPAIGN_OPERATIONS, GAME_MODES } from './campaignMaps.js';
import { getUnitSkillList } from './unitClasses.js';
import { drawClassEmblem } from './unitSilhouettePainter.js';

export class TacticalHudOverlay {
  constructor(handlers) {
    this.handlers = handlers;
    this.el = {
      opTag: document.getElementById('opBadge'),
      turnTag: document.getElementById('turnBadge'),
      turnStrip: document.getElementById('turnOrderStrip'),
      threatBtn: document.getElementById('btnThreat'),
      campaignBtn: document.getElementById('btnCampaign'),
      audioBtn: document.getElementById('btnAudio'),
      enemyBanner: document.getElementById('enemyTurnBanner'),
      forecastCard: document.getElementById('forecastPlaquette'),
      abilityDock: document.getElementById('abilityDock'),
      chronicleBox: document.getElementById('combatChronicle'),
      atlasModal: document.getElementById('campaignAtlasModal'),
      victoryModal: document.getElementById('victoryDebriefLedger'),
    };
    this.bindStaticButtons();
  }

  bindStaticButtons() {
    this.el.threatBtn?.addEventListener('click', () => this.handlers.onToggleThreat());
    this.el.campaignBtn?.addEventListener('click', () => this.handlers.onToggleCampaign());
    this.el.audioBtn?.addEventListener('click', () => this.handlers.onToggleAudio());
  }

  renderAll(state, renderer) {
    this.renderTopBar(state);
    this.renderTurnOrderStrip(state);
    this.renderEnemyBanner(state);
    this.renderForecastPlaquette(state, renderer);
    this.renderAbilityDock(state);
    this.renderChronicle(state);
    this.renderAtlasModal(state);
    this.renderVictoryLedger(state);
  }

  renderTopBar(state) {
    const op = state.operation;
    if (this.el.opTag) {
      this.el.opTag.className = 'op-stack';
      this.el.opTag.innerHTML = `<div class="op-top"><span class="op-num">OP ${String(op.number).padStart(2, '0')}/${op.totalOps}</span> <strong>${op.name}</strong></div><div class="op-sub">${op.biome.act} · ${op.biome.name}</div>`;
    }
    if (this.el.turnTag) {
      this.el.turnTag.innerHTML = `TURN <strong>${state.turnOrder.round}</strong><span class="par-sep">/${op.parTurns} PAR</span>`;
    }
    if (this.el.threatBtn) this.el.threatBtn.classList.toggle('is-active', state.showEnemyThreat);
    if (this.el.audioBtn) this.el.audioBtn.textContent = state.audioEnabled ? 'Audio: On' : 'Audio: Off';
  }

  renderTurnOrderStrip(state) {
    if (!this.el.turnStrip) return;
    const ordered = state.turnOrder.getOrderedUnits(state.units);
    const activeId = state.turnOrder.activeUnitId;

    this.el.turnStrip.innerHTML = '';
    for (const unit of ordered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `turn-token ${unit.team} ${unit.id === activeId ? 'is-current' : ''} ${unit.actedThisRound ? 'is-acted' : ''}`;
      card.title = `${unit.name} (${unit.title}) — HP ${unit.hp}/${unit.maxHp}`;

      const portrait = document.createElement('canvas');
      portrait.width = 40;
      portrait.height = 40;
      const pctx = portrait.getContext('2d');
      drawClassEmblem(pctx, unit.classId, unit.team, 20, 26, 0.72);

      const meta = document.createElement('div');
      meta.className = 'token-meta';
      const pct = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
      meta.innerHTML = `<span class="tok-name">${unit.team === 'hero' ? unit.name : unit.title.split(' ')[0]}</span><span class="tok-hp"><i style="width:${pct}%"></i></span>`;

      card.appendChild(portrait);
      card.appendChild(meta);
      if (unit.team === 'hero' && !unit.actedThisRound && state.turnOrder.phase === 'hero_turn') {
        card.addEventListener('click', () => this.handlers.onSelectHero(unit.id));
      }
      this.el.turnStrip.appendChild(card);
    }
  }

  renderEnemyBanner(state) {
    if (!this.el.enemyBanner) return;
    if (state.turnOrder.phase === 'enemy_turn') {
      const active = state.turnOrder.getActiveUnit(state.units);
      const unitTitle = active ? active.title.toUpperCase() : 'ENEMY SQUAD';
      this.el.enemyBanner.classList.remove('hidden');
      this.el.enemyBanner.innerHTML = `<span class="pulse-dot"></span> ENEMY TURN RESOLVING · <strong>${unitTitle}</strong>`;
    } else {
      this.el.enemyBanner.classList.add('hidden');
    }
  }

  renderForecastPlaquette(state, renderer) {
    const el = this.el.forecastCard;
    if (!el) return;
    const fc = state.activeForecast;
    if (!fc || !fc.valid || state.turnOrder.phase !== 'hero_turn') {
      el.classList.add('hidden');
      return;
    }

    el.classList.remove('hidden');
    const chipsHtml = fc.reasonChips
      .map((chip) => {
        const cls = chip.includes('LETHAL')
          ? 'chip-lethal'
          : chip.includes('-')
            ? 'chip-neg'
            : chip.includes('OIL') || chip.includes('SHOCK') || chip.includes('CRASH')
              ? 'chip-combo'
              : 'chip-pos';
        return `<span class="fc-chip ${cls}">${chip}</span>`;
      })
      .join('');

    const targetHpAfter = Math.max(0, fc.target.hp + (fc.target.shield ?? 0) - fc.totalDmg);
    el.innerHTML = `
      <div class="fc-head">
        <span class="fc-skill">${fc.skill.name.toUpperCase()}</span>
        ${fc.lethal ? '<span class="fc-seal">LETHAL!</span>' : `<span class="fc-target-hp">${fc.target.title} · ${fc.target.hp}→${targetHpAfter} HP</span>`}
      </div>
      <div class="fc-metrics">
        <span class="fc-dmg"><strong>${fc.totalDmg}</strong> DMG</span>
        <span class="fc-sep">·</span>
        <span class="fc-hit"><strong>${fc.hitChance}%</strong> HIT</span>
      </div>
      <div class="fc-chips">${chipsHtml}</div>
    `;

    // Position smartly in a non-occluding quadrant away from target & attacker sprites
    const tgtTile = state.tiles[fc.target.y]?.[fc.target.x];
    const tgtPos = renderer.tileToScreen(fc.target.x, fc.target.y, tgtTile?.height ?? 0);
    const placeLeft = tgtPos.x > renderer.width * 0.56;
    const topPos = tgtPos.y < renderer.height * 0.44 ? 360 : 88;
    el.style.left = placeLeft ? '28px' : 'auto';
    el.style.right = placeLeft ? 'auto' : '28px';
    el.style.top = `${topPos}px`;
  }

  renderAbilityDock(state) {
    if (!this.el.abilityDock) return;
    const active = state.turnOrder.getActiveUnit(state.units);
    const isHeroTurn = state.turnOrder.phase === 'hero_turn' && active && active.team === 'hero';
    const displayHero = isHeroTurn ? active : state.units.find((u) => u.alive && u.team === 'hero');

    if (!displayHero) {
      this.el.abilityDock.innerHTML = '';
      return;
    }

    const tile = state.tiles[displayHero.y]?.[displayHero.x];
    const skills = getUnitSkillList(displayHero);
    const canUndo =
      isHeroTurn &&
      state.modeConfig.allowUndo &&
      state.moveUndoStack.some((m) => m.unitId === displayHero.id) &&
      !displayHero.hasActed;

    this.el.abilityDock.innerHTML = `
      <div class="dock-hero">
        <div class="dock-hero-title">${displayHero.name} · <span>${displayHero.title}</span></div>
        <div class="dock-hero-stats">
          <span>HP ${displayHero.hp}/${displayHero.maxHp}${displayHero.shield > 0 ? ` (+${displayHero.shield})` : ''}</span>
          <span>MOV ${displayHero.hasMoved ? '0' : displayHero.moveRange}</span>
          <span>ELEV H${tile?.height ?? 0}</span>
        </div>
      </div>
      <div class="dock-skills">
        ${skills
          .map(
            (sk, idx) => `
          <button type="button" class="skill-btn ${idx === state.selectedSkillIndex ? 'is-selected' : ''}" data-skill-idx="${idx}" ${!isHeroTurn || displayHero.hasActed ? 'disabled' : ''} title="${sk.desc}">
            <span class="key-cap">${idx + 1}</span>
            <span class="sk-name">${sk.short}</span>
            <span class="sk-stat">${sk.baseDmg > 0 ? `${sk.baseDmg} DMG` : 'TACTIC'}</span>
          </button>`,
          )
          .join('')}
      </div>
      <div class="dock-actions">
        <button type="button" class="act-btn" id="dockUndoBtn" ${canUndo ? '' : 'disabled'}>Undo [Z]</button>
        <button type="button" class="act-btn act-end" id="dockEndBtn" ${isHeroTurn ? '' : 'disabled'}>End Turn [E]</button>
        <button type="button" class="act-btn" id="dockRestartBtn">Reset [R]</button>
      </div>
    `;

    this.el.abilityDock.querySelectorAll('[data-skill-idx]').forEach((btn) => {
      btn.addEventListener('click', () => this.handlers.onSelectSkill(Number(btn.dataset.skillIdx)));
    });
    document.getElementById('dockUndoBtn')?.addEventListener('click', () => this.handlers.onUndoMove());
    document.getElementById('dockEndBtn')?.addEventListener('click', () => this.handlers.onEndUnitTurn());
    document.getElementById('dockRestartBtn')?.addEventListener('click', () => this.handlers.onRestartOperation());
  }

  renderChronicle(state) {
    if (!this.el.chronicleBox) return;
    const latest = state.chronicle.slice(0, 2);
    this.el.chronicleBox.innerHTML = latest
      .map((entry) => `<div class="chron-line chron-${entry.kind}">${entry.text}</div>`)
      .join('');
  }

  renderAtlasModal(state) {
    const modal = this.el.atlasModal;
    if (!modal) return;
    if (!state.showAtlas) {
      modal.classList.add('hidden');
      return;
    }
    modal.classList.remove('hidden');

    const modesHtml = Object.values(GAME_MODES)
      .map(
        (m) =>
          `<button type="button" class="mode-pill ${state.mode === m.id ? 'is-active' : ''}" data-mode="${m.id}">${m.label}</button>`,
      )
      .join('');

    const biomeOrder = ['sunlit', 'aqueduct', 'foundry', 'obsidian'];
    const actsHtml = biomeOrder
      .map((bId) => {
        const b = BIOMES[bId];
        const ops = CAMPAIGN_OPERATIONS.map((op, idx) => ({ op, idx })).filter((x) => x.op.biomeId === bId);
        return `
        <div class="atlas-act">
          <div class="atlas-act-head" style="border-color:${b.accent}">
            <span>${b.act}</span> · <strong>${b.name}</strong>
          </div>
          <div class="atlas-op-grid">
            ${ops
              .map(({ op, idx }) => {
                const cleared = state.campaignProgress?.clearedOps?.[idx];
                return `<button type="button" class="atlas-op-btn ${idx === state.opIndex ? 'is-current' : ''} ${cleared ? 'is-cleared' : ''}" data-op-idx="${idx}">
                  <span class="op-id">OP ${String(idx + 1).padStart(2, '0')}</span>
                  <span class="op-nm">${op.name}</span>
                  <span class="op-par">${cleared ? `${cleared.medal.toUpperCase()} (${cleared.turns}/${op.parTurns})` : `Par ${op.parTurns}`}</span>
                </button>`;
              })
              .join('')}
          </div>
        </div>`;
      })
      .join('');

    modal.innerHTML = `
      <div class="vellum-panel atlas-panel">
        <div class="vellum-header">
          <div>
            <div class="vellum-kicker">SUNSTEP BASTION WAR ROOM</div>
            <h2>24-Operation Campaign Atlas</h2>
          </div>
          <button type="button" class="close-btn" id="closeAtlasBtn">Close [C]</button>
        </div>
        <div class="mode-row">${modesHtml}</div>
        <div class="atlas-grid">${actsHtml}</div>
      </div>
    `;

    document.getElementById('closeAtlasBtn')?.addEventListener('click', () => this.handlers.onToggleCampaign());
    modal.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.handlers.onChangeMode(btn.dataset.mode));
    });
    modal.querySelectorAll('[data-op-idx]').forEach((btn) => {
      btn.addEventListener('click', () => this.handlers.onLoadOperation(Number(btn.dataset.opIdx)));
    });
  }

  renderVictoryLedger(state) {
    const modal = this.el.victoryModal;
    if (!modal) return;
    if (state.turnOrder.phase !== 'victory' && state.turnOrder.phase !== 'defeat') {
      modal.classList.add('hidden');
      return;
    }
    modal.classList.remove('hidden');

    const isVictory = state.turnOrder.phase === 'victory';
    const op = state.operation;
    const turns = state.turnOrder.round;
    const medal = turns <= op.parTurns ? 'GOLD MEDAL' : turns <= op.parTurns + 2 ? 'SILVER MEDAL' : 'BRONZE MEDAL';

    const ribbonNodes = CAMPAIGN_OPERATIONS.map((item, idx) => {
      const done = idx < state.opIndex || (idx === state.opIndex && isVictory) || Boolean(state.campaignProgress?.clearedOps?.[idx]);
      const isCur = idx === state.opIndex;
      return `<span class="ribbon-node ${done ? 'is-done' : ''} ${isCur ? 'is-current' : ''}" title="Op ${idx + 1}: ${item.name}">${idx + 1}</span>`;
    }).join('');

    modal.innerHTML = `
      <div class="vellum-panel ledger-panel">
        <div class="ledger-seal">${isVictory ? `OPERATION CLEARED · ${medal}` : 'SQUAD OVERRUN · OPERATION FAILED'}</div>
        <h2 class="ledger-title">${op.name}</h2>
        <div class="ledger-sub">${op.biome.act} · ${op.biome.name} · Seed #${state.seed}</div>

        <div class="ledger-stats">
          <div class="stat-card"><span class="st-label">Turns Taken</span><strong class="st-val">${turns} / ${op.parTurns} Par</strong></div>
          <div class="stat-card"><span class="st-label">Squad Casualties</span><strong class="st-val">${state.stats.casualties}</strong></div>
          <div class="stat-card"><span class="st-label">Elevation & Combo Bonus</span><strong class="st-val">+${state.stats.bonusElevComboDmg} DMG</strong></div>
          <div class="stat-card"><span class="st-label">Shots Deflected by Cover</span><strong class="st-val">${state.stats.shotsDeflectedByCover}</strong></div>
        </div>

        <div class="ribbon-wrap">
          <div class="ribbon-label">24-OPERATION 4-BIOME CAMPAIGN RIBBON</div>
          <div class="ribbon-track">${ribbonNodes}</div>
        </div>

        <div class="ledger-actions">
          ${isVictory && state.opIndex < CAMPAIGN_OPERATIONS.length - 1 ? '<button type="button" class="ledger-btn primary" id="btnNextOp">Next Operation →</button>' : ''}
          <button type="button" class="ledger-btn" id="btnReplaySeed">Replay Seed</button>
          <button type="button" class="ledger-btn" id="btnLedgerAtlas">Campaign Atlas</button>
        </div>
      </div>
    `;

    document.getElementById('btnNextOp')?.addEventListener('click', () => this.handlers.onLoadOperation(state.opIndex + 1));
    document.getElementById('btnReplaySeed')?.addEventListener('click', () => this.handlers.onRestartOperation());
    document.getElementById('btnLedgerAtlas')?.addEventListener('click', () => this.handlers.onToggleCampaign());
  }
}
