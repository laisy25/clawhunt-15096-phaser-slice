import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng, hashSeed, mulberry32 } from '../src/systems/rng.js';
import {
  BALANCE, ENEMY_TYPES, UPGRADES, WAVE_PLAN, WORLD,
  buildWaveSpawnList, enemyHpForWave, rollUpgradeChoices,
} from '../src/systems/balance.js';

test('seed hashing is stable across calls', () => {
  assert.equal(hashSeed('SHARDLINE'), 1360062305);
  assert.equal(hashSeed('SHARDLINE'), hashSeed('SHARDLINE'));
  assert.notEqual(hashSeed('SHARDLINE'), hashSeed('shardline'));
});

test('mulberry32 produces the pinned sequence', () => {
  const next = mulberry32(hashSeed('SHARDLINE'));
  const values = Array.from({ length: 5 }, () => Number(next().toFixed(9)));
  assert.deepEqual(values, [0.717354235, 0.38630257, 0.910171835, 0.566073811, 0.21658933]);
});

test('Rng.float and Rng.int are reproducible per seed', () => {
  const a = new Rng('SHARDLINE');
  const b = new Rng('SHARDLINE');
  assert.deepEqual(
    Array.from({ length: 6 }, () => a.int(0, 99)),
    [71, 38, 91, 56, 21, 23],
  );
  assert.deepEqual(
    Array.from({ length: 6 }, () => b.int(0, 99)),
    [71, 38, 91, 56, 21, 23],
  );
});

test('Rng.int stays inside the inclusive range', () => {
  const rng = new Rng('RANGE');
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < 2000; i += 1) {
    const value = rng.int(-3, 7);
    assert.ok(Number.isInteger(value));
    assert.ok(value >= -3 && value <= 7);
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  assert.ok(min <= -1 && max >= 6);
});

test('Rng.shuffle is a deterministic permutation', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'];
  const first = new Rng('SHUFFLE').shuffle(items);
  const second = new Rng('SHUFFLE').shuffle(items);
  assert.deepEqual(first, second);
  assert.deepEqual(first.slice().sort(), items.slice().sort());
  assert.notDeepEqual(first, items);
});

test('wave plan declares five mixed waves plus the boss', () => {
  assert.equal(WAVE_PLAN.length, 6);
  assert.deepEqual(WAVE_PLAN.map((wave) => wave.spawns.flatMap(([, n]) => Array(n).fill(1)).length), [4, 6, 9, 11, 14, 1]);
  assert.deepEqual(WAVE_PLAN.map((wave) => wave.label), ['CONTACT', 'PRESSURE', 'FISSION', 'ENCIRCLE', 'STORM', 'WARDEN']);
  assert.ok(WAVE_PLAN.slice(0, 5).every((wave) => wave.spawns.every(([type]) => type !== 'boss')));
  assert.deepEqual(WAVE_PLAN[5].spawns, [['boss', 1]]);
});

test('wave 1 is fully shuffled per seed and wave 2 keeps gunners', () => {
  const wave1 = buildWaveSpawnList(WAVE_PLAN[0], new Rng('W1'));
  assert.deepEqual(wave1, ['drone', 'drone', 'drone', 'drone']);
  const wave2 = buildWaveSpawnList(WAVE_PLAN[1], new Rng('W2'));
  assert.deepEqual(wave2, ['drone', 'drone', 'drone', 'gunner', 'drone', 'gunner']);
  assert.equal(wave2.filter((type) => type === 'gunner').length, 2);
});

test('spawn lists are reproducible and boss stays last when mixed', () => {
  const plan = { label: 'TEST', spawns: [['drone', 3], ['boss', 1]] };
  const a = buildWaveSpawnList(plan, new Rng('MIX'));
  const b = buildWaveSpawnList(plan, new Rng('MIX'));
  assert.deepEqual(a, b);
  assert.equal(a[a.length - 1], 'boss');
  assert.equal(a.length, 4);
});

test('enemy hp scales 8% per wave and never drops below 1', () => {
  assert.deepEqual([0, 1, 3, 5].map((wave) => enemyHpForWave(28, wave)), [28, 30, 35, 39]);
  assert.equal(enemyHpForWave(1, 50), 5);
  assert.ok(enemyHpForWave(1, 0) >= 1);
});

test('enemy roster defines the five behaviors and boss stats', () => {
  assert.deepEqual(Object.keys(ENEMY_TYPES).sort(), ['boss', 'drone', 'gunner', 'shard', 'splitter']);
  assert.equal(ENEMY_TYPES.boss.hp, 860);
  assert.equal(ENEMY_TYPES.boss.radialIntervalMs, 1150);
  assert.equal(ENEMY_TYPES.splitter.behavior, 'splitter');
  assert.equal(ENEMY_TYPES.shard.speed > ENEMY_TYPES.drone.speed, true);
});

test('upgrade choices are three unique entries and respect picks', () => {
  const choices = rollUpgradeChoices(new Rng('UP'), [], 3);
  assert.deepEqual(choices.map((u) => u.id), ['dash', 'hull', 'rate']);
  assert.equal(new Set(choices.map((u) => u.id)).size, 3);
  const afterPick = rollUpgradeChoices(new Rng('UP'), ['dash'], 3);
  assert.ok(afterPick.every((u) => u.id !== 'dash'));
  assert.equal(UPGRADES.length, 4);
});

test('each upgrade mutates only its documented stats', () => {
  const byId = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
  const base = () => ({ ...BALANCE.player, hp: BALANCE.player.maxHp });

  const damage = base();
  byId.damage.apply(damage);
  assert.equal(damage.bulletDamage, 30);

  const rate = base();
  byId.rate.apply(rate);
  assert.equal(rate.fireIntervalMs, 123);

  const dash = base();
  byId.dash.apply(dash);
  assert.equal(dash.dashCooldownMs, 863);
  assert.equal(dash.dashBonusInvulnMs, 80);

  const hull = base();
  hull.hp = 40;
  byId.hull.apply(hull);
  assert.equal(hull.maxHp, 125);
  assert.equal(hull.hp, 65);
});

test('hard-mode baseline numbers stay pinned', () => {
  assert.deepEqual(WORLD, { width: 1600, height: 900 });
  assert.equal(BALANCE.player.maxHp, 100);
  assert.equal(BALANCE.player.speed, 265);
  assert.equal(BALANCE.player.fireIntervalMs, 150);
  assert.equal(BALANCE.player.bulletDamage, 24);
  assert.equal(BALANCE.player.dashMs, 130);
  assert.equal(BALANCE.player.contactInvulnMs, 650);
  assert.equal(BALANCE.enemyHpPerWave, 0.08);
});
