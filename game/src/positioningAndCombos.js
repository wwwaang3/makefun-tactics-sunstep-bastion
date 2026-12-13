/** High ground, flanking crossfire, knockback wall/chasm physics, and elemental chains. */

const ORTHO = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function detectHighGroundAndFlanking(tiles, units, attacker, vantageX, vantageY, target) {
  const attH = tiles[vantageY]?.[vantageX]?.height ?? 0;
  const tgtH = tiles[target.y]?.[target.x]?.height ?? 0;
  const highGround = attH > tgtH;

  // Flanking: attacker is directly behind target's facing OR an ally threatens opposite/adjacent side
  const dx = target.x - vantageX;
  const dy = target.y - vantageY;
  const dirX = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
  const dirY = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;

  const behindTarget =
    (dirX !== 0 && dirX === target.facing.dx) || (dirY !== 0 && dirY === target.facing.dy);

  const crossfireAlly = units.some((ally) => {
    if (!ally.alive || ally.team !== attacker.team || ally.id === attacker.id) return false;
    const adx = ally.x - target.x;
    const ady = ally.y - target.y;
    const adj = Math.abs(adx) + Math.abs(ady) <= 2;
    if (!adj) return false;
    // Opposite hemisphere from attacker relative to target
    return adx * (vantageX - target.x) + ady * (vantageY - target.y) < 0;
  });

  const flanked = behindTarget || crossfireAlly;
  return {
    highGround,
    highGroundDmg: highGround ? 3 : 0,
    flanked,
    flankDmg: flanked ? 4 : 0,
  };
}

export function resolveKnockbackImpact(tiles, units, attackerX, attackerY, target, pushSteps = 1) {
  if (!pushSteps || pushSteps <= 0) {
    return { pushed: false, destX: target.x, destY: target.y, wallCrashDmg: 0, chasmDrop: false, collidedUnit: null };
  }

  const rawDx = target.x - attackerX;
  const rawDy = target.y - attackerY;
  const stepX = Math.abs(rawDx) >= Math.abs(rawDy) ? Math.sign(rawDx) : 0;
  const stepY = stepX === 0 ? Math.sign(rawDy) : 0;

  let curX = target.x;
  let curY = target.y;
  let wallCrashDmg = 0;
  let chasmDrop = false;
  let collidedUnit = null;

  for (let i = 0; i < pushSteps; i++) {
    const nx = curX + stepX;
    const ny = curY + stepY;
    const nextTile = tiles[ny]?.[nx];
    const curHeight = tiles[curY]?.[curX]?.height ?? 0;

    if (!nextTile || nextTile.cover !== 'none' || nextTile.height > curHeight + 1) {
      wallCrashDmg = 4;
      break;
    }

    const occ = units.find((u) => u.alive && u.id !== target.id && u.x === nx && u.y === ny);
    if (occ) {
      wallCrashDmg = 4;
      collidedUnit = occ;
      break;
    }

    curX = nx;
    curY = ny;

    if (nextTile.surface === 'chasm') {
      chasmDrop = true;
      break;
    }
  }

  return {
    pushed: curX !== target.x || curY !== target.y,
    destX: curX,
    destY: curY,
    wallCrashDmg,
    chasmDrop,
    collidedUnit,
  };
}

export function findConnectedWaterTiles(tiles, startX, startY) {
  const start = tiles[startY]?.[startX];
  if (!start || start.surface !== 'water') return [];
  const visited = new Set([`${startX},${startY}`]);
  const queue = [{ x: startX, y: startY }];
  const cluster = [];

  while (queue.length > 0) {
    const cur = queue.shift();
    cluster.push(cur);
    for (const d of ORTHO) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const key = `${nx},${ny}`;
      if (visited.has(key)) continue;
      const t = tiles[ny]?.[nx];
      if (t && t.surface === 'water') {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return cluster;
}

export function resolveElementalCombo(tiles, units, skill, targetX, targetY) {
  const tile = tiles[targetY]?.[targetX];
  if (!tile) return { triggered: false, bonusDmg: 0, comboKind: null, label: null, affectedTiles: [], extraTargets: [] };

  // Fire hitting Oil -> IGNITED OIL +6 BURN!
  if (skill.element === 'fire' && (tile.surface === 'oil' || tile.surface === 'fire')) {
    const affectedTiles = [{ x: targetX, y: targetY }];
    for (const d of ORTHO) {
      const nt = tiles[targetY + d.dy]?.[targetX + d.dx];
      if (nt && nt.surface === 'oil') affectedTiles.push({ x: nt.x, y: nt.y });
    }
    const extraTargets = units.filter(
      (u) =>
        u.alive &&
        !(u.x === targetX && u.y === targetY) &&
        affectedTiles.some((pt) => pt.x === u.x && pt.y === u.y),
    );
    return {
      triggered: true,
      bonusDmg: 6,
      comboKind: 'oil_fire',
      label: 'IGNITED OIL +6 BURN!',
      chip: '+6 IGNITE OIL',
      affectedTiles,
      extraTargets,
    };
  }

  // Shock hitting Water -> CONDUCTED +5 SHOCK!
  if (skill.element === 'shock' && tile.surface === 'water') {
    const cluster = findConnectedWaterTiles(tiles, targetX, targetY);
    const extraTargets = units.filter(
      (u) =>
        u.alive &&
        !(u.x === targetX && u.y === targetY) &&
        cluster.some((pt) => pt.x === u.x && pt.y === u.y),
    );
    return {
      triggered: true,
      bonusDmg: 5,
      comboKind: 'water_shock',
      label: 'CONDUCTED +5 SHOCK!',
      chip: '+5 WATER SHOCK',
      affectedTiles: cluster,
      extraTargets,
    };
  }

  // Water/Frost hitting Fire -> DOUSED + STEAM!
  if (skill.element === 'water' && tile.surface === 'fire') {
    return {
      triggered: true,
      bonusDmg: 2,
      comboKind: 'douse_steam',
      label: 'DOUSED + SLOWED!',
      chip: 'DOUSE STEAM',
      affectedTiles: [{ x: targetX, y: targetY }],
      extraTargets: [],
    };
  }

  return { triggered: false, bonusDmg: 0, comboKind: null, label: null, affectedTiles: [], extraTargets: [] };
}
