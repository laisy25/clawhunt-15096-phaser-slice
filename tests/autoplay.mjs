import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, freePort, startPreview, launchBrowser, openGame, holdKey, startPlaying,
  snapshot, nearestEnemy, worldToPage,
} from './harness.mjs';

const seed = process.argv[2] || 'AUTO-15096';
const maxMs = Number(process.argv[3] || 180000);
const EVIDENCE = path.join(ROOT, 'evidence');
const PhaserClamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
fs.mkdirSync(EVIDENCE, { recursive: true });

const port = await freePort();
const server = await startPreview(port);
const browser = await launchBrowser();
const startedAt = Date.now();
const report = { seed, maxMs, steps: [], events: [] };

try {
  const { page, errors, failedRequests } = await openGame(browser, server.url, seed);
  await page.screenshot({ path: path.join(EVIDENCE, 'autoplay-01-title.png') });
  await startPlaying(page);
  const canvas = page.locator('canvas');
  const rect = await canvas.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2 - 80);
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

  let lastWave = 0;
  let lastState = '';
  let lastDash = 0;
  let sawBoss = false;
  let sawUpgrade = false;
  const wavesSeen = new Set();
  let finalSnapshot = null;

  for (let tick = 0; Date.now() - startedAt < maxMs; tick += 1) {
    const s = await snapshot(page);
    finalSnapshot = s;
    if (s.wave !== lastWave) {
      report.events.push({ atMs: Date.now() - startedAt, type: 'wave', wave: s.wave, label: s.waveLabel });
      lastWave = s.wave;
      wavesSeen.add(s.wave);
    }
    if (s.state !== lastState) {
      report.events.push({ atMs: Date.now() - startedAt, type: 'state', state: s.state });
      lastState = s.state;
    }
    if (s.boss && !sawBoss) {
      sawBoss = true;
      report.events.push({ atMs: Date.now() - startedAt, type: 'boss', hp: s.boss.hp, phase: s.boss.phase });
      await page.screenshot({ path: path.join(EVIDENCE, 'autoplay-04-boss.png') });
    }

    if (s.state === 'upgrade') {
      if (!sawUpgrade) {
        sawUpgrade = true;
        await page.screenshot({ path: path.join(EVIDENCE, 'autoplay-03-upgrade.png') });
      }
      const choices = s.upgradeChoices;
      let pick = 0;
      const order = s.player.hp < s.player.maxHp * 0.62
        ? ['hull', 'damage', 'rate', 'dash']
        : ['damage', 'rate', 'hull', 'dash'];
      for (const id of order) {
        const index = choices.findIndex((c) => c.id === id);
        if (index >= 0) { pick = index; break; }
      }
      await setKeys(new Set());
      await holdKey(page, String(pick + 1), 90);
      await page.waitForTimeout(180);
      report.events.push({ atMs: Date.now() - startedAt, type: 'upgrade', picked: choices[pick]?.id });
      await page.mouse.down();
      continue;
    }

    if (s.state === 'gameover' || s.state === 'victory') {
      await page.screenshot({ path: path.join(EVIDENCE, `autoplay-05-${s.state}.png`) });
      break;
    }
    if (s.state !== 'playing') {
      await page.waitForTimeout(120);
      continue;
    }

    const target = nearestEnemy(s);
    const boss = s.boss;
    let closeMinion = null;
    let closeMinionDist = Infinity;
    for (const enemy of s.enemies) {
      if (enemy.type === 'boss') continue;
      const dist = Math.hypot(enemy.x - s.player.x, enemy.y - s.player.y);
      if (dist < closeMinionDist) { closeMinionDist = dist; closeMinion = enemy; }
    }
    const focus = boss && (!closeMinion || closeMinionDist > 130) ? boss : (closeMinion || target);
    if (focus) {
      const aim = worldToPage(rect, focus.x, focus.y);
      await page.mouse.move(aim.x, aim.y);
    } else {
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height * 0.25);
    }

    let vx = 0;
    let vy = 0;
    if (boss) {
      // Orbit the boss at ~330px and avoid incoming fire.
      const ang = Math.atan2(s.player.y - boss.y, s.player.x - boss.x);
      const orbit = ang + 0.55;
      const desiredX = PhaserClamp(boss.x + Math.cos(orbit) * 330, 120, 1480);
      const desiredY = PhaserClamp(boss.y + Math.sin(orbit) * 330, 120, 780);
      vx = desiredX - s.player.x;
      vy = desiredY - s.player.y;
      const len = Math.hypot(vx, vy) || 1;
      vx = (vx / len) * 1.4;
      vy = (vy / len) * 1.4;
    } else {
      // Kite: repel from nearby enemies, pull toward the arena centre near edges.
      for (const enemy of s.enemies) {
        const dx = s.player.x - enemy.x;
        const dy = s.player.y - enemy.y;
        const dist = Math.max(30, Math.hypot(dx, dy));
        const weight = Math.max(0, 330 - dist) / 330;
        vx += (dx / dist) * weight;
        vy += (dy / dist) * weight;
      }
      const cx = 800 - s.player.x;
      const cy = 450 - s.player.y;
      const edge = Math.max(0, 210 - Math.min(s.player.x, 1600 - s.player.x, s.player.y, 900 - s.player.y)) / 210;
      if (edge > 0) {
        const clen = Math.hypot(cx, cy) || 1;
        vx += (cx / clen) * edge * 2.2;
        vy += (cy / clen) * edge * 2.2;
      }
      // Add a slight strafe so gunner fire lanes have to track.
      if (target) {
        const tx = target.x - s.player.x;
        const ty = target.y - s.player.y;
        const tlen = Math.hypot(tx, ty) || 1;
        vx += (-ty / tlen) * 0.35;
        vy += (tx / tlen) * 0.35;
      }
    }

    // Direct bullet avoidance dominates whenever a round gets close.
    let nearBullet = false;
    for (const bullet of s.enemyBulletList || []) {
      const dx = s.player.x - bullet.x;
      const dy = s.player.y - bullet.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 105) {
        const weight = (105 - dist) / 105;
        vx += (dx / Math.max(12, dist)) * weight * 3.2;
        vy += (dy / Math.max(12, dist)) * weight * 3.2;
        if (dist < 42) nearBullet = true;
      }
    }
    // Keep a little distance from chasers while orbiting the boss.
    if (boss) {
      for (const enemy of s.enemies) {
        if (enemy.type === 'boss') continue;
        const dx = s.player.x - enemy.x;
        const dy = s.player.y - enemy.y;
        const dist = Math.max(20, Math.hypot(dx, dy));
        if (dist < 150) {
          vx += (dx / dist) * ((150 - dist) / 150) * 1.6;
          vy += (dy / dist) * ((150 - dist) / 150) * 1.6;
        }
      }
    }

    const wanted = new Set();
    if (vx > 0.2) wanted.add('d');
    if (vx < -0.2) wanted.add('a');
    if (vy > 0.2) wanted.add('s');
    if (vy < -0.2) wanted.add('w');
    await setKeys(wanted);

    if (target) {
      const dist = Math.hypot(target.x - s.player.x, target.y - s.player.y);
      if ((dist < 170 || nearBullet) && s.player.dashReady && Date.now() - lastDash > 450) {
        lastDash = Date.now();
        await page.keyboard.press('Space');
      }
    }
    await page.waitForTimeout(70);
  }

  await setKeys(new Set());
  await page.mouse.up();

  report.ok = true;
  report.endedAt = new Date().toISOString();
  report.durationMs = Date.now() - startedAt;
  report.final = finalSnapshot;
  report.wavesSeen = [...wavesSeen].sort((a, b) => a - b);
  report.sawBoss = sawBoss;
  report.sawUpgrade = sawUpgrade;
  report.consoleErrors = errors;
  report.failedRequests = failedRequests;
  report.finished = finalSnapshot && (finalSnapshot.state === 'victory' || finalSnapshot.state === 'gameover');

  fs.writeFileSync(path.join(EVIDENCE, `autoplay-${seed}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    seed,
    durationMs: report.durationMs,
    state: finalSnapshot?.state,
    wave: finalSnapshot?.wave,
    hp: finalSnapshot?.player?.hp,
    score: finalSnapshot?.score,
    kills: finalSnapshot?.kills,
    upgrades: finalSnapshot?.upgradesPicked,
    wavesSeen: report.wavesSeen,
    sawBoss,
    events: report.events,
    consoleErrors: errors,
    failedRequests,
  }, null, 2));
} catch (error) {
  report.ok = false;
  report.error = error.stack || String(error);
  fs.writeFileSync(path.join(EVIDENCE, `autoplay-${seed}.json`), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.stop();
}
