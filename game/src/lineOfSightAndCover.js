/** Deterministic grid line-of-sight tracer, directional cover shields, and elevation hit checks. */

export function traceLineOfSight(tiles, ax, ay, bx, by) {
  const startTile = tiles[ay]?.[ax];
  const endTile = tiles[by]?.[bx];
  if (!startTile || !endTile) return { clear: false, blockedBy: 'bounds' };

  const maxEndpointHeight = Math.max(startTile.height, endTile.height);
  const dx = Math.abs(bx - ax);
  const dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  let cx = ax;
  let cy = ay;

  const rayTiles = [];
  let steps = 40;
  while ((cx !== bx || cy !== by) && steps-- > 0) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
    if (cx === bx && cy === by) break;
    const tile = tiles[cy]?.[cx];
    if (!tile) return { clear: false, blockedBy: 'bounds', rayTiles };
    rayTiles.push(tile);

    const adjToDefender = Math.abs(cx - bx) + Math.abs(cy - by) === 1;
    const adjToAttacker = Math.abs(cx - ax) + Math.abs(cy - ay) === 1;
    if (tile.height > maxEndpointHeight && !adjToDefender && !adjToAttacker) {
      return { clear: false, blockedBy: 'cliff', blockerTile: tile, rayTiles };
    }
    if (tile.cover === 'full' && !adjToDefender && !adjToAttacker) {
      return { clear: false, blockedBy: 'wall', blockerTile: tile, rayTiles };
    }
  }

  return { clear: true, blockedBy: null, rayTiles };
}

export function evaluateDirectionalCover(tiles, ax, ay, targetUnit) {
  const tx = targetUnit.x;
  const ty = targetUnit.y;
  const dx = ax - tx;
  const dy = ay - ty;
  const dist = Math.abs(dx) + Math.abs(dy);

  // Adjacent melee strikes bypass passive cover except active Iron Bulwark stance
  if (dist <= 1) {
    if (targetUnit.statuses?.guard) {
      return { coverType: 'full', penalty: 45, coverTile: tiles[ty][tx], label: 'GUARD STANCE (-45%)' };
    }
    return { coverType: 'none', penalty: 0, coverTile: null, label: null };
  }

  const candidates = [];
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  if (sx !== 0 && tiles[ty]?.[tx + sx]) candidates.push(tiles[ty][tx + sx]);
  if (sy !== 0 && tiles[ty + sy]?.[tx]) candidates.push(tiles[ty + sy][tx]);

  // Prefer strongest cover between attacker and defender
  let best = { coverType: 'none', penalty: 0, coverTile: null, label: null };
  for (const tile of candidates) {
    if (tile.cover === 'full') {
      return { coverType: 'full', penalty: 45, coverTile: tile, label: 'FULL COVER (-45%)' };
    }
    if (tile.cover === 'half' && best.penalty < 25) {
      best = { coverType: 'half', penalty: 25, coverTile: tile, label: 'HALF COVER (-25%)' };
    }
  }

  if (targetUnit.statuses?.guard && best.penalty < 45) {
    return { coverType: 'full', penalty: 45, coverTile: tiles[ty][tx], label: 'FULL COVER (-45%)' };
  }

  return best;
}

export function evaluateElevationModifier(tiles, ax, ay, tx, ty) {
  const attH = tiles[ay]?.[ax]?.height ?? 0;
  const tgtH = tiles[ty]?.[tx]?.height ?? 0;
  const diff = attH - tgtH;

  if (diff > 0) {
    return {
      relation: 'high_ground',
      diff,
      dmgBonus: 3,
      hitMod: 25,
      chip: '+3 HIGH GROUND',
    };
  }
  if (diff < 0) {
    return {
      relation: 'uphill',
      diff,
      dmgBonus: 0,
      hitMod: -20,
      chip: '-20% UPHILL',
    };
  }
  return {
    relation: 'level',
    diff: 0,
    dmgBonus: 0,
    hitMod: 0,
    chip: null,
  };
}
