/** Sunstep Bastion main entry orchestrator, state machine, and deterministic shot staging. */
import { createSeededRng, getDailySkirmishSeed, BattleReplayLog } from './deterministicSeed.js';
import { FixedTimestepLoop } from './fixedTimestepLoop.js';
import { TacticalAudioSynth } from './audioSynth.js';
import { buildOperationMap, GAME_MODES, verifyAllCampaignMaps } from './campaignMaps.js';
import { getUnitSkillList, SKILL_MAP } from './unitClasses.js';
import { manhattanDist, tileKey } from './gridPathfinder.js';
import { TurnOrderQueue, processStartOfUnitTurn } from './turnOrderQueue.js';
import { ImpactParticleSystem, executeSkillResolution } from './missFeedbackAndImpact.js';
import { computeBallistaLine, computeEnemyThreatMap, stepEnemyTurnSequence } from './enemyTacticalAI.js';
import {
  TacticalInputController,
  popMoveUndoSnapshot,
  pushMoveUndoSnapshot,
  refreshHeroReachAndRanges,
  updateHoverPreview,
} from './actionUndoAndInput.js';
import { IsometricBoardRenderer } from './isometricBoardRenderer.js';
import { TacticalHudOverlay } from './tacticalHudOverlay.js';

export class SunstepBastionApp {
  constructor() {
    this.canvas = document.getElementById('tacticalCanvas');
    this.renderer = new IsometricBoardRenderer(this.canvas);
    this.audio = new TacticalAudioSynth();
    this.effects = new ImpactParticleSystem();
    this.campaignProgress = { clearedOps: {} };

    const q = new URLSearchParams(window.location.search);
    const seedP = Number(q.get('seed'));
    const modeP = q.get('mode');
    const opP = Number(q.get('op'));

    this.state = {
      mode: GAME_MODES[modeP] ? modeP : 'campaign',
      modeConfig: GAME_MODES[modeP] ?? GAME_MODES.campaign,
      seed: Number.isFinite(seedP) && seedP > 0 ? seedP : 2026,
      opIndex: Number.isFinite(opP) && opP >= 0 && opP < 24 ? opP : 0,
      showAtlas: false,
      showEnemyThreat: false,
      audioEnabled: true,
      effects: this.effects,
      campaignProgress: this.campaignProgress,
      chronicle: [],
      moveUndoStack: [],
      selectedSkillIndex: 0,
      hoverTile: null,
      previewPath: [],
      previewVantage: null,
      activeForecast: null,
      enemyAiState: null,
    };

    this.hud = new TacticalHudOverlay({
      onSelectHero: (id) => this.selectHero(id),
      onSelectSkill: (idx) => this.selectSkill(idx),
      onUndoMove: () => this.undoMove(),
      onEndUnitTurn: () => this.endActiveHeroTurn(),
      onToggleThreat: () => this.toggleThreatOverlay(),
      onToggleCampaign: () => this.toggleCampaignAtlas(),
      onToggleAudio: () => this.toggleAudio(),
      onChangeMode: (m) => this.loadOperation(this.state.opIndex, m),
      onLoadOperation: (idx) => this.loadOperation(idx),
      onRestartOperation: () => this.loadOperation(this.state.opIndex),
    });

    this.input = new TacticalInputController(this.canvas, this.renderer, {
      getState: () => this.state,
      onHoverTile: (tile) => this.handleHoverTile(tile),
      onTileClick: (tile) => this.handleTileClick(tile),
      onSelectSkill: (idx) => this.selectSkill(idx),
      onUndoMove: () => this.undoMove(),
      onEndUnitTurn: () => this.endActiveHeroTurn(),
      onCycleHero: () => this.cycleReadyHero(),
      onToggleThreat: () => this.toggleThreatOverlay(),
      onToggleCampaign: () => this.toggleCampaignAtlas(),
      onRestartOperation: () => this.loadOperation(this.state.opIndex),
    });

    this.loop = new FixedTimestepLoop(
      (dt) => this.stepSimulation(dt),
      (elapsed, camera) => this.renderer.render(this.state, elapsed, camera),
    );

    const shotParam = q.get('shot');
    if (shotParam) this.stageDeterministicShot(shotParam);
    else this.loadOperation(this.state.opIndex);

    this.loop.start();
    window.__SUNSTEP__ = this;
  }

  loadOperation(opIndex, modeOverride = null) {
    if (modeOverride && GAME_MODES[modeOverride]) {
      this.state.mode = modeOverride;
      this.state.modeConfig = GAME_MODES[modeOverride];
      if (modeOverride === 'daily') this.state.seed = getDailySkirmishSeed();
    }
    this.state.opIndex = opIndex;
    this.state.showAtlas = false;
    this.effects.clear();
    this.state.moveUndoStack = [];
    this.state.selectedSkillIndex = 0;
    this.state.hoverTile = null;
    this.state.previewPath = [];
    this.state.activeForecast = null;
    this.state.enemyAiState = null;

    const map = buildOperationMap(opIndex, this.state.mode, this.state.seed);
    this.state.operation = map;
    this.state.tiles = map.tiles;
    this.state.units = map.units;
    this.state.rng = createSeededRng(this.state.seed + opIndex * 131);
    this.state.replay = new BattleReplayLog(this.state.seed, opIndex, this.state.mode);
    this.state.turnOrder = new TurnOrderQueue(this.state.units);
    this.state.stats = { turnsUsed: 1, casualties: 0, bonusElevComboDmg: 0, shotsDeflectedByCover: 0, combosTriggered: 0, kills: 0 };
    this.state.chronicle = [
      { text: `${map.name}: ${map.objectiveLabel} (Par ${map.parTurns} turns).`, kind: 'turn' },
      { text: 'Tip: Climb to High Ground (+3 DMG) and flank enemies behind cover.', kind: 'turn' },
    ];

    this.syncTurnPhase();
    this.hud.renderAll(this.state, this.renderer);
  }

  syncTurnPhase() {
    this.state.enemyThreatMap = computeEnemyThreatMap(this.state.tiles, this.state.units);
    const livingEnemies = this.state.units.filter((u) => u.alive && u.team === 'enemy');
    const livingHeroes = this.state.units.filter((u) => u.alive && u.team === 'hero');

    if (livingEnemies.length === 0) {
      this.state.turnOrder.phase = 'victory';
      const op = this.state.operation;
      const turns = this.state.turnOrder.round;
      const medal = turns <= op.parTurns ? 'gold' : turns <= op.parTurns + 2 ? 'silver' : 'bronze';
      this.campaignProgress.clearedOps[op.index] = { medal, turns };
      this.audio.playVictory();
      refreshHeroReachAndRanges(this.state);
      return;
    }
    if (livingHeroes.length === 0) {
      this.state.turnOrder.phase = 'defeat';
      refreshHeroReachAndRanges(this.state);
      return;
    }

    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    if (!active) return;
    if (active.team === 'hero') {
      this.state.turnOrder.phase = 'hero_turn';
      this.state.enemyAiState = null;
      this.state.selectedSkillIndex = 0;
    } else {
      this.state.turnOrder.phase = 'enemy_turn';
      this.state.enemyAiState = { unit: active, stage: 'intro', timer: 0, plan: null };
    }
    refreshHeroReachAndRanges(this.state);
  }

  stepSimulation(dt) {
    this.effects.step(dt);
    const lerp = Math.min(1, dt * 14);
    for (const u of this.state.units) {
      u.visualX += (u.x - u.visualX) * lerp;
      u.visualY += (u.y - u.visualY) * lerp;
      u.lungeX *= Math.max(0, 1 - dt * 12);
      u.lungeY *= Math.max(0, 1 - dt * 12);
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    }

    if (this.state.turnOrder.phase === 'enemy_turn') {
      stepEnemyTurnSequence(this.state, dt, {
        onEnemyMoved: (enemy) => {
          this.audio.playMoveStep();
          this.checkOverwatchTrap(enemy);
          this.state.enemyThreatMap = computeEnemyThreatMap(this.state.tiles, this.state.units);
        },
        onEnemyAttack: (enemy, skill, target) => {
          executeSkillResolution({
            tiles: this.state.tiles, units: this.state.units, attacker: enemy, skill, target,
            rng: this.state.rng, effects: this.effects, chronicle: this.state.chronicle,
            stats: this.state.stats, audio: this.audio, loop: this.loop,
          });
          this.hud.renderAll(this.state, this.renderer);
        },
        onChronicle: (text, kind) => {
          this.state.chronicle.unshift({ text, kind });
          this.hud.renderAll(this.state, this.renderer);
        },
        onEnemyFinished: (enemy) => this.advanceAfterUnit(enemy.id),
      });
    }
  }

  checkOverwatchTrap(mover) {
    if (!mover.alive) return;
    for (const hero of this.state.units) {
      if (!hero.alive || hero.team !== 'hero' || !hero.statuses.overwatch) continue;
      const skill = getUnitSkillList(hero)[0];
      const d = manhattanDist(hero.x, hero.y, mover.x, mover.y);
      if (d >= skill.minRange && d <= skill.maxRange) {
        hero.statuses.overwatch = false;
        this.effects.addPopup(hero.x, hero.y, 'OVERWATCH SHOT!', 'buff');
        executeSkillResolution({
          tiles: this.state.tiles, units: this.state.units, attacker: hero, skill, target: mover,
          rng: this.state.rng, effects: this.effects, chronicle: this.state.chronicle,
          stats: this.state.stats, audio: this.audio, loop: this.loop,
        });
        break;
      }
    }
  }

  advanceAfterUnit(unitId) {
    const res = this.state.turnOrder.markActedAndAdvance(this.state.units, unitId);
    this.state.moveUndoStack = [];
    this.state.previewPath = [];
    this.state.activeForecast = null;
    if (res.activeUnit) {
      const startTick = processStartOfUnitTurn(this.state.tiles, res.activeUnit, this.effects, this.state.chronicle);
      if (startTick.died) { this.advanceAfterUnit(res.activeUnit.id); return; }
      if (res.newRound) this.audio.playTurnChime(res.activeUnit.team === 'hero');
    }
    this.syncTurnPhase();
    this.hud.renderAll(this.state, this.renderer);
  }

  handleHoverTile(tile) {
    if (this.state.showAtlas) return;
    updateHoverPreview(this.state, tile);
    this.hud.renderForecastPlaquette(this.state, this.renderer);
  }

  handleTileClick(tile) {
    if (this.state.showAtlas || this.state.turnOrder.phase !== 'hero_turn') return;
    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    if (!active || active.team !== 'hero') return;

    const skills = getUnitSkillList(active);
    const skill = skills[this.state.selectedSkillIndex] ?? skills[0];
    const clicked = this.state.units.find((u) => u.alive && u.x === tile.x && u.y === tile.y);

    if (clicked && clicked.team === 'hero' && clicked.id !== active.id && !clicked.actedThisRound && skill.kind !== 'ally_swap' && !active.hasMoved) {
      this.selectHero(clicked.id);
      return;
    }

    const canTarget =
      (skill.kind === 'self' && clicked?.id === active.id) ||
      (clicked && ((skill.kind === 'ally_swap' && clicked.team === 'hero') || (skill.kind !== 'ally_swap' && clicked.team === 'enemy')));

    if (canTarget) {
      updateHoverPreview(this.state, tile);
      const fc = this.state.activeForecast;
      if (fc?.valid) {
        if (!active.hasMoved && (fc.vantageTile.x !== active.x || fc.vantageTile.y !== active.y)) {
          this.moveUnitTo(active, fc.vantageTile.x, fc.vantageTile.y);
        }
        executeSkillResolution({
          tiles: this.state.tiles, units: this.state.units, attacker: active, skill, target: clicked,
          rng: this.state.rng, effects: this.effects, chronicle: this.state.chronicle,
          stats: this.state.stats, audio: this.audio, loop: this.loop,
        });
        this.advanceAfterUnit(active.id);
        return;
      }
    }

    if (!active.hasMoved && this.state.reachable?.has(tileKey(tile.x, tile.y)) && !clicked) {
      this.moveUnitTo(active, tile.x, tile.y);
      refreshHeroReachAndRanges(this.state);
      updateHoverPreview(this.state, tile);
      this.hud.renderAll(this.state, this.renderer);
    }
  }

  moveUnitTo(unit, destX, destY) {
    if (unit.x === destX && unit.y === destY) return;
    pushMoveUndoSnapshot(this.state, unit);
    const dx = destX - unit.x;
    const dy = destY - unit.y;
    unit.facing = Math.abs(dx) >= Math.abs(dy) ? { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) };
    unit.x = destX;
    unit.y = destY;
    unit.hasMoved = true;
    this.audio.playMoveStep();
    this.state.replay.record('move', { unitId: unit.id, x: destX, y: destY });
    this.state.enemyThreatMap = computeEnemyThreatMap(this.state.tiles, this.state.units);
  }

  selectHero(heroId) {
    if (this.state.turnOrder.phase !== 'hero_turn') return;
    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    if (active?.hasMoved && active.id !== heroId) return;
    if (this.state.turnOrder.selectHero(this.state.units, heroId)) {
      this.audio.playSelect();
      this.state.selectedSkillIndex = 0;
      this.state.activeForecast = null;
      this.state.previewPath = [];
      refreshHeroReachAndRanges(this.state);
      this.hud.renderAll(this.state, this.renderer);
    }
  }

  cycleReadyHero() {
    if (this.state.turnOrder.phase !== 'hero_turn') return;
    const ready = this.state.units.filter((u) => u.alive && u.team === 'hero' && !u.actedThisRound);
    if (ready.length <= 1) return;
    const idx = ready.findIndex((u) => u.id === this.state.turnOrder.activeUnitId);
    this.selectHero(ready[(idx + 1) % ready.length].id);
  }

  selectSkill(idx) {
    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    if (!active || active.team !== 'hero') return;
    if (idx < 0 || idx >= getUnitSkillList(active).length) return;
    this.state.selectedSkillIndex = idx;
    this.audio.playSelect();
    refreshHeroReachAndRanges(this.state);
    if (this.state.hoverTile) updateHoverPreview(this.state, this.state.hoverTile);
    this.hud.renderAll(this.state, this.renderer);
  }

  undoMove() {
    const restored = popMoveUndoSnapshot(this.state);
    if (!restored) return;
    restored.visualX = restored.x;
    restored.visualY = restored.y;
    this.audio.playUndo();
    refreshHeroReachAndRanges(this.state);
    updateHoverPreview(this.state, this.state.hoverTile);
    this.hud.renderAll(this.state, this.renderer);
  }

  endActiveHeroTurn() {
    if (this.state.turnOrder.phase !== 'hero_turn') return;
    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    if (!active) return;
    this.state.chronicle.unshift({ text: `${active.name} holds position.`, kind: 'turn' });
    this.advanceAfterUnit(active.id);
  }

  toggleThreatOverlay() {
    this.state.showEnemyThreat = !this.state.showEnemyThreat;
    this.audio.playSelect();
    this.hud.renderTopBar(this.state);
  }

  toggleCampaignAtlas() {
    this.state.showAtlas = !this.state.showAtlas;
    this.audio.playSelect();
    this.hud.renderAtlasModal(this.state);
  }

  toggleAudio() {
    this.state.audioEnabled = this.audio.toggle();
    this.hud.renderTopBar(this.state);
  }

  stageDeterministicShot(shotName) {
    const place = (u, x, y) => { u.x = x; u.y = y; u.visualX = x; u.visualY = y; };
    if (shotName === 'cover-forecast') {
      this.loadOperation(0);
      const lancer = this.state.units.find((u) => u.classId === 'lancer');
      this.moveUnitTo(lancer, 6, 3);
      lancer.visualX = 6; lancer.visualY = 3;
      this.advanceAfterUnit(lancer.id);
      this.state.selectedSkillIndex = 0;
      refreshHeroReachAndRanges(this.state);
      updateHoverPreview(this.state, { x: 5, y: 3 });
      this.hud.renderAll(this.state, this.renderer);
    } else if (shotName === 'combo-miss') {
      this.loadOperation(6);
      const bulwark = this.state.units.find((u) => u.classId === 'bulwark');
      this.state.turnOrder.selectHero(this.state.units, bulwark.id);
      place(bulwark, 3, 3);
      bulwark.facing = { dx: 0, dy: 1 };
      bulwark.statuses.guard = true;
      bulwark.shield += 5;

      const arcanist = this.state.units.find((u) => u.classId === 'arcanist');
      place(arcanist, 3, 5);
      const halberdier = this.state.units.find((u) => u.classId === 'halberdier');
      executeSkillResolution({
        tiles: this.state.tiles, units: this.state.units, attacker: arcanist, skill: SKILL_MAP.spark_arc,
        target: halberdier, rng: this.state.rng, effects: this.effects, chronicle: this.state.chronicle,
        stats: this.state.stats, forceOutcome: 'hit',
      });

      const skirmisher = this.state.units.find((u) => u.classId === 'skirmisher' && u.y === 6);
      executeSkillResolution({
        tiles: this.state.tiles, units: this.state.units, attacker: skirmisher, skill: SKILL_MAP.sling_shot,
        target: bulwark, rng: this.state.rng, effects: this.effects, chronicle: this.state.chronicle,
        stats: this.state.stats, forceOutcome: 'miss',
      });

      this.state.turnOrder.selectHero(this.state.units, this.state.units.find((u) => u.classId === 'arbalest').id);
      refreshHeroReachAndRanges(this.state);
      this.hud.renderAll(this.state, this.renderer);
    } else if (shotName === 'enemy-turn') {
      this.loadOperation(12);
      place(this.state.units.find((u) => u.classId === 'bulwark'), 4, 4);
      const lancer = this.state.units.find((u) => u.classId === 'lancer');
      place(lancer, 5, 3);
      place(this.state.units.find((u) => u.classId === 'arcanist'), 3, 5);

      for (const u of this.state.units) if (u.team === 'hero') u.actedThisRound = true;
      const ballista = this.state.units.find((u) => u.classId === 'ballista');
      ballista.telegraph = { skillId: 'siege_bolt', lineTiles: computeBallistaLine(this.state.tiles, ballista, lancer) };
      this.state.turnOrder.activeUnitId = ballista.id;
      this.state.turnOrder.phase = 'enemy_turn';
      this.state.showEnemyThreat = true;
      this.state.enemyAiState = { unit: ballista, stage: 'intro', timer: -2.0, plan: null };
      this.state.enemyThreatMap = computeEnemyThreatMap(this.state.tiles, this.state.units);
      this.state.chronicle = [
        { text: 'Siege Ballista locks crimson firing corridor across Oil Slick!', kind: 'impact' },
        { text: 'Chrono Lancer holds the center grate inside the threat lane.', kind: 'turn' },
      ];
      refreshHeroReachAndRanges(this.state);
      this.hud.renderAll(this.state, this.renderer);
    } else if (shotName === 'victory') {
      this.loadOperation(0);
      this.state.turnOrder.round = 4;
      Object.assign(this.state.stats, { bonusElevComboDmg: 18, shotsDeflectedByCover: 2, kills: 4, casualties: 0 });
      for (const u of this.state.units) if (u.team === 'enemy') { u.hp = 0; u.alive = false; }
      this.syncTurnPhase();
      this.hud.renderAll(this.state, this.renderer);
    } else {
      this.loadOperation(0);
    }
  }

  getStateSnapshot() {
    const active = this.state.turnOrder.getActiveUnit(this.state.units);
    return {
      opIndex: this.state.opIndex,
      opName: this.state.operation.name,
      biome: this.state.operation.biomeId,
      mode: this.state.mode,
      round: this.state.turnOrder.round,
      phase: this.state.turnOrder.phase,
      activeUnitId: active?.id ?? null,
      heroesAlive: this.state.units.filter((u) => u.alive && u.team === 'hero').length,
      enemiesAlive: this.state.units.filter((u) => u.alive && u.team === 'enemy').length,
      forecast: this.state.activeForecast ? {
        dmg: this.state.activeForecast.totalDmg,
        hit: this.state.activeForecast.hitChance,
        lethal: this.state.activeForecast.lethal,
        chips: this.state.activeForecast.reasonChips,
      } : null,
      mapsVerified: verifyAllCampaignMaps().length,
    };
  }
}

window.addEventListener('DOMContentLoaded', () => new SunstepBastionApp());
