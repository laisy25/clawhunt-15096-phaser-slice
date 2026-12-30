// Pure balance data and wave planning for the Shardline slice.
// Every number that defines "hard" difficulty lives here so tests and docs can cite it.

export const WORLD = Object.freeze({ width: 1600, height: 900 });

export const BALANCE = Object.freeze({
  player: {
    maxHp: 100,
    speed: 265,
    radius: 16,
    fireIntervalMs: 150,
    bulletSpeed: 780,
    bulletDamage: 24,
    bulletLifeMs: 1100,
    dashSpeed: 780,
    dashMs: 130,
    dashCooldownMs: 1150,
    dashBonusInvulnMs: 0,
    contactInvulnMs: 650,
  },
  enemyHpPerWave: 0.08,
  spawnIntervalMs: [360, 760],
  waveGapMs: 1900,
});

export const ENEMY_TYPES = Object.freeze({
  drone: {
    texture: 'drone', hp: 28, speed: 108, damage: 10, score: 10,
    radius: 14, behavior: 'chase',
  },
  gunner: {
    texture: 'gunner', hp: 46, speed: 64, damage: 12, score: 25,
    radius: 15, behavior: 'gunner', fireIntervalMs: 1500, bulletSpeed: 315,
    keepMin: 285, keepMax: 430,
  },
  splitter: {
    texture: 'splitter', hp: 60, speed: 80, damage: 14, score: 30,
    radius: 18, behavior: 'splitter',
  },
  shard: {
    texture: 'shard', hp: 12, speed: 172, damage: 8, score: 5,
    radius: 8, behavior: 'chase',
  },
  boss: {
    texture: 'boss', hp: 860, speed: 72, damage: 22, score: 500,
    radius: 50, behavior: 'boss', radialIntervalMs: 1150, aimedIntervalMs: 2200,
    bulletSpeed: 285, summonEveryMs: 7000,
  },
});

/** Five mixed waves plus a boss. The client asked for "hard", so later waves stack fire lanes. */
export const WAVE_PLAN = Object.freeze([
  { label: 'CONTACT', spawns: [['drone', 4]] },
  { label: 'PRESSURE', spawns: [['drone', 4], ['gunner', 2]] },
  { label: 'FISSION', spawns: [['drone', 5], ['gunner', 2], ['splitter', 2]] },
  { label: 'ENCIRCLE', spawns: [['drone', 6], ['gunner', 3], ['splitter', 2]] },
  { label: 'STORM', spawns: [['drone', 7], ['gunner', 4], ['splitter', 3]] },
  { label: 'WARDEN', spawns: [['boss', 1]] },
]);

export const UPGRADES = Object.freeze([
  {
    id: 'damage', name: 'OVERCHARGE', desc: '+25% bullet damage', key: '1',
    apply: (stats) => { stats.bulletDamage *= 1.25; },
  },
  {
    id: 'rate', name: 'CYCLIC FEED', desc: '-18% fire interval', key: '2',
    apply: (stats) => { stats.fireIntervalMs = Math.max(70, Math.round(stats.fireIntervalMs * 0.82)); },
  },
  {
    id: 'dash', name: 'PHASE DRIVE', desc: '-25% dash cooldown, +80ms i-frames', key: '3',
    apply: (stats) => {
      stats.dashCooldownMs = Math.round(stats.dashCooldownMs * 0.75);
      stats.dashBonusInvulnMs += 80;
    },
  },
  {
    id: 'hull', name: 'ABLATIVE PLATE', desc: '+25 max HP and repair 25', key: '4',
    apply: (stats) => { stats.maxHp += 25; stats.hp = Math.min(stats.maxHp, stats.hp + 25); },
  },
]);

/** Expand a wave into a reproducible spawn order for the given RNG. */
export function buildWaveSpawnList(wavePlan, rng) {
  const list = [];
  for (const [type, count] of wavePlan.spawns) {
    for (let i = 0; i < count; i += 1) list.push(type);
  }
  // Keep the boss as the final spawn if a wave mixes types.
  const bossIndex = list.indexOf('boss');
  if (bossIndex >= 0) {
    const bosses = list.filter((type) => type === 'boss');
    const rest = list.filter((type) => type !== 'boss');
    return [...rng.shuffle(rest), ...bosses];
  }
  return rng.shuffle(list);
}

export function enemyHpForWave(baseHp, waveIndex) {
  return Math.max(1, Math.round(baseHp * (1 + BALANCE.enemyHpPerWave * Math.max(0, waveIndex))));
}

export function rollUpgradeChoices(rng, alreadyPicked = [], count = 3) {
  const pool = UPGRADES.filter((u) => !alreadyPicked.includes(u.id));
  const candidates = pool.length >= count ? pool : UPGRADES.slice();
  return rng.shuffle(candidates).slice(0, count);
}
