/** Turn order initiative queue, round transitions, and end-of-turn hazard ticks. */

export class TurnOrderQueue {
  constructor(units) {
    this.round = 1;
    this.queue = [];
    this.activeUnitId = null;
    this.rebuild(units, true);
  }

  rebuild(units, resetRoundFlags = false) {
    const living = units.filter((u) => u.alive);
    if (resetRoundFlags) {
      for (const u of living) {
        u.actedThisRound = false;
        u.hasMoved = false;
        u.hasActed = false;
      }
    }
    living.sort((a, b) => {
      if (a.actedThisRound !== b.actedThisRound) return a.actedThisRound ? 1 : -1;
      if (b.initiative !== a.initiative) return b.initiative - a.initiative;
      if (a.team !== b.team) return a.team === 'hero' ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    this.queue = living.map((u) => u.id);
    if (!this.activeUnitId || !this.queue.includes(this.activeUnitId)) {
      const nextReady = living.find((u) => !u.actedThisRound) ?? living[0] ?? null;
      this.activeUnitId = nextReady ? nextReady.id : null;
    }
  }

  getActiveUnit(units) {
    return units.find((u) => u.id === this.activeUnitId && u.alive) ?? null;
  }

  markActedAndAdvance(units, unitId) {
    const unit = units.find((u) => u.id === unitId);
    if (unit) {
      unit.actedThisRound = true;
      unit.hasMoved = true;
      unit.hasActed = true;
    }

    const pending = units.filter((u) => u.alive && !u.actedThisRound);
    if (pending.length === 0) {
      this.round += 1;
      for (const u of units) {
        if (!u.alive) continue;
        u.actedThisRound = false;
        u.hasMoved = false;
        u.hasActed = false;
        u.statuses.guard = false;
        if (u.statuses.pinned > 0) u.statuses.pinned -= 1;
      }
      this.activeUnitId = null;
      this.rebuild(units, false);
      return { newRound: true, round: this.round, activeUnit: this.getActiveUnit(units) };
    }

    this.activeUnitId = null;
    this.rebuild(units, false);
    return { newRound: false, round: this.round, activeUnit: this.getActiveUnit(units) };
  }

  selectHero(units, heroId) {
    const hero = units.find((u) => u.id === heroId && u.alive && u.team === 'hero' && !u.actedThisRound);
    if (!hero) return false;
    this.activeUnitId = hero.id;
    return true;
  }

  getOrderedUnits(units) {
    this.rebuild(units, false);
    return this.queue
      .map((id) => units.find((u) => u.id === id))
      .filter((u) => u && u.alive);
  }
}

export function processStartOfUnitTurn(tiles, unit, effects, chronicle) {
  if (!unit || !unit.alive) return { died: false };
  let burnDmg = 0;
  const tile = tiles[unit.y]?.[unit.x];
  if (tile?.surface === 'fire') {
    unit.statuses.burn = Math.max(unit.statuses.burn, 1);
  }
  if (unit.statuses.burn > 0) {
    burnDmg = 3;
    unit.statuses.burn -= 1;
    unit.hp = Math.max(0, unit.hp - burnDmg);
    effects.popups.push({
      x: unit.x,
      y: unit.y,
      text: `-${burnDmg} BURN`,
      kind: 'fire',
      ttl: 1.5,
      age: 0,
    });
    chronicle.unshift({ text: `${unit.name} suffers ${burnDmg} Burn damage.`, kind: 'combo' });
    if (unit.hp <= 0) {
      unit.alive = false;
      return { died: true, burnDmg };
    }
  }
  unit.statuses.overwatch = false;
  return { died: false, burnDmg };
}
