/** Tactical enemy AI planner, Siege Ballista lane telegraphing, and threat map. */
import { computeReachableTiles, findShortestTilePath, manhattanDist, tileKey } from './gridPathfinder.js';
import { evaluateAttackForecast } from './damageAndHitForecast.js';
import { getUnitSkillList, SKILL_MAP } from './unitClasses.js';

export function computeBallistaLine(tiles, unit, target) {
  const line = [];
  if (!unit || !unit.alive) return line;
  const dx = target ? Math.sign(target.x - unit.x) : unit.facing.dx;
  const dy = target ? Math.sign(target.y - unit.y) : unit.facing.dy;
  const stepX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx || -1) : 0;
  const stepY = stepX === 0 ? Math.sign(dy || 0) : 0;

  for (let i = 1; i <= 7; i++) {
    const nx = unit.x + stepX * i;
    const ny = unit.y + stepY * i;
    const t = tiles[ny]?.[nx];
    if (!t || t.cover === 'full') break;
    line.push({ x: nx, y: ny });
  }
  return line;
}

export function computeEnemyThreatMap(tiles, units) {
  const dangerKeys = new Set();
  const siegeLines = [];
  const enemies = units.filter((u) => u.alive && u.team === 'enemy');
  const heroes = units.filter((u) => u.alive && u.team === 'hero');

  for (const enemy of enemies) {
    const skill = getUnitSkillList(enemy)[0];
    if (!skill) continue;

    if (enemy.classId === 'ballista') {
      // Aim toward nearest hero along cardinal or best firing corridor
      let nearest = heroes[0];
      let bestD = Infinity;
      for (const h of heroes) {
        const d = manhattanDist(enemy.x, enemy.y, h.x, h.y);
        if (d < bestD) {
          bestD = d;
          nearest = h;
        }
      }
      const line = enemy.telegraph?.lineTiles?.length
        ? enemy.telegraph.lineTiles
        : computeBallistaLine(tiles, enemy, nearest);
      for (const pt of line) dangerKeys.add(tileKey(pt.x, pt.y));
      if (line.length > 0) {
        siegeLines.push({ unitId: enemy.id, from: { x: enemy.x, y: enemy.y }, tiles: line });
      }
      continue;
    }

    const { stoppable } = computeReachableTiles(tiles, units, enemy);
    for (const pos of stoppable.values()) {
      for (let dy = -skill.maxRange; dy <= skill.maxRange; dy++) {
        for (let dx = -skill.maxRange; dx <= skill.maxRange; dx++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < skill.minRange || d > skill.maxRange) continue;
          const tx = pos.x + dx;
          const ty = pos.y + dy;
          if (tiles[ty]?.[tx] && tiles[ty][tx].surface !== 'chasm') {
            dangerKeys.add(tileKey(tx, ty));
          }
        }
      }
    }
  }

  return { dangerKeys, siegeLines };
}

export function computeEnemyActionPlan(tiles, units, enemy) {
  const heroes = units.filter((u) => u.alive && u.team === 'hero');
  if (heroes.length === 0) return { movePath: [], target: null, skill: null };

  const skill = getUnitSkillList(enemy)[0] ?? SKILL_MAP.halberd_cleave;
  const { stoppable, parents } = computeReachableTiles(tiles, units, enemy);

  let bestScore = -Infinity;
  let bestTile = { x: enemy.x, y: enemy.y };
  let bestTarget = null;

  for (const cand of stoppable.values()) {
    const tile = tiles[cand.y][cand.x];
    let tileScore = tile.height * 6;
    if (tile.surface === 'fire') tileScore -= 30;
    if (tile.surface === 'oil') tileScore -= 6;

    let hitSomething = false;
    for (const hero of heroes) {
      const fc = evaluateAttackForecast({
        tiles,
        units,
        attacker: enemy,
        vantageX: cand.x,
        vantageY: cand.y,
        skill,
        target: hero,
      });
      if (fc && fc.valid) {
        hitSomething = true;
        const score = tileScore + fc.totalDmg * 4 + fc.hitChance * 0.35 + (fc.lethal ? 45 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestTile = { x: cand.x, y: cand.y };
          bestTarget = hero;
        }
      }
    }

    if (!hitSomething) {
      let minDist = Infinity;
      for (const h of heroes) {
        const d = manhattanDist(cand.x, cand.y, h.x, h.y);
        if (d < minDist) minDist = d;
      }
      const moveScore = tileScore - minDist * 5;
      if (moveScore > bestScore) {
        bestScore = moveScore;
        bestTile = { x: cand.x, y: cand.y };
        bestTarget = null;
      }
    }
  }

  const movePath = findShortestTilePath(parents, enemy.x, enemy.y, bestTile.x, bestTile.y);
  return { movePath, moveDest: bestTile, target: bestTarget, skill };
}

export function stepEnemyTurnSequence(state, dt, callbacks) {
  const ai = state.enemyAiState;
  if (!ai) return;

  ai.timer += dt;
  const introWait = ai.unit.classId === 'ballista' ? 1.1 : 0.42;
  if (ai.stage === 'intro' && ai.timer >= introWait) {
    ai.timer = 0;
    const plan = computeEnemyActionPlan(state.tiles, state.units, ai.unit);
    ai.plan = plan;
    if (plan.moveDest && (plan.moveDest.x !== ai.unit.x || plan.moveDest.y !== ai.unit.y)) {
      ai.unit.x = plan.moveDest.x;
      ai.unit.y = plan.moveDest.y;
      callbacks.onEnemyMoved(ai.unit);
      ai.stage = 'moved';
    } else {
      ai.stage = 'moved';
      ai.timer = 0.25;
    }
  } else if (ai.stage === 'moved' && ai.timer >= 0.36) {
    ai.timer = 0;
    if (ai.plan?.target && ai.plan.skill) {
      callbacks.onEnemyAttack(ai.unit, ai.plan.skill, ai.plan.target);
    } else if (ai.unit.classId === 'ballista') {
      const heroes = state.units.filter((u) => u.alive && u.team === 'hero');
      const nearest = heroes.sort((a, b) => manhattanDist(ai.unit.x, ai.unit.y, a.x, a.y) - manhattanDist(ai.unit.x, ai.unit.y, b.x, b.y))[0];
      const line = computeBallistaLine(state.tiles, ai.unit, nearest);
      ai.unit.telegraph = { skillId: 'siege_bolt', lineTiles: line };
      callbacks.onChronicle(`${ai.unit.title} locks Siege Corridor across the bastion!`, 'turn');
    } else {
      callbacks.onChronicle(`${ai.unit.title} repositions on the terrace.`, 'turn');
    }
    ai.stage = 'after';
  } else if (ai.stage === 'after' && ai.timer >= 0.48) {
    callbacks.onEnemyFinished(ai.unit);
  }
}
