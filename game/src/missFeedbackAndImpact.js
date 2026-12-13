/** Tactile impact resolution, knockback physics, elemental VFX, and explicit Miss diagnostics. */
import { resolveElementalCombo, resolveKnockbackImpact } from './positioningAndCombos.js';
import { evaluateAttackForecast } from './damageAndHitForecast.js';

export class ImpactParticleSystem {
  constructor() {
    this.particles = [];
    this.arcs = [];
    this.popups = [];
  }

  clear() {
    this.particles.length = 0;
    this.arcs.length = 0;
    this.popups.length = 0;
  }

  spawnBurst(x, y, color, count = 14, speed = 2.4, kind = 'spark') {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 3) * 0.2;
      const spd = speed * (0.45 + ((i * 37) % 10) / 14);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        z: 0.45,
        vz: 1.8 + (i % 4) * 0.45,
        color,
        size: kind === 'ricochet' ? 3.5 : 4.2,
        age: 0,
        ttl: kind === 'fire' ? 0.85 : 0.6,
        kind,
      });
    }
  }

  spawnProjectileArc(fromX, fromY, toX, toY, color, kind = 'bolt') {
    this.arcs.push({
      fromX,
      fromY,
      toX,
      toY,
      color,
      kind,
      age: 0,
      ttl: kind === 'lightning' || kind === 'ricochet' ? 2.2 : 0.42,
    });
  }

  addPopup(x, y, text, kind = 'dmg', ttl = 2.4, offsetX = 0, offsetY = 0) {
    const nearCount = this.popups.filter((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= 1).length;
    this.popups.push({
      x,
      y,
      text,
      kind,
      age: 0,
      ttl,
      offsetX,
      offsetY,
      stackOffset: nearCount * 32,
    });
  }

  step(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.ttl) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.vz -= 6.5 * dt;
    }

    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].age += dt;
      if (this.arcs[i].age >= this.arcs[i].ttl) this.arcs.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age >= this.popups[i].ttl) this.popups.splice(i, 1);
    }
  }
}

function applyDamageToUnit(unit, rawDmg, stats) {
  let remaining = rawDmg;
  if (unit.shield > 0) {
    const absorbed = Math.min(unit.shield, remaining);
    unit.shield -= absorbed;
    remaining -= absorbed;
  }
  unit.hp = Math.max(0, unit.hp - remaining);
  unit.hitFlash = 0.25;
  if (unit.hp <= 0) {
    unit.alive = false;
    if (unit.team === 'enemy' && stats) stats.kills += 1;
    if (unit.team === 'hero' && stats) stats.casualties += 1;
  }
}

export function executeSkillResolution({
  tiles,
  units,
  attacker,
  skill,
  target,
  rng,
  effects,
  chronicle,
  stats,
  audio,
  loop,
  forceOutcome = null,
}) {
  if (!attacker || !skill) return { executed: false };

  // Face target if different tile
  if (target && (target.x !== attacker.x || target.y !== attacker.y)) {
    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    attacker.facing = Math.abs(dx) >= Math.abs(dy) ? { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) };
  }

  // Self skills
  if (skill.kind === 'self') {
    if (skill.id === 'iron_bulwark') {
      attacker.statuses.guard = true;
      attacker.shield += 5;
      effects.addPopup(attacker.x, attacker.y, '+5 SHIELD · FULL COVER', 'buff');
      chronicle.unshift({ text: `${attacker.name} braces Iron Bulwark (+5 Shield, Full Cover).`, kind: 'turn' });
    } else {
      attacker.statuses.overwatch = true;
      effects.addPopup(attacker.x, attacker.y, 'OVERWATCH READY', 'buff');
      chronicle.unshift({ text: `${attacker.name} watches the bastion approach.`, kind: 'turn' });
    }
    audio?.playSelect();
    attacker.hasActed = true;
    return { executed: true, hit: true };
  }

  // Ally swap
  if (skill.kind === 'ally_swap' && target) {
    const ax = attacker.x;
    const ay = attacker.y;
    attacker.x = target.x;
    attacker.y = target.y;
    target.x = ax;
    target.y = ay;
    target.shield += 2;
    effects.spawnBurst(attacker.x, attacker.y, '#60a5fa', 12);
    effects.spawnBurst(target.x, target.y, '#60a5fa', 12);
    effects.addPopup(target.x, target.y, 'TEMPO SWAP (+2 SHIELD)', 'buff');
    chronicle.unshift({ text: `${attacker.name} swaps positions with ${target.name}.`, kind: 'turn' });
    audio?.playSelect();
    attacker.hasActed = true;
    return { executed: true, hit: true };
  }

  const forecast = evaluateAttackForecast({
    tiles,
    units,
    attacker,
    vantageX: attacker.x,
    vantageY: attacker.y,
    skill,
    target,
  });
  if (!forecast || !forecast.valid) return { executed: false };

  // Visual lunge & projectile
  const ldx = Math.sign(target.x - attacker.x) * 0.22;
  const ldy = Math.sign(target.y - attacker.y) * 0.22;
  attacker.lungeX = ldx;
  attacker.lungeY = ldy;

  const arcColor =
    skill.element === 'fire'
      ? '#fb923c'
      : skill.element === 'shock'
        ? '#38bdf8'
        : skill.element === 'water'
          ? '#22d3ee'
          : attacker.team === 'hero'
            ? '#fbbf24'
            : '#f87171';
  if (forecast.dist > 1) {
    effects.spawnProjectileArc(attacker.x, attacker.y, target.x, target.y, arcColor, 'bolt');
  }

  // Determine hit vs miss deterministically
  const roll = rng.rollPercent();
  const isHit = forceOutcome === 'hit' ? true : forceOutcome === 'miss' ? false : roll < forecast.hitChance;

  if (!isHit) {
    const coverLoc = forecast.coverTile ?? target;
    effects.spawnProjectileArc(attacker.x, attacker.y, coverLoc.x, coverLoc.y, '#fde047', 'ricochet');
    effects.spawnBurst(coverLoc.x, coverLoc.y, '#fde047', 18, 3.0, 'ricochet');
    const reasonText = forecast.missReasonSummary || `EVADED (${forecast.hitChance}%)`;
    effects.addPopup(target.x, target.y, `MISS — ${reasonText}`, 'miss', 3.0, -28, -8);
    chronicle.unshift({
      text: `${attacker.name}'s ${skill.short} missed ${target.name}: ${reasonText}.`,
      kind: 'miss',
    });
    if (stats && forecast.coverPenalty > 0) stats.shotsDeflectedByCover += 1;
    audio?.playRicochetMiss();
    loop?.camera?.impulse((target.x - attacker.x) * 14, 18);
    attacker.hasActed = true;
    return { executed: true, hit: false, reasonText };
  }

  // Hit resolved!
  const directDmg = skill.baseDmg + forecast.highGroundBonus + forecast.flankBonus;
  applyDamageToUnit(target, directDmg, stats);
  if (stats) stats.bonusElevComboDmg += forecast.highGroundBonus + forecast.flankBonus + forecast.comboBonus + forecast.wallCrashDmg;

  // Statuses
  if (skill.appliesPinned && target.alive) {
    target.statuses.pinned = 1;
  }
  if (skill.element === 'water') {
    if (tiles[target.y][target.x].surface === 'fire') {
      tiles[target.y][target.x].surface = 'stone';
    } else if (tiles[target.y][target.x].surface === 'stone') {
      tiles[target.y][target.x].surface = 'water';
    }
    target.statuses.pinned = Math.max(target.statuses.pinned, 1);
  }

  // Knockback physics
  const kb = resolveKnockbackImpact(tiles, units, attacker.x, attacker.y, target, skill.knockback);
  if (kb.pushed) {
    target.x = kb.destX;
    target.y = kb.destY;
  }
  if (kb.chasmDrop) {
    applyDamageToUnit(target, 999, stats);
    effects.spawnBurst(target.x, target.y, '#a78bfa', 18);
    effects.addPopup(target.x, target.y, 'CHASM DROP! LETHAL!', 'lethal', 2.4);
  } else if (kb.wallCrashDmg > 0) {
    applyDamageToUnit(target, kb.wallCrashDmg, stats);
    if (kb.collidedUnit) applyDamageToUnit(kb.collidedUnit, 3, stats);
    effects.spawnBurst(target.x, target.y, '#f59e0b', 14);
    effects.addPopup(target.x, target.y, `+${kb.wallCrashDmg} WALL CRASH!`, 'combo', 2.2);
  }

  // Elemental combo
  const combo = resolveElementalCombo(tiles, units, skill, target.x, target.y);
  if (combo.triggered) {
    if (stats) stats.combosTriggered += 1;
    if (combo.comboKind === 'oil_fire') {
      for (const pt of combo.affectedTiles) {
        tiles[pt.y][pt.x].surface = 'fire';
        effects.spawnBurst(pt.x, pt.y, '#fb923c', 12, 2.2, 'fire');
      }
      applyDamageToUnit(target, combo.bonusDmg, stats);
      target.statuses.burn = 2;
      for (const extra of combo.extraTargets) {
        applyDamageToUnit(extra, combo.bonusDmg, stats);
        extra.statuses.burn = 2;
      }
      effects.addPopup(target.x, target.y, `-${directDmg + combo.bonusDmg} IGNITED OIL!`, 'combo', 2.5);
      audio?.playElementalCombo('fire');
    } else if (combo.comboKind === 'water_shock') {
      applyDamageToUnit(target, combo.bonusDmg, stats);
      effects.spawnProjectileArc(attacker.x, attacker.y, target.x, target.y, '#38bdf8', 'lightning');
      for (const extra of combo.extraTargets) {
        applyDamageToUnit(extra, combo.bonusDmg + directDmg - 1, stats);
        extra.statuses.shocked = true;
        effects.spawnProjectileArc(target.x, target.y, extra.x, extra.y, '#38bdf8', 'lightning');
        effects.spawnBurst(extra.x, extra.y, '#38bdf8', 14);
      }
      effects.spawnBurst(target.x, target.y, '#38bdf8', 16);
      const anchor = combo.extraTargets[0] ?? target;
      effects.addPopup(anchor.x, anchor.y, `-${directDmg + combo.bonusDmg + 3} SHOCK COMBO!`, 'combo', 2.9, 32, 14);
      audio?.playElementalCombo('shock');
    } else {
      effects.spawnBurst(target.x, target.y, '#22d3ee', 12);
      effects.addPopup(target.x, target.y, 'DOUSED + SLOWED!', 'combo', 2.0);
    }
    chronicle.unshift({ text: `${attacker.name}'s ${skill.short} triggered ${combo.label}`, kind: 'combo' });
  } else {
    const totalShown = directDmg + kb.wallCrashDmg;
    const isLethal = !target.alive;
    effects.spawnBurst(target.x, target.y, isLethal ? '#fbbf24' : '#f87171', isLethal ? 18 : 11);
    effects.addPopup(
      target.x,
      target.y,
      isLethal ? `-${totalShown} LETHAL!` : `-${totalShown}`,
      isLethal ? 'lethal' : 'dmg',
      2.2,
    );
    chronicle.unshift({
      text: `${attacker.name} hits ${target.name} with ${skill.short} for ${totalShown} DMG${isLethal ? ' (Slain!)' : ''}.`,
      kind: 'impact',
    });
    audio?.playImpact(isLethal || kb.wallCrashDmg > 0);
  }

  // Piercing skewer hits 1 tile behind
  if (skill.kind === 'pierce') {
    const bx = target.x + Math.sign(target.x - attacker.x);
    const by = target.y + Math.sign(target.y - attacker.y);
    const behind = units.find((u) => u.alive && u.team !== attacker.team && u.x === bx && u.y === by);
    if (behind) {
      applyDamageToUnit(behind, skill.baseDmg, stats);
      effects.addPopup(behind.x, behind.y, `-${skill.baseDmg} SKEWER!`, behind.alive ? 'dmg' : 'lethal');
    }
  }

  loop?.hitStop?.trigger(0.055);
  loop?.camera?.impulse((target.x - attacker.x) * 28, (target.y - attacker.y) * 18);
  attacker.hasActed = true;
  return { executed: true, hit: true, forecast };
}
