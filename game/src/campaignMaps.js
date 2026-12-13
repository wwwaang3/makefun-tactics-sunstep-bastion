/** 24 tactical operations across 4 Biomes and 3 Game Modes with map verification. */
import { createSeededRng } from './deterministicSeed.js';
import { createUnitInstance } from './unitClasses.js';

export const GAME_MODES = {
  campaign: { id: 'campaign', label: 'Campaign (24 Ops)', allowUndo: true, enemyHpScale: 1.0 },
  daily: { id: 'daily', label: 'Daily Skirmish', allowUndo: true, enemyHpScale: 1.05 },
  ironman: { id: 'ironman', label: 'Ironman', allowUndo: false, enemyHpScale: 1.2 },
};

export const BIOMES = {
  sunlit: {
    id: 'sunlit', act: 'Act I', name: 'Sunlit Terrace Bastion',
    skyTop: '#241f1a', skyBottom: '#3c3024',
    tileTop: ['#d8c59e', '#e5d4ae', '#f0e2be', '#f7ecd0'],
    tileEdge: '#b79767', cliffLeft: '#ab8757', cliffRight: '#7d5f39',
    mortar: '#60482a', parapet: '#c7aa79', parapetTrim: '#f2dfb3', accent: '#e6a825',
  },
  aqueduct: {
    id: 'aqueduct', act: 'Act II', name: 'Flooded Aqueduct Locks',
    skyTop: '#16242d', skyBottom: '#233b48',
    tileTop: ['#8ca2ae', '#9cb4c0', '#b2c8d3', '#cadde6'],
    tileEdge: '#5b7785', cliffLeft: '#536e7d', cliffRight: '#384c57',
    mortar: '#26363f', parapet: '#7d98a6', parapetTrim: '#c5dce6', accent: '#22d3ee',
  },
  foundry: {
    id: 'foundry', act: 'Act III', name: 'Ashen Oil Foundry',
    skyTop: '#191418', skyBottom: '#2d1e1c',
    tileTop: ['#5e575c', '#6e656a', '#81777c', '#968b90'],
    tileEdge: '#9e6b3b', cliffLeft: '#4e4547', cliffRight: '#352d30',
    mortar: '#c4521f', parapet: '#736560', parapetTrim: '#c88c4b', accent: '#f97316',
  },
  obsidian: {
    id: 'obsidian', act: 'Act IV', name: 'Obsidian Spire Keep',
    skyTop: '#131424', skyBottom: '#23253f',
    tileTop: ['#4a4c67', '#5a5c7b', '#6d7091', '#8487aa'],
    tileEdge: '#7d82b8', cliffLeft: '#3c3e58', cliffRight: '#27283b',
    mortar: '#4c5280', parapet: '#64688f', parapetTrim: '#b3b8e8', accent: '#a78bfa',
  },
};

const RAW_OPS = [
  ['Sunlit Gate Approach', 'sunlit', 10, 8, 6, 'rout', 'Defeat All Raiders', 'op1_terrace'],
  ['Olive Court Parapets', 'sunlit', 10, 8, 6, 'rout', 'Defeat All Raiders'],
  ['Amber Cistern Steps', 'sunlit', 10, 8, 7, 'rout', 'Clear Cistern Stairs'],
  ['Watchtower Switchback', 'sunlit', 11, 8, 7, 'hold', 'Rout Garrison & Hold Crest'],
  ['Siege Overlook Ramp', 'sunlit', 11, 8, 7, 'siege', 'Shatter Siege Engines'],
  ['Solar Citadel Keep', 'sunlit', 11, 9, 8, 'boss', 'Slay Terrace Warden'],
  ['Flooded Aqueduct Locks', 'aqueduct', 10, 8, 6, 'rout', 'Clear Aqueduct Locks', 'op7_aqueduct'],
  ['Sluiceway Crossfire', 'aqueduct', 10, 8, 7, 'rout', 'Defeat Canal Guard'],
  ['Turbine Spillway', 'aqueduct', 11, 8, 7, 'rout', 'Break Sluice Line'],
  ['Weir Terrace Bridge', 'aqueduct', 11, 8, 7, 'siege', 'Silence Lock Ballistas'],
  ['Reservoir High Arch', 'aqueduct', 11, 9, 8, 'rout', 'Capture High Arch'],
  ['Grand Dam Bastion', 'aqueduct', 11, 9, 8, 'boss', 'Defeat Lock Warden'],
  ['Ashen Oil Foundry', 'foundry', 11, 8, 7, 'siege', 'Destroy Foundry Ballista', 'op13_foundry'],
  ['Smelter Pit Walkways', 'foundry', 11, 8, 7, 'rout', 'Purge Sapper Squad'],
  ['Brimstone Vats', 'foundry', 11, 8, 7, 'rout', 'Rout Pyre Watch'],
  ['Brass Crucible Steps', 'foundry', 11, 9, 8, 'siege', 'Shatter Twin Ballistas'],
  ['Slag Conduit Gauntlet', 'foundry', 11, 9, 8, 'rout', 'Breach Inner Smelter'],
  ['Furnace Core Throne', 'foundry', 11, 9, 9, 'boss', 'Slay Forge Warden'],
  ['Obsidian Spire Approach', 'obsidian', 11, 8, 7, 'rout', 'Cross Void Causeway'],
  ['Starfall Ramparts', 'obsidian', 11, 8, 7, 'rout', 'Sweep Spire Parapets'],
  ['Abyssal Conduit Vault', 'obsidian', 11, 9, 8, 'siege', 'Crush Void Artillery'],
  ['Shattered Skybridges', 'obsidian', 11, 9, 8, 'rout', 'Clear Twin Skybridges'],
  ['Crown Ascent Stairs', 'obsidian', 11, 9, 9, 'rout', 'Breach Obsidian Keep'],
  ['Obsidian Crown Sanctum', 'obsidian', 11, 9, 9, 'boss', 'Slay Grand Bastion Warden', 'op24_sanctum'],
];

export const CAMPAIGN_OPERATIONS = RAW_OPS.map(([name, biomeId, width, height, parTurns, objectiveType, objectiveLabel, template], index) => ({
  index,
  name,
  biomeId,
  width,
  height,
  parTurns,
  objectiveType,
  objectiveLabel,
  template: template ?? 'proc',
}));

function setRect(tiles, x0, y0, x1, y1, patch) {
  for (let y = Math.max(0, y0); y <= Math.min(tiles.length - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(tiles[0].length - 1, x1); x++) {
      Object.assign(tiles[y][x], patch);
    }
  }
}

function setCells(tiles, coords, patch) {
  for (const [x, y] of coords) {
    if (tiles[y]?.[x]) Object.assign(tiles[y][x], patch);
  }
}

function populateLayout(op, tiles, rng, isDaily) {
  const { width: w, height: h, template: t } = op;
  let heroSpawns = [];
  let enemySpawns = [];

  if (t === 'op1_terrace') {
    setRect(tiles, 0, 0, 2, 3, { height: 1 });
    setRect(tiles, 0, 0, 2, 2, { height: 2 });
    setRect(tiles, 3, 1, 5, 6, { height: 1 });
    setRect(tiles, 8, 2, 9, 5, { height: 1 });
    setCells(tiles, [[4, 4], [6, 2], [6, 6]], { cover: 'half' });
    setCells(tiles, [[5, 4], [7, 3]], { cover: 'full' });
    setCells(tiles, [[5, 2], [7, 4], [6, 1]], { surface: 'oil' });
    heroSpawns = [
      { classId: 'lancer', x: 3, y: 5 },
      { classId: 'arbalest', x: 2, y: 4 },
      { classId: 'bulwark', x: 3, y: 3 },
      { classId: 'arcanist', x: 2, y: 5 },
    ];
    enemySpawns = [
      { classId: 'halberdier', x: 5, y: 3, hp: 15 },
      { classId: 'skirmisher', x: 8, y: 2, hp: 13 },
      { classId: 'sapper', x: 7, y: 4, hp: 15 },
      { classId: 'halberdier', x: 8, y: 6, hp: 15 },
    ];
  } else if (t === 'op7_aqueduct') {
    setRect(tiles, 0, 0, 2, 7, { height: 1 });
    setRect(tiles, 3, 2, 6, 5, { height: 1 });
    setRect(tiles, 7, 1, 9, 6, { height: 2 });
    setCells(tiles, [[4, 2], [4, 3], [5, 3], [5, 4], [6, 3], [6, 4], [5, 5]], { surface: 'water' });
    setCells(tiles, [[3, 4], [7, 3]], { cover: 'full' });
    setCells(tiles, [[2, 2], [6, 2]], { cover: 'half' });
    heroSpawns = [
      { classId: 'bulwark', x: 2, y: 4 },
      { classId: 'arcanist', x: 2, y: 5 },
      { classId: 'arbalest', x: 0, y: 3 },
      { classId: 'lancer', x: 3, y: 5 },
    ];
    enemySpawns = [
      { classId: 'halberdier', x: 5, y: 3, hp: 15 },
      { classId: 'skirmisher', x: 6, y: 4, hp: 13 },
      { classId: 'skirmisher', x: 4, y: 6, hp: 13 },
      { classId: 'shieldbearer', x: 7, y: 4, hp: 20 },
    ];
  } else if (t === 'op13_foundry') {
    setRect(tiles, 0, 0, 3, 7, { height: 1 });
    setRect(tiles, 8, 1, 10, 6, { height: 2 });
    setCells(tiles, [[4, 3], [5, 3], [6, 3], [5, 4], [6, 4]], { surface: 'oil' });
    setCells(tiles, [[4, 1], [6, 6]], { surface: 'fire' });
    setCells(tiles, [[3, 2], [7, 2], [7, 5]], { cover: 'full' });
    setCells(tiles, [[4, 5], [5, 2]], { cover: 'half' });
    heroSpawns = [
      { classId: 'bulwark', x: 3, y: 4 },
      { classId: 'lancer', x: 2, y: 3 },
      { classId: 'arcanist', x: 2, y: 5 },
      { classId: 'arbalest', x: 1, y: 2 },
    ];
    enemySpawns = [
      { classId: 'ballista', x: 9, y: 3, hp: 20 },
      { classId: 'shieldbearer', x: 6, y: 2, hp: 22 },
      { classId: 'sapper', x: 5, y: 5, hp: 16 },
      { classId: 'halberdier', x: 7, y: 4, hp: 16 },
    ];
  } else if (t === 'op24_sanctum') {
    setRect(tiles, 0, 0, 2, 8, { height: 1 });
    setRect(tiles, 3, 1, 7, 7, { height: 2 });
    setRect(tiles, 8, 2, 10, 6, { height: 3 });
    setCells(tiles, [[4, 0], [5, 0], [4, 8], [5, 8], [6, 4]], { surface: 'chasm' });
    setCells(tiles, [[5, 2], [5, 6], [7, 3], [7, 5]], { cover: 'full' });
    setCells(tiles, [[3, 4], [8, 4]], { cover: 'half' });
    setCells(tiles, [[4, 3], [4, 4], [4, 5]], { surface: 'water' });
    setCells(tiles, [[6, 2], [6, 6]], { surface: 'oil' });
    heroSpawns = [
      { classId: 'bulwark', x: 2, y: 4 },
      { classId: 'lancer', x: 2, y: 2 },
      { classId: 'arbalest', x: 1, y: 6 },
      { classId: 'arcanist', x: 1, y: 3 },
    ];
    enemySpawns = [
      { classId: 'warden', x: 9, y: 4, hp: 36 },
      { classId: 'ballista', x: 8, y: 2, hp: 22 },
      { classId: 'shieldbearer', x: 7, y: 4, hp: 24 },
      { classId: 'sapper', x: 6, y: 5, hp: 17 },
      { classId: 'skirmisher', x: 8, y: 6, hp: 15 },
    ];
  } else {
    const midX = Math.floor(w / 2);
    const midY = Math.floor(h / 2);
    setRect(tiles, 0, 0, 2, h - 1, { height: 1 });
    if (op.index % 2 === 0) {
      setRect(tiles, midX - 1, 1, midX + 1, h - 2, { height: 2 });
      setRect(tiles, w - 3, 0, w - 1, h - 1, { height: 1 });
    } else {
      setRect(tiles, 3, 1, midX, midY, { height: 2 });
      setRect(tiles, w - 3, 1, w - 1, h - 2, { height: 2 });
    }
    if (op.index >= 12) setRect(tiles, w - 2, 2, w - 1, h - 3, { height: 3 });

    tiles[midY][2].height = 1;
    tiles[midY][3].height = 1;
    tiles[midY][w - 3].height = Math.min(2, tiles[midY][w - 3].height);

    const hz = op.biomeId === 'aqueduct' ? 'water' : op.biomeId === 'foundry' ? 'oil' : op.biomeId === 'obsidian' ? 'chasm' : 'oil';
    for (let i = 0; i < 6; i++) {
      const cx = rng.nextInt(3, w - 3);
      const cy = rng.nextInt(1, h - 2);
      if (hz === 'chasm' && (cy === midY || cx <= 2 || cx >= w - 2)) continue;
      tiles[cy][cx].surface = hz;
      if ((hz === 'water' || hz === 'oil') && cx + 1 < w - 2) tiles[cy][cx + 1].surface = hz;
    }
    if (op.biomeId === 'foundry') tiles[1][midX].surface = 'fire';

    [[3, 1], [midX, 2], [midX, h - 3], [w - 4, midY], [w - 3, 1]].forEach(([cx, cy], idx) => {
      if (!tiles[cy]?.[cx]) return;
      if (tiles[cy][cx].surface === 'chasm') tiles[cy][cx].surface = 'stone';
      tiles[cy][cx].cover = idx % 2 === 0 ? 'full' : 'half';
    });

    heroSpawns = [
      { classId: 'bulwark', x: 1, y: Math.max(1, midY - 1) },
      { classId: 'lancer', x: 1, y: Math.min(h - 2, midY + 1) },
      { classId: 'arbalest', x: 0, y: Math.max(0, midY - 2) },
      { classId: 'arcanist', x: 0, y: Math.min(h - 1, midY + 2) },
    ];

    const pool =
      op.objectiveType === 'boss'
        ? ['warden', 'shieldbearer', 'skirmisher', 'sapper', 'halberdier']
        : op.objectiveType === 'siege'
          ? ['ballista', 'shieldbearer', 'halberdier', 'skirmisher', 'sapper']
          : ['halberdier', 'skirmisher', 'sapper', 'shieldbearer'];
    const slots = [[w - 4, midY - 1], [w - 3, midY + 1], [w - 2, midY], [w - 2, 1], [w - 2, h - 2], [w - 5, 2]];
    const count = 4 + (op.index >= 12 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const [ex, ey] = slots[i];
      tiles[ey][ex].cover = 'none';
      tiles[ey][ex].surface = 'stone';
      enemySpawns.push({ classId: pool[i % pool.length], x: ex, y: ey });
    }
  }

  if (isDaily) {
    for (let m = 0; m < 3; m++) {
      const rx = rng.nextInt(3, w - 4);
      const ry = rng.nextInt(1, h - 2);
      if (![...heroSpawns, ...enemySpawns].some((s) => s.x === rx && s.y === ry) && tiles[ry][rx].cover === 'none') {
        tiles[ry][rx].surface = m % 2 === 0 ? 'oil' : 'water';
      }
    }
  }

  for (const sp of [...heroSpawns, ...enemySpawns]) {
    tiles[sp.y][sp.x].cover = 'none';
    if (tiles[sp.y][sp.x].surface === 'chasm') tiles[sp.y][sp.x].surface = 'stone';
  }
  return { heroSpawns, enemySpawns };
}

export function buildOperationMap(opIndex = 0, mode = 'campaign', seed = 2026) {
  const safeIdx = Math.max(0, Math.min(CAMPAIGN_OPERATIONS.length - 1, opIndex));
  const op = CAMPAIGN_OPERATIONS[safeIdx];
  const cfg = GAME_MODES[mode] ?? GAME_MODES.campaign;
  const rng = createSeededRng(seed + safeIdx * 97 + (mode === 'daily' ? 555 : 0));
  const tiles = Array.from({ length: op.height }, (_, y) =>
    Array.from({ length: op.width }, (_, x) => ({ x, y, height: 0, cover: 'none', surface: 'stone', biome: op.biomeId })),
  );
  const { heroSpawns, enemySpawns } = populateLayout(op, tiles, rng, mode === 'daily');

  const units = [
    ...heroSpawns.map((sp, i) => createUnitInstance({ id: `hero_${sp.classId}_${i}`, team: 'hero', classId: sp.classId, x: sp.x, y: sp.y, facing: { dx: 1, dy: 0 } })),
    ...enemySpawns.map((sp, i) => {
      const base = sp.hp ?? (sp.classId === 'warden' ? 34 : sp.classId === 'shieldbearer' ? 22 : sp.classId === 'ballista' ? 20 : 15);
      return createUnitInstance({ id: `enemy_${sp.classId}_${i}`, team: 'enemy', classId: sp.classId, x: sp.x, y: sp.y, hpOverride: Math.round(base * cfg.enemyHpScale), facing: { dx: -1, dy: 0 } });
    }),
  ];

  return {
    ...op,
    number: safeIdx + 1,
    totalOps: CAMPAIGN_OPERATIONS.length,
    biome: BIOMES[op.biomeId],
    tiles,
    units,
  };
}

export function verifyAllCampaignMaps() {
  return CAMPAIGN_OPERATIONS.map((_, i) => {
    const map = buildOperationMap(i, 'campaign', 2026);
    const seen = new Set();
    let validSpawns = true;
    for (const u of map.units) {
      const tile = map.tiles[u.y]?.[u.x];
      const key = `${u.x},${u.y}`;
      if (!tile || tile.cover !== 'none' || tile.surface === 'chasm' || seen.has(key)) validSpawns = false;
      seen.add(key);
    }
    return { index: i, name: map.name, validSpawns };
  });
}
