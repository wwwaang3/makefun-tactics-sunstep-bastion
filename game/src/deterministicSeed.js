/** Deterministic PRNG (Mulberry32) and replay recorder for Sunstep Bastion. */

export function createSeededRng(seedInput = 2026) {
  let state = (Number(seedInput) || 2026) >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed: Number(seedInput) || 2026,
    nextFloat,
    nextInt(minInclusive, maxInclusive) {
      return minInclusive + Math.floor(nextFloat() * (maxInclusive - minInclusive + 1));
    },
    chance(percent) {
      return nextFloat() * 100 < percent;
    },
    rollPercent() {
      return Math.floor(nextFloat() * 100);
    },
    pick(list) {
      return list[Math.floor(nextFloat() * list.length)];
    },
  };
}

export function getDailySkirmishSeed(date = new Date()) {
  const yyyy = date.getUTCFullYear();
  const mm = date.getUTCMonth() + 1;
  const dd = date.getUTCDate();
  return yyyy * 10000 + mm * 100 + dd;
}

export class BattleReplayLog {
  constructor(seed, opIndex, mode) {
    this.seed = seed;
    this.opIndex = opIndex;
    this.mode = mode;
    this.events = [];
  }

  record(type, payload) {
    this.events.push({
      seq: this.events.length + 1,
      type,
      ...payload,
    });
  }

  exportSummary() {
    return {
      seed: this.seed,
      opIndex: this.opIndex,
      mode: this.mode,
      count: this.events.length,
    };
  }
}
