/** Deterministic attack preview calculator with explicit modifier chips and lethal check. */
import { manhattanDist } from './gridPathfinder.js';
import {
  evaluateDirectionalCover,
  evaluateElevationModifier,
  traceLineOfSight,
} from './lineOfSightAndCover.js';
import {
  detectHighGroundAndFlanking,
  resolveElementalCombo,
  resolveKnockbackImpact,
} from './positioningAndCombos.js';

export function evaluateAttackForecast({
  tiles,
  units,
  attacker,
  vantageX,
  vantageY,
  skill,
  target,
}) {
  if (!attacker || !skill || !target || !target.alive) return null;

  const ax = vantageX ?? attacker.x;
  const ay = vantageY ?? attacker.y;
  const dist = manhattanDist(ax, ay, target.x, target.y);

  if (skill.kind === 'self') {
    return {
      valid: true,
      attacker,
      target: attacker,
      skill,
      vantageTile: { x: ax, y: ay },
      minDmg: 0,
      maxDmg: 0,
      totalDmg: 0,
      hitChance: 100,
      lethal: false,
      reasonChips: [skill.id === 'iron_bulwark' ? '+5 SHIELD · FULL COVER' : 'REACTION SHOT'],
      missReasonSummary: null,
      combo: { triggered: false },
      knockback: { pushed: false, wallCrashDmg: 0, chasmDrop: false },
    };
  }

  if (skill.kind === 'ally_swap') {
    const validAlly = target.team === attacker.team && target.id !== attacker.id && dist >= skill.minRange && dist <= skill.maxRange;
    if (!validAlly) return null;
    return {
      valid: true,
      attacker,
      target,
      skill,
      vantageTile: { x: ax, y: ay },
      minDmg: 0,
      maxDmg: 0,
      totalDmg: 0,
      hitChance: 100,
      lethal: false,
      reasonChips: ['SWAP POSITIONS', '+2 TEMPO SHIELD'],
      missReasonSummary: null,
      combo: { triggered: false },
      knockback: { pushed: false, wallCrashDmg: 0, chasmDrop: false },
    };
  }

  if (target.team === attacker.team) return null;
  if (dist < skill.minRange || dist > skill.maxRange) return null;

  const los = traceLineOfSight(tiles, ax, ay, target.x, target.y);
  if (!los.clear) {
    return {
      valid: false,
      blockedReason: los.blockedBy === 'wall' ? 'BLOCKED BY STONE WALL' : 'BLOCKED BY HIGH CLIFF',
      attacker,
      target,
      skill,
      vantageTile: { x: ax, y: ay },
      minDmg: 0,
      maxDmg: 0,
      totalDmg: 0,
      hitChance: 0,
      lethal: false,
      reasonChips: [los.blockedBy === 'wall' ? 'LOS BLOCKED (WALL)' : 'LOS BLOCKED (CLIFF)'],
      missReasonSummary: 'LINE OF SIGHT BLOCKED',
      combo: { triggered: false },
      knockback: { pushed: false, wallCrashDmg: 0, chasmDrop: false },
    };
  }

  const elev = evaluateElevationModifier(tiles, ax, ay, target.x, target.y);
  const cover = evaluateDirectionalCover(tiles, ax, ay, target);
  const pos = detectHighGroundAndFlanking(tiles, units, attacker, ax, ay, target);
  const combo = resolveElementalCombo(tiles, units, skill, target.x, target.y);
  const knockback = resolveKnockbackImpact(tiles, units, ax, ay, target, skill.knockback);

  const distPenalty = skill.kind === 'ranged' ? Math.min(20, Math.max(0, dist - 1) * 5) : 0;
  const rawHit = skill.baseHit + elev.hitMod - cover.penalty - distPenalty;
  const hitChance = Math.max(5, Math.min(98, rawHit));

  const totalDmg =
    skill.baseDmg +
    pos.highGroundDmg +
    pos.flankDmg +
    combo.bonusDmg +
    knockback.wallCrashDmg;

  const effectiveHp = target.hp + (target.shield ?? 0);
  const lethal = knockback.chasmDrop || totalDmg >= effectiveHp;

  const reasonChips = [];
  if (pos.highGround) reasonChips.push('+3 HIGH GROUND');
  if (pos.flanked) reasonChips.push('+4 FLANK');
  if (combo.triggered && combo.chip) reasonChips.push(combo.chip);
  if (knockback.wallCrashDmg > 0) reasonChips.push(`+${knockback.wallCrashDmg} WALL CRASH`);
  if (knockback.chasmDrop) reasonChips.push('CHASM DROP!');
  if (cover.label) reasonChips.push(cover.label.replace(' (-', ' (-'));
  if (elev.relation === 'uphill') reasonChips.push('-20% UPHILL');
  if (lethal) reasonChips.push('LETHAL!');

  const missParts = [];
  if (cover.label) missParts.push(cover.label);
  if (elev.relation === 'uphill') missParts.push('UPHILL (-20%)');
  if (missParts.length === 0 && hitChance < 95) missParts.push(`RANGE (-${distPenalty}%)`);

  return {
    valid: true,
    attacker,
    target,
    skill,
    vantageTile: { x: ax, y: ay },
    dist,
    baseDmg: skill.baseDmg,
    highGroundBonus: pos.highGroundDmg,
    flankBonus: pos.flankDmg,
    comboBonus: combo.bonusDmg,
    wallCrashDmg: knockback.wallCrashDmg,
    coverPenalty: cover.penalty,
    coverTile: cover.coverTile,
    uphillPenalty: elev.relation === 'uphill' ? 20 : 0,
    distPenalty,
    minDmg: totalDmg,
    maxDmg: totalDmg,
    totalDmg,
    hitChance,
    lethal,
    reasonChips,
    missReasonSummary: missParts.join(' · ') || 'EVADED',
    combo,
    knockback,
  };
}
