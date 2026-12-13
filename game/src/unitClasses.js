/** Unit classes, enemy archetypes, skills, and unit instance factory. */

export const SKILL_MAP = {
  bastion_mace: { id: 'bastion_mace', name: 'Bastion Mace', short: 'Mace', minRange: 1, maxRange: 1, baseDmg: 7, baseHit: 95, kind: 'melee', element: 'physical', knockback: 0, desc: 'Heavy bronze mace strike with reliable accuracy.' },
  shield_bash: { id: 'shield_bash', name: 'Shield Bash', short: 'Bash', minRange: 1, maxRange: 1, baseDmg: 6, baseHit: 92, kind: 'melee', element: 'physical', knockback: 1, desc: 'Slams target back 1 tile (+4 Wall Crash or Chasm drop).' },
  iron_bulwark: { id: 'iron_bulwark', name: 'Iron Bulwark', short: 'Guard', minRange: 0, maxRange: 0, baseDmg: 0, baseHit: 100, kind: 'self', element: 'physical', knockback: 0, desc: '+5 Shield and Full Parapet cover stance until next turn.' },
  gale_bolt: { id: 'gale_bolt', name: 'Gale Bolt', short: 'Gale Bolt', minRange: 2, maxRange: 5, baseDmg: 8, baseHit: 82, kind: 'ranged', element: 'physical', knockback: 0, desc: 'Precision arbalest bolt; excels from High Ground & Flanking.' },
  pinning_quarrel: { id: 'pinning_quarrel', name: 'Pinning Quarrel', short: 'Pin Bolt', minRange: 2, maxRange: 5, baseDmg: 6, baseHit: 86, kind: 'ranged', element: 'physical', knockback: 0, appliesPinned: true, desc: 'Locks enemy greaves (-2 Move for 1 round).' },
  watchtower_overwatch: { id: 'watchtower_overwatch', name: 'Overwatch', short: 'Watch', minRange: 0, maxRange: 0, baseDmg: 0, baseHit: 100, kind: 'self', element: 'physical', knockback: 0, desc: 'Intercepts the next enemy moving within range.' },
  cinder_bolt: { id: 'cinder_bolt', name: 'Cinder Bolt', short: 'Cinder', minRange: 1, maxRange: 4, baseDmg: 7, baseHit: 90, kind: 'ranged', element: 'fire', knockback: 0, desc: 'Solar ember bolt; ignites Oil Slicks (+6 Burn combo).' },
  spark_arc: { id: 'spark_arc', name: 'Spark Arc', short: 'Spark Arc', minRange: 1, maxRange: 4, baseDmg: 6, baseHit: 92, kind: 'ranged', element: 'shock', knockback: 0, desc: 'Arcs across connected Water Conduits (+5 Shock combo).' },
  frost_deluge: { id: 'frost_deluge', name: 'Frost Deluge', short: 'Deluge', minRange: 1, maxRange: 4, baseDmg: 4, baseHit: 94, kind: 'ranged', element: 'water', knockback: 0, desc: 'Douses Fire, floods tile with Water, and slows target.' },
  sun_pike: { id: 'sun_pike', name: 'Sun-Pike Thrust', short: 'Sun-Pike', minRange: 1, maxRange: 2, baseDmg: 8, baseHit: 92, kind: 'melee', element: 'physical', knockback: 0, desc: 'Long 2-tile reach lance strike across low parapets.' },
  lunging_skewer: { id: 'lunging_skewer', name: 'Lunging Skewer', short: 'Skewer', minRange: 1, maxRange: 2, baseDmg: 7, baseHit: 90, kind: 'pierce', element: 'physical', knockback: 0, desc: 'Pierces up to 2 enemies in a line and surges forward.' },
  tempo_swap: { id: 'tempo_swap', name: 'Tempo Swap', short: 'Swap', minRange: 1, maxRange: 3, baseDmg: 0, baseHit: 100, kind: 'ally_swap', element: 'physical', knockback: 0, desc: 'Swaps tiles with an ally to rescue or set up flanks.' },
  halberd_cleave: { id: 'halberd_cleave', name: 'Halberd Cleave', short: 'Halberd', minRange: 1, maxRange: 1, baseDmg: 6, baseHit: 86, kind: 'melee', element: 'physical', knockback: 0, desc: 'Heavy polearm strike.' },
  sling_shot: { id: 'sling_shot', name: 'Lead Sling', short: 'Sling', minRange: 2, maxRange: 4, baseDmg: 5, baseHit: 84, kind: 'ranged', element: 'physical', knockback: 0, desc: 'Swift ranged stone shot.' },
  brimstone_bomb: { id: 'brimstone_bomb', name: 'Brimstone Lob', short: 'Oil Lob', minRange: 1, maxRange: 3, baseDmg: 5, baseHit: 84, kind: 'ranged', element: 'fire', knockback: 0, desc: 'Ignites oil and scorches landing tile.' },
  pavise_slam: { id: 'pavise_slam', name: 'Pavise Slam', short: 'Slam', minRange: 1, maxRange: 1, baseDmg: 5, baseHit: 88, kind: 'melee', element: 'physical', knockback: 1, desc: 'Heavy shield shove.' },
  siege_bolt: { id: 'siege_bolt', name: 'Siege Lance', short: 'Siege Bolt', minRange: 2, maxRange: 7, baseDmg: 10, baseHit: 88, kind: 'line_siege', element: 'physical', knockback: 1, desc: 'Piercing crimson siege bolt along telegraphed lane.' },
  warden_greataxe: { id: 'warden_greataxe', name: 'Dread Twin-Axe', short: 'Twin-Axe', minRange: 1, maxRange: 1, baseDmg: 9, baseHit: 90, kind: 'melee', element: 'physical', knockback: 1, desc: 'Crushing dread-plate execution strike.' },
};

export const HERO_CLASSES = {
  bulwark: { classId: 'bulwark', title: 'Bulwark Vanguard', defaultName: 'Vaelen', maxHp: 28, moveRange: 3, initiative: 7, skills: ['bastion_mace', 'shield_bash', 'iron_bulwark'] },
  arbalest: { classId: 'arbalest', title: 'Gale Arbalest', defaultName: 'Lyra', maxHp: 20, moveRange: 4, initiative: 10, skills: ['gale_bolt', 'pinning_quarrel', 'watchtower_overwatch'] },
  arcanist: { classId: 'arcanist', title: 'Ember Arcanist', defaultName: 'Soren', maxHp: 19, moveRange: 3, initiative: 8, skills: ['cinder_bolt', 'spark_arc', 'frost_deluge'] },
  lancer: { classId: 'lancer', title: 'Chrono Lancer', defaultName: 'Kael', maxHp: 22, moveRange: 5, initiative: 11, skills: ['sun_pike', 'lunging_skewer', 'tempo_swap'] },
};

export const ENEMY_ARCHETYPES = {
  halberdier: { classId: 'halberdier', title: 'Iron Halberdier', maxHp: 15, moveRange: 3, initiative: 6, skills: ['halberd_cleave'] },
  skirmisher: { classId: 'skirmisher', title: 'Sling Skirmisher', maxHp: 13, moveRange: 4, initiative: 9, skills: ['sling_shot'] },
  sapper: { classId: 'sapper', title: 'Brimstone Sapper', maxHp: 15, moveRange: 3, initiative: 7, skills: ['brimstone_bomb'] },
  shieldbearer: { classId: 'shieldbearer', title: 'Shield-Bearer', maxHp: 22, moveRange: 2, initiative: 5, skills: ['pavise_slam'] },
  ballista: { classId: 'ballista', title: 'Siege Ballista', maxHp: 20, moveRange: 1, initiative: 4, skills: ['siege_bolt'] },
  warden: { classId: 'warden', title: 'Bastion Warden', maxHp: 34, moveRange: 3, initiative: 9, skills: ['warden_greataxe'] },
};

export function getUnitSkillList(unit) {
  return unit.skills.map((id) => SKILL_MAP[id]).filter(Boolean);
}

export function createUnitInstance({ id, team, classId, x, y, hpOverride, nameOverride, facing }) {
  const def = team === 'hero' ? HERO_CLASSES[classId] : ENEMY_ARCHETYPES[classId];
  const maxHp = hpOverride ?? def.maxHp;
  return {
    id,
    name: nameOverride ?? (team === 'hero' ? def.defaultName : def.title),
    title: def.title,
    team,
    classId,
    x,
    y,
    visualX: x,
    visualY: y,
    lungeX: 0,
    lungeY: 0,
    hitFlash: 0,
    facing: facing ?? (team === 'hero' ? { dx: 1, dy: 0 } : { dx: -1, dy: 0 }),
    hp: maxHp,
    maxHp,
    shield: classId === 'shieldbearer' ? 4 : classId === 'warden' ? 6 : 0,
    moveRange: def.moveRange,
    initiative: def.initiative,
    skills: [...def.skills],
    hasMoved: false,
    hasActed: false,
    actedThisRound: false,
    alive: true,
    statuses: {
      burn: 0,
      pinned: 0,
      guard: false,
      overwatch: false,
      shocked: false,
    },
    telegraph: null,
  };
}
