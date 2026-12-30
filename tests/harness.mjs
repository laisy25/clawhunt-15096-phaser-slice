import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

export const ROOT = path.resolve(import.meta.dirname, '..');

export async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

export async function startPreview(port) {
  const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

  const url = `http://127.0.0.1:${port}/`;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`vite preview exited early: ${stderr}`);
    try {
      const response = await fetch(url);
      if (response.ok) return { url, stop: () => child.kill() };
    } catch {
      // server still warming up
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  child.kill();
  throw new Error(`vite preview did not start: ${stderr}`);
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) throw new Error('No Chrome/Edge executable found; set CHROME_PATH');
  return found;
}

export async function launchBrowser() {
  return chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });
}

export async function openGame(browser, url, seed, extraQuery = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  const failedRequests = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()} :: ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(`${url}?seed=${encodeURIComponent(seed)}${extraQuery}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__SLICE__ && window.__SLICE__.snapshot().scene === 'TitleScene', null, { timeout: 20000 });
  return { page, errors, failedRequests };
}

export async function holdKey(page, key, ms = 90) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

export async function startPlaying(page) {
  await holdKey(page, 'Enter', 80);
  await page.waitForFunction(() => window.__SLICE__.snapshot().scene === 'GameScene', null, { timeout: 10000 });
}

export async function snapshot(page) {
  return page.evaluate(() => window.__SLICE__.snapshot());
}

export function nearestEnemy(snap) {
  if (!snap.enemies || snap.enemies.length === 0) return null;
  let best = null;
  let bestDist = Infinity;
  for (const enemy of snap.enemies) {
    const d = Math.hypot(enemy.x - snap.player.x, enemy.y - snap.player.y);
    if (d < bestDist) { bestDist = d; best = enemy; }
  }
  return best;
}

export function worldToPage(rect, x, y, worldWidth = 1600, worldHeight = 900) {
  return {
    x: rect.x + (x / worldWidth) * rect.width,
    y: rect.y + (y / worldHeight) * rect.height,
  };
}
