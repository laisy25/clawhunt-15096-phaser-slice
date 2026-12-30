import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, freePort, startPreview, launchBrowser, openGame,
  holdKey, startPlaying, snapshot, nearestEnemy, worldToPage,
} from './harness.mjs';

const EVIDENCE = path.join(ROOT, 'evidence');
fs.mkdirSync(EVIDENCE, { recursive: true });

const port = await freePort();
const server = await startPreview(port);
const browser = await launchBrowser();
const report = { startedAt: new Date().toISOString(), steps: [] };

function pass(name, detail) {
  report.steps.push({ name, ok: true, detail });
  console.log(`PASS ${name}${detail ? ` :: ${JSON.stringify(detail)}` : ''}`);
}

try {
  const { page, errors, failedRequests } = await openGame(browser, server.url, 'E2E-15096');
  let s = await snapshot(page);
  assert.equal(s.scene, 'TitleScene');
  pass('title scene loads', { scene: s.scene });
  await page.screenshot({ path: path.join(EVIDENCE, '01-title.png') });

  await startPlaying(page);
  await page.waitForFunction(() => window.__SLICE__.snapshot().wave === 1 && window.__SLICE__.snapshot().state === 'playing', null, { timeout: 6000 });
  s = await snapshot(page);
  assert.equal(s.player.x, 800);
  assert.equal(s.player.y, 450);
  assert.equal(s.player.hp, 100);
  pass('enter starts a seeded run', { seed: s.seed, wave: s.wave, hp: s.player.hp });

  await page.keyboard.down('d');
  await page.waitForTimeout(600);
  await page.keyboard.up('d');
  s = await snapshot(page);
  assert.ok(s.player.x > 880, `player.x should increase, got ${s.player.x}`);
  await page.keyboard.down('w');
  await page.waitForTimeout(420);
  await page.keyboard.up('w');
  s = await snapshot(page);
  assert.ok(s.player.y < 420, `player.y should decrease, got ${s.player.y}`);
  pass('WASD moves the player', { x: s.player.x, y: s.player.y });

  await page.waitForFunction(() => window.__SLICE__.snapshot().player.dashReady, null, { timeout: 5000 });
  await holdKey(page, ' ', 90);
  await page.waitForFunction(() => window.__SLICE__.snapshot().player.dashCooldownRemainingMs > 0, null, { timeout: 1500 });
  s = await snapshot(page);
  assert.equal(s.player.dashReady, false);
  pass('space triggers phase dash + cooldown', { cooldownRemainingMs: s.player.dashCooldownRemainingMs });

  const canvas = page.locator('canvas');
  const rect = await canvas.boundingBox();
  assert.ok(rect && rect.width > 1000, 'canvas should be visible');
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();

  const pressed = new Set();
  const setKeys = async (wanted) => {
    for (const key of [...pressed]) {
      if (!wanted.has(key)) { await page.keyboard.up(key); pressed.delete(key); }
    }
    for (const key of wanted) {
      if (!pressed.has(key)) { await page.keyboard.down(key); pressed.add(key); }
    }
  };

  let killed = false;
  let lastSnapshot = null;
  for (let tick = 0; tick < 90; tick += 1) {
    lastSnapshot = await snapshot(page);
    if (lastSnapshot.state !== 'playing') break;
    if (lastSnapshot.kills > 0) {
      killed = true;
      break;
    }
    const target = nearestEnemy(lastSnapshot);
    if (target) {
      const aim = worldToPage(rect, target.x, target.y);
      await page.mouse.move(aim.x, aim.y);
      const wanted = new Set();
      if (lastSnapshot.player.x - target.x > 40) wanted.add('d');
      if (lastSnapshot.player.x - target.x < -40) wanted.add('a');
      if (lastSnapshot.player.y - target.y > 40) wanted.add('s');
      if (lastSnapshot.player.y - target.y < -40) wanted.add('w');
      await setKeys(wanted);
    }
    await page.waitForTimeout(100);
  }
  await setKeys(new Set());
  await page.mouse.up();
  s = await snapshot(page);
  assert.ok(killed, `expected at least one kill; state=${s.state} hp=${s.player.hp} enemies=${s.enemies.length} bullets=${s.playerBullets}`);
  assert.ok(s.score >= 10, `score should rise after a kill, got ${s.score}`);
  pass('mouse aim + held fire destroys an enemy and scores', { kills: s.kills, score: s.score, bulletsSeen: s.playerBullets });
  await page.screenshot({ path: path.join(EVIDENCE, '02-combat.png') });

  await holdKey(page, 'p', 90);
  await page.waitForFunction(() => window.__SLICE__.snapshot().state === 'paused', null, { timeout: 1500 });
  const pausedAt = await snapshot(page);
  await page.waitForTimeout(400);
  const stillPaused = await snapshot(page);
  assert.equal(stillPaused.wave, pausedAt.wave);
  assert.equal(stillPaused.player.hp, pausedAt.player.hp);
  pass('P pauses the simulation', { wave: pausedAt.wave, hp: pausedAt.player.hp });
  await holdKey(page, 'p', 90);
  await page.waitForFunction(() => window.__SLICE__.snapshot().state === 'playing', null, { timeout: 1500 });
  pass('P resumes the simulation', {});

  await page.waitForFunction(() => {
    const state = window.__SLICE__.snapshot().state;
    return state === 'gameover' || state === 'victory';
  }, null, { timeout: 60000 });
  s = await snapshot(page);
  assert.equal(s.state, 'gameover', `standing still should end in gameover, got ${s.state}`);
  assert.equal(s.player.hp, 0);
  pass('enemy pressure ends an idle run', { wave: s.wave, score: s.score, kills: s.kills });
  await page.screenshot({ path: path.join(EVIDENCE, '03-gameover.png') });

  await holdKey(page, 'r', 90);
  await page.waitForFunction(() => {
    const snap = window.__SLICE__.snapshot();
    return snap.scene === 'GameScene' && snap.state === 'playing' && snap.wave === 1;
  }, null, { timeout: 6000 });
  s = await snapshot(page);
  assert.equal(s.score, 0);
  assert.equal(s.player.hp, 100);
  assert.equal(s.player.x, 800);
  assert.equal(s.player.y, 450);
  pass('R restarts cleanly', { score: s.score, hp: s.player.hp, seed: s.seed });

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  assert.deepEqual(failedRequests, [], `failed requests: ${failedRequests.join(' | ')}`);
  pass('no console errors or failed requests', { errors: 0 });

  report.ok = true;
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(EVIDENCE, 'e2e-report.json'), JSON.stringify(report, null, 2));
  console.log(`E2E OK (${report.steps.length} steps)`);
} catch (error) {
  report.ok = false;
  report.error = error.stack || String(error);
  fs.writeFileSync(path.join(EVIDENCE, 'e2e-report.json'), JSON.stringify(report, null, 2));
  console.error(`E2E FAILED: ${error.stack || error}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.stop();
}
