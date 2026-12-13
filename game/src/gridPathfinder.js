/** Elevation-aware Dijkstra reachability, shortest pathfinding, and flank detection. */

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function tileKey(x, y) {
  return `${x},${y}`;
}

export function manhattanDist(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function isTileWalkable(tiles, x, y, units, moverUnit) {
  const tile = tiles[y]?.[x];
  if (!tile) return false;
  if (tile.cover !== 'none' || tile.surface === 'chasm') return false;
  const occupant = units.find((u) => u.alive && u.x === x && u.y === y);
  if (occupant && occupant.id !== moverUnit.id) return false;
  return true;
}

export function computeReachableTiles(tiles, units, unit) {
  const budget = Math.max(1, unit.moveRange - (unit.statuses.pinned > 0 ? 2 : 0));
  const bestCost = new Map();
  const parents = new Map();
  const startKey = tileKey(unit.x, unit.y);
  bestCost.set(startKey, 0);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];

  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const curr = frontier.shift();
    const currKey = tileKey(curr.x, curr.y);
    if (curr.cost > (bestCost.get(currKey) ?? Infinity)) continue;
    const currHeight = tiles[curr.y][curr.x].height;

    for (const dir of DIRS) {
      const nx = curr.x + dir.dx;
      const ny = curr.y + dir.dy;
      const nextTile = tiles[ny]?.[nx];
      if (!nextTile) continue;
      if (nextTile.cover !== 'none' || nextTile.surface === 'chasm') continue;
      if (Math.abs(nextTile.height - currHeight) > 1) continue;

      const occupant = units.find((u) => u.alive && u.x === nx && u.y === ny);
      if (occupant && occupant.team !== unit.team) continue;

      const stepCost = nextTile.surface === 'water' || nextTile.surface === 'oil' ? 1.5 : 1;
      const nextCost = curr.cost + stepCost;
      if (nextCost > budget + 0.01) continue;

      const nKey = tileKey(nx, ny);
      if (nextCost < (bestCost.get(nKey) ?? Infinity)) {
        bestCost.set(nKey, nextCost);
        parents.set(nKey, currKey);
        frontier.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }

  // Filter out tiles occupied by friendly units (can pass through, cannot stop on)
  const stoppable = new Map();
  for (const [k, cost] of bestCost.entries()) {
    const [xs, ys] = k.split(',').map(Number);
    const occ = units.find((u) => u.alive && u.x === xs && u.y === ys);
    if (!occ || occ.id === unit.id) {
      stoppable.set(k, { x: xs, y: ys, cost, parentKey: parents.get(k) ?? null });
    }
  }
  return { stoppable, parents };
}

export function findShortestTilePath(parents, fromX, fromY, toX, toY) {
  const startKey = tileKey(fromX, fromY);
  let cursor = tileKey(toX, toY);
  if (cursor === startKey) return [{ x: fromX, y: fromY }];
  if (!parents.has(cursor)) return [];

  const path = [];
  let safety = 64;
  while (cursor && safety-- > 0) {
    const [x, y] = cursor.split(',').map(Number);
    path.push({ x, y });
    if (cursor === startKey) break;
    cursor = parents.get(cursor);
  }
  path.reverse();
  return path;
}

export function findFlankPositions(tiles, units, targetUnit) {
  const flankKeys = new Set();
  for (const dir of DIRS) {
    const fx = targetUnit.x + dir.dx;
    const fy = targetUnit.y + dir.dy;
    if (tiles[fy]?.[fx] && tiles[fy][fx].cover === 'none' && tiles[fy][fx].surface !== 'chasm') {
      const oppX = targetUnit.x - dir.dx;
      const oppY = targetUnit.y - dir.dy;
      const allyOpposite = units.some(
        (u) => u.alive && u.team !== targetUnit.team && u.x === oppX && u.y === oppY,
      );
      if (allyOpposite || (dir.dx === -targetUnit.facing.dx && dir.dy === -targetUnit.facing.dy)) {
        flankKeys.add(tileKey(fx, fy));
      }
    }
  }
  return flankKeys;
}
