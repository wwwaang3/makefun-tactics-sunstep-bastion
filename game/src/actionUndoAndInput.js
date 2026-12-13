/** Mouse/keyboard tactical controls, hover move-attack forecasting, and Z-key move undo stack. */
import {
  computeReachableTiles,
  findShortestTilePath,
  manhattanDist,
  tileKey,
} from './gridPathfinder.js';
import { evaluateAttackForecast } from './damageAndHitForecast.js';
import { getUnitSkillList } from './unitClasses.js';

export class TacticalInputController {
  constructor(canvas, renderer, callbacks) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.callbacks = callbacks;
    this.boundMove = (e) => this.handlePointerMove(e);
    this.boundClick = (e) => this.handleClick(e);
    this.boundKey = (e) => this.handleKeyDown(e);

    canvas.addEventListener('mousemove', this.boundMove);
    canvas.addEventListener('click', this.boundClick);
    window.addEventListener('keydown', this.boundKey);
  }

  destroy() {
    this.canvas.removeEventListener('mousemove', this.boundMove);
    this.canvas.removeEventListener('click', this.boundClick);
    window.removeEventListener('keydown', this.boundKey);
  }

  getCanvasCoords(evt) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      px: evt.clientX - rect.left,
      py: evt.clientY - rect.top,
    };
  }

  handlePointerMove(evt) {
    const state = this.callbacks.getState();
    if (!state || state.turnOrder.phase !== 'hero_turn') return;
    const { px, py } = this.getCanvasCoords(evt);
    const tile = this.renderer.screenToTile(px, py, state.tiles);
    this.callbacks.onHoverTile(tile);
  }

  handleClick(evt) {
    const state = this.callbacks.getState();
    if (!state || state.turnOrder.phase !== 'hero_turn') return;
    const { px, py } = this.getCanvasCoords(evt);
    const tile = this.renderer.screenToTile(px, py, state.tiles);
    if (!tile) return;
    this.callbacks.onTileClick(tile);
  }

  handleKeyDown(evt) {
    if (evt.target && ['INPUT', 'TEXTAREA'].includes(evt.target.tagName)) return;
    const key = evt.key.toLowerCase();
    if (key === '1' || key === '2' || key === '3') {
      this.callbacks.onSelectSkill(Number(key) - 1);
    } else if (key === 'z') {
      this.callbacks.onUndoMove();
    } else if (key === 'e') {
      this.callbacks.onEndUnitTurn();
    } else if (key === 'tab') {
      evt.preventDefault();
      this.callbacks.onCycleHero();
    } else if (key === 'h') {
      this.callbacks.onToggleThreat();
    } else if (key === 'c') {
      this.callbacks.onToggleCampaign();
    } else if (key === 'r') {
      this.callbacks.onRestartOperation();
    }
  }
}

export function refreshHeroReachAndRanges(state) {
  const active = state.turnOrder.getActiveUnit(state.units);
  state.attackRangeKeys = new Set();

  if (!active || active.team !== 'hero' || state.turnOrder.phase !== 'hero_turn') {
    state.reachable = new Map();
    state.reachableParents = new Map();
    return;
  }

  state.selectedHeroId = active.id;
  if (!active.hasMoved) {
    const { stoppable, parents } = computeReachableTiles(state.tiles, state.units, active);
    state.reachable = stoppable;
    state.reachableParents = parents;
  } else {
    state.reachable = new Map();
    state.reachableParents = new Map();
  }

  const skill = getUnitSkillList(active)[state.selectedSkillIndex] ?? getUnitSkillList(active)[0];
  if (skill && skill.maxRange > 0) {
    for (let y = 0; y < state.operation.height; y++) {
      for (let x = 0; x < state.operation.width; x++) {
        const d = manhattanDist(active.x, active.y, x, y);
        if (d >= skill.minRange && d <= skill.maxRange && state.tiles[y][x].surface !== 'chasm') {
          state.attackRangeKeys.add(tileKey(x, y));
        }
      }
    }
  }
}

export function updateHoverPreview(state, tile) {
  state.hoverTile = tile;
  state.previewPath = [];
  state.activeForecast = null;
  state.previewVantage = null;

  const active = state.turnOrder.getActiveUnit(state.units);
  if (!active || active.team !== 'hero' || !tile) return;

  const skills = getUnitSkillList(active);
  const skill = skills[state.selectedSkillIndex] ?? skills[0];
  if (!skill) return;

  // If hovering self with self-buff skill
  const occupant = state.units.find((u) => u.alive && u.x === tile.x && u.y === tile.y);
  if (skill.kind === 'self' && occupant?.id === active.id) {
    state.activeForecast = evaluateAttackForecast({
      tiles: state.tiles,
      units: state.units,
      attacker: active,
      vantageX: active.x,
      vantageY: active.y,
      skill,
      target: active,
    });
    return;
  }

  // If hovering a valid target (enemy, or ally for Tempo Swap)
  const validTarget =
    occupant &&
    ((skill.kind === 'ally_swap' && occupant.team === 'hero' && occupant.id !== active.id) ||
      (skill.kind !== 'ally_swap' && occupant.team === 'enemy'));

  if (validTarget) {
    // Check forecast from current position first
    let bestFc = evaluateAttackForecast({
      tiles: state.tiles,
      units: state.units,
      attacker: active,
      vantageX: active.x,
      vantageY: active.y,
      skill,
      target: occupant,
    });

    // If unmoved, check if a reachable vantage tile offers a stronger shot or puts target in range
    if (!active.hasMoved && state.reachable?.size > 0) {
      let bestScore = bestFc && bestFc.valid ? bestFc.totalDmg * 10 + bestFc.hitChance + (bestFc.lethal ? 200 : 0) : -Infinity;
      for (const cand of state.reachable.values()) {
        const fc = evaluateAttackForecast({
          tiles: state.tiles,
          units: state.units,
          attacker: active,
          vantageX: cand.x,
          vantageY: cand.y,
          skill,
          target: occupant,
        });
        if (!fc || !fc.valid) continue;
        const moveSteps = Math.abs(cand.x - active.x) + Math.abs(cand.y - active.y);
        const score = fc.totalDmg * 10 + fc.hitChance + (fc.lethal ? 200 : 0) - moveSteps * 0.5;
        if (score > bestScore) {
          bestScore = score;
          bestFc = fc;
        }
      }
    }

    if (bestFc && bestFc.valid) {
      state.activeForecast = bestFc;
      state.previewVantage = bestFc.vantageTile;
      if (bestFc.vantageTile.x !== active.x || bestFc.vantageTile.y !== active.y) {
        state.previewPath = findShortestTilePath(
          state.reachableParents,
          active.x,
          active.y,
          bestFc.vantageTile.x,
          bestFc.vantageTile.y,
        );
      }
    }
    return;
  }

  // Hovering an empty reachable tile -> show path + auto-preview best enemy target from there!
  const k = tileKey(tile.x, tile.y);
  if (!active.hasMoved && state.reachable?.has(k)) {
    state.previewPath = findShortestTilePath(state.reachableParents, active.x, active.y, tile.x, tile.y);
    state.previewVantage = { x: tile.x, y: tile.y };

    // Show best enemy attack forecast from that hovered destination tile
    let bestTargetFc = null;
    let bestVal = -Infinity;
    for (const enemy of state.units.filter((u) => u.alive && u.team === 'enemy')) {
      const fc = evaluateAttackForecast({
        tiles: state.tiles,
        units: state.units,
        attacker: active,
        vantageX: tile.x,
        vantageY: tile.y,
        skill,
        target: enemy,
      });
      if (fc && fc.valid) {
        const val = fc.totalDmg * 10 + fc.hitChance + (fc.lethal ? 200 : 0);
        if (val > bestVal) {
          bestVal = val;
          bestTargetFc = fc;
        }
      }
    }
    if (bestTargetFc) {
      state.activeForecast = bestTargetFc;
    }
  }
}

export function pushMoveUndoSnapshot(state, unit) {
  if (!state.modeConfig.allowUndo) return;
  state.moveUndoStack.push({
    unitId: unit.id,
    x: unit.x,
    y: unit.y,
    facing: { ...unit.facing },
    hasMoved: unit.hasMoved,
  });
}

export function popMoveUndoSnapshot(state) {
  if (!state.modeConfig.allowUndo || state.moveUndoStack.length === 0) return null;
  const active = state.turnOrder.getActiveUnit(state.units);
  const top = state.moveUndoStack[state.moveUndoStack.length - 1];
  if (!active || top.unitId !== active.id || active.hasActed) return null;
  state.moveUndoStack.pop();
  active.x = top.x;
  active.y = top.y;
  active.facing = top.facing;
  active.hasMoved = false;
  return active;
}
