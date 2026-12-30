import Phaser from 'phaser';
import {
  BALANCE, ENEMY_TYPES, WAVE_PLAN, WORLD,
  buildWaveSpawnList, enemyHpForWave, rollUpgradeChoices,
} from '../systems/balance.js';
import { Rng } from '../systems/rng.js';
import { Sfx } from '../systems/sfx.js';

const K = Phaser.Input.Keyboard.KeyCodes;

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  init(data) {
    this.seed = (data && data.seed) || this.registry.get('seed') || 'SLICE';
    this.rng = new Rng(this.seed);
    this.state = 'playing';
    this.score = 0;
    this.kills = 0;
    this.waveIndex = -1;
    this.waveActive = false;
    this.nextWaveAt = null;
    this.spawnQueue = [];
    this.nextSpawnAt = 0;
    this.upgradeChoices = [];
    this.upgrades = [];
    this.elapsedMs = 0;
    this.bannerText = '';
    this.bannerUntil = 0;
    this.boss = null;
    this.firing = false;
    this.nextFireAt = 0;
    this.dashReadyAt = 0;
    this.dashUntil = 0;
    this.invulnUntil = 0;
    this.dashDir = new Phaser.Math.Vector2(1, 0);
    this.stats = { ...BALANCE.player, hp: BALANCE.player.maxHp };
    this.sfx = new Sfx();
  }

  create() {
    this.add.tileSprite(WORLD.width / 2, WORLD.height / 2, WORLD.width, WORLD.height, 'floor').setDepth(-10);
    this.add.rectangle(WORLD.width / 2, WORLD.height / 2, WORLD.width - 8, WORLD.height - 8, 0x000000, 0)
      .setStrokeStyle(3, 0x1f6b86, 0.7).setDepth(-9);

    this.physics.world.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.setBounds(0, 0, WORLD.width, WORLD.height);
    this.cameras.main.setZoom(0.8);
    this.cameras.main.centerOn(WORLD.width / 2, WORLD.height / 2);

    this.player = this.physics.add.sprite(WORLD.width / 2, WORLD.height / 2, 'player');
    this.player.setDepth(10).setCollideWorldBounds(true);
    this.player.body.setCircle(16, 16, 16);

    this.enemies = this.physics.add.group();
    this.playerBullets = this.physics.add.group();
    this.enemyBullets = this.physics.add.group();

    this.physics.add.overlap(this.playerBullets, this.enemies, this.onBulletEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerEnemyBullet, null, this);

    this.keys = this.input.keyboard.addKeys({
      up: K.W, down: K.S, left: K.A, right: K.D,
      up2: K.UP, down2: K.DOWN, left2: K.LEFT, right2: K.RIGHT,
      dash: K.SPACE, fire: K.F, pause: K.P, esc: K.ESC,
      restart: K.R, mute: K.M,
      one: K.ONE, two: K.TWO, three: K.THREE, four: K.FOUR,
    });

    this.input.on('pointerdown', (pointer) => {
      this.sfx.unlock();
      if (pointer.leftButtonDown()) this.firing = true;
    });
    this.input.on('pointerup', (pointer) => {
      if (!pointer.leftButtonDown()) this.firing = false;
    });
    this.input.on('pointerupoutside', () => { this.firing = false; });
    this.input.keyboard.on('keydown', () => this.sfx.unlock());

    if (!this.scene.isActive('HudScene')) this.scene.launch('HudScene');
    this.events.once('shutdown', () => {
      if (this.scene.isActive('HudScene')) this.scene.stop('HudScene');
    });

    this.nextWaveAt = this.time.now + 900;
    this.setBanner('SECTOR ONLINE // HOLD THE LINE', 1500);
  }

  setBanner(text, duration = 1500) {
    this.bannerText = text;
    this.bannerUntil = this.time.now + duration;
  }

  getSnapshot() {
    const now = this.time.now;
    const enemies = this.enemies ? this.enemies.getChildren() : [];
    return {
      version: '0.1.0',
      scene: 'GameScene',
      state: this.state,
      seed: this.seed,
      timeMs: Math.round(now),
      elapsedMs: Math.round(this.elapsedMs),
      wave: this.waveIndex + 1,
      totalWaves: WAVE_PLAN.length,
      waveLabel: WAVE_PLAN[this.waveIndex] ? WAVE_PLAN[this.waveIndex].label : '',
      waveActive: this.waveActive,
      pendingSpawns: this.spawnQueue.length,
      score: this.score,
      kills: this.kills,
      player: {
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        hp: Math.max(0, Math.round(this.stats.hp)),
        maxHp: this.stats.maxHp,
        dashReady: now >= this.dashReadyAt,
        dashCooldownRemainingMs: Math.max(0, Math.round(this.dashReadyAt - now)),
        dashing: now < this.dashUntil,
        invulnerable: now < this.invulnUntil,
        firing: this.firing,
      },
      enemies: enemies.filter((e) => e.active).map((e) => ({
        type: e.getData('type'),
        x: Math.round(e.x),
        y: Math.round(e.y),
        hp: e.getData('hp'),
      })),
      playerBullets: this.playerBullets ? this.playerBullets.countActive(true) : 0,
      enemyBullets: this.enemyBullets ? this.enemyBullets.countActive(true) : 0,
      enemyBulletList: this.enemyBullets
        ? this.enemyBullets.getChildren().filter((b) => b.active).map((b) => ({
          x: Math.round(b.x), y: Math.round(b.y),
        }))
        : [],
      upgradeChoices: this.upgradeChoices.map((u) => ({ id: u.id, name: u.name, desc: u.desc })),
      upgradesPicked: this.upgrades.slice(),
      stats: {
        bulletDamage: this.stats.bulletDamage,
        fireIntervalMs: this.stats.fireIntervalMs,
        dashCooldownMs: this.stats.dashCooldownMs,
        dashBonusInvulnMs: this.stats.dashBonusInvulnMs,
        maxHp: this.stats.maxHp,
      },
      boss: this.boss && this.boss.active ? {
        x: Math.round(this.boss.x),
        y: Math.round(this.boss.y),
        hp: this.boss.getData('hp'),
        maxHp: this.boss.getData('maxHp'),
        phase: this.boss.getData('phase'),
      } : null,
      banner: this.bannerText,
      bannerUntil: this.bannerUntil,
      world: { width: WORLD.width, height: WORLD.height, zoom: this.cameras.main.zoom },
    };
  }

  update(time, delta) {
    const dt = Math.min(delta, 50);
    const pointer = this.input.activePointer;

    if (Phaser.Input.Keyboard.JustDown(this.keys.mute)) this.sfx.toggle();

    if (Phaser.Input.Keyboard.JustDown(this.keys.pause) || Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.player.setVelocity(0, 0);
        this.physics.world.pause();
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.physics.world.resume();
      }
    }

    if (this.state === 'gameover' || this.state === 'victory') {
      if (Phaser.Input.Keyboard.JustDown(this.keys.restart)) {
        this.scene.restart({ seed: this.seed });
      }
      return;
    }

    if (this.state === 'paused') return;

    if (this.state === 'upgrade') {
      if (Phaser.Input.Keyboard.JustDown(this.keys.one)) this.chooseUpgrade(0);
      else if (Phaser.Input.Keyboard.JustDown(this.keys.two)) this.chooseUpgrade(1);
      else if (Phaser.Input.Keyboard.JustDown(this.keys.three)) this.chooseUpgrade(2);
      return;
    }

    this.elapsedMs += dt;

    // ---- Player ----
    let mx = 0;
    let my = 0;
    if (this.keys.left.isDown || this.keys.left2.isDown) mx -= 1;
    if (this.keys.right.isDown || this.keys.right2.isDown) mx += 1;
    if (this.keys.up.isDown || this.keys.up2.isDown) my -= 1;
    if (this.keys.down.isDown || this.keys.down2.isDown) my += 1;
    const mLen = Math.hypot(mx, my);
    if (mLen > 0) { mx /= mLen; my /= mLen; }

    // Screen -> world. Camera is fixed on the 1600x900 arena at zoom 0.8.
    const zoom = this.cameras.main.zoom;
    const wx = this.cameras.main.scrollX + pointer.x / zoom;
    const wy = this.cameras.main.scrollY + pointer.y / zoom;
    const aimAngle = Math.atan2(wy - this.player.y, wx - this.player.x);
    this.player.setRotation(aimAngle + Math.PI / 2);
    this.player.setAlpha(time < this.invulnUntil ? (Math.floor(time / 70) % 2 === 0 ? 0.38 : 1) : 1);

    const wantsDash = Phaser.Input.Keyboard.JustDown(this.keys.dash);
    if (wantsDash && time >= this.dashReadyAt) {
      let dx = mx;
      let dy = my;
      if (mLen === 0) { dx = Math.cos(aimAngle); dy = Math.sin(aimAngle); }
      this.dashDir.set(dx, dy);
      this.dashUntil = time + BALANCE.player.dashMs;
      this.dashReadyAt = time + this.stats.dashCooldownMs;
      this.invulnUntil = Math.max(this.invulnUntil, time + BALANCE.player.dashMs + this.stats.dashBonusInvulnMs);
      this.sfx.unlock();
      this.sfx.dash();
    }

    if (time < this.dashUntil) {
      this.player.setVelocity(this.dashDir.x * BALANCE.player.dashSpeed, this.dashDir.y * BALANCE.player.dashSpeed);
    } else {
      this.player.setVelocity(mx * this.stats.speed, my * this.stats.speed);
    }

    // Firing: left mouse button held, or F held.
    const pointerFiring = pointer.isDown && pointer.leftButtonDown();
    const wantFire = this.firing || pointerFiring || this.keys.fire.isDown;
    if (wantFire && time >= this.nextFireAt) {
      this.firePlayerBullet(aimAngle, time);
      this.nextFireAt = time + this.stats.fireIntervalMs;
      if (!this.sfx.ctx) this.sfx.unlock();
    }

    // ---- Enemy AI ----
    const enemies = this.enemies.getChildren();
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      const def = enemy.getData('def');
      const type = enemy.getData('type');
      const dx = this.player.x - enemy.x;
      const dy = this.player.y - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (type === 'drone' || type === 'shard' || type === 'splitter') {
        enemy.setVelocity((dx / dist) * def.speed, (dy / dist) * def.speed);
      } else if (type === 'gunner') {
        if (dist > def.keepMax) enemy.setVelocity((dx / dist) * def.speed, (dy / dist) * def.speed);
        else if (dist < def.keepMin) enemy.setVelocity((-dx / dist) * def.speed * 1.15, (-dy / dist) * def.speed * 1.15);
        else enemy.setVelocity((-dy / dist) * def.speed * 0.8, (dx / dist) * def.speed * 0.8);
        if (time >= enemy.getData('nextShot') && dist < 920) {
          const interval = Math.max(760, def.fireIntervalMs * (1 - 0.04 * Math.max(0, this.waveIndex)));
          enemy.setData('nextShot', time + interval);
          this.fireEnemyBullet(enemy.x, enemy.y, Math.atan2(dy, dx), def.bulletSpeed, time);
          this.sfx.enemyShoot();
        }
      } else if (type === 'boss') {
        this.updateBoss(enemy, def, dx, dy, dist, time);
      }
    }

    // ---- Spawning and wave bookkeeping ----
    if (!this.waveActive && this.nextWaveAt !== null && time >= this.nextWaveAt) {
      this.startWave(this.waveIndex + 1);
    }

    if (this.waveActive && this.spawnQueue.length > 0 && time >= this.nextSpawnAt) {
      const type = this.spawnQueue.shift();
      let point;
      if (type === 'boss') {
        point = { x: WORLD.width / 2, y: 150 };
        this.spawnRing(point.x, point.y, 2.2);
      } else {
        point = this.pickSpawnPoint();
        this.spawnRing(point.x, point.y, 1);
      }
      this.spawnEnemy(type, point.x, point.y);
      const [lo, hi] = BALANCE.spawnIntervalMs;
      this.nextSpawnAt = time + this.rng.int(lo, hi);
    }

    // Bullet lifetimes and bounds.
    for (const b of this.playerBullets.getChildren().slice()) {
      if (!b.active || time > b.getData('dieAt')) b.destroy();
    }
    for (const b of this.enemyBullets.getChildren().slice()) {
      if (!b.active || time > b.getData('dieAt')) b.destroy();
    }

    if (this.waveActive && this.spawnQueue.length === 0 && this.enemies.countActive(true) === 0) {
      this.completeWave(time);
    }
  }

  pickSpawnPoint() {
    const margin = 52;
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const side = this.rng.int(0, 3);
      let x = margin;
      let y = margin;
      if (side === 0) { x = this.rng.int(margin, WORLD.width - margin); y = margin; }
      else if (side === 1) { x = WORLD.width - margin; y = this.rng.int(margin, WORLD.height - margin); }
      else if (side === 2) { x = this.rng.int(margin, WORLD.width - margin); y = WORLD.height - margin; }
      else { x = margin; y = this.rng.int(margin, WORLD.height - margin); }
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) > 340) return { x, y };
    }
    return { x: margin, y: margin };
  }

  spawnRing(x, y, scale = 1) {
    const ring = this.add.image(x, y, 'ring').setDepth(2).setScale(0.12 * scale).setAlpha(0.9);
    this.tweens.add({
      targets: ring,
      scale: 0.85 * scale,
      alpha: 0,
      duration: 430,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  spawnEnemy(type, x, y) {
    const def = ENEMY_TYPES[type];
    const hp = type === 'boss' ? def.hp : enemyHpForWave(def.hp, this.waveIndex);
    const enemy = this.enemies.create(
      Phaser.Math.Clamp(x, 40, WORLD.width - 40),
      Phaser.Math.Clamp(y, 40, WORLD.height - 40),
      def.texture,
    );
    enemy.setDepth(type === 'boss' ? 6 : 4);
    enemy.setData({
      type,
      def,
      hp,
      maxHp: hp,
      nextShot: this.time.now + this.rng.int(450, 1300),
      nextRadial: this.time.now + 650,
      nextSummon: this.time.now + 4200,
      phase: 1,
      spin: this.rng.float() * Math.PI * 2,
    });
    enemy.body.setCircle(def.radius, enemy.width / 2 - def.radius, enemy.height / 2 - def.radius);
    enemy.setCollideWorldBounds(true);
    if (type === 'boss') {
      this.boss = enemy;
      this.setBanner('WARDEN // PHASE 1', 1500);
      this.cameras.main.shake(200, 0.004);
    }
    return enemy;
  }

  startWave(index) {
    if (index >= WAVE_PLAN.length) return;
    this.waveIndex = index;
    const plan = WAVE_PLAN[index];
    this.spawnQueue = buildWaveSpawnList(plan, this.rng);
    this.waveActive = true;
    this.nextWaveAt = null;
    this.nextSpawnAt = this.time.now + (index === WAVE_PLAN.length - 1 ? 600 : 350);
    this.setBanner(`WAVE ${String(index + 1).padStart(2, '0')} // ${plan.label}`, 1500);
    this.sfx.wave();
  }

  completeWave(time) {
    this.waveActive = false;
    this.destroyEnemyBullets();
    if (this.waveIndex >= WAVE_PLAN.length - 1) {
      this.victory();
      return;
    }
    if (this.waveIndex === 1 || this.waveIndex === 3) {
      this.state = 'upgrade';
      this.player.setVelocity(0, 0);
      this.physics.world.pause();
      this.upgradeChoices = rollUpgradeChoices(this.rng, this.upgrades, 3);
      this.sfx.upgrade();
      return;
    }
    this.nextWaveAt = time + BALANCE.waveGapMs;
  }

  chooseUpgrade(index) {
    const choice = this.upgradeChoices[index];
    if (!choice) return;
    choice.apply(this.stats);
    this.upgrades.push(choice.id);
    this.upgradeChoices = [];
    this.state = 'playing';
    this.physics.world.resume();
    this.nextWaveAt = this.time.now + 1200;
    this.sfx.upgrade();
    this.setBanner(`${choice.name} ONLINE`, 1100);
  }

  firePlayerBullet(angle, time) {
    const px = this.player.x + Math.cos(angle) * 30;
    const py = this.player.y + Math.sin(angle) * 30;
    const bullet = this.playerBullets.create(px, py, 'bullet');
    bullet.setDepth(8);
    bullet.setRotation(angle + Math.PI / 2);
    bullet.setData({ damage: this.stats.bulletDamage, dieAt: time + BALANCE.player.bulletLifeMs });
    bullet.body.setCircle(5, 1, 11);
    bullet.body.setAllowGravity(false);
    this.physics.velocityFromRotation(angle, BALANCE.player.bulletSpeed, bullet.body.velocity);
    this.sfx.shoot();
  }

  fireEnemyBullet(x, y, angle, speed, time) {
    const bullet = this.enemyBullets.create(x, y, 'ebullet');
    bullet.setDepth(7);
    bullet.setData({ dieAt: time + 5200 });
    bullet.body.setCircle(5, 3, 3);
    bullet.body.setAllowGravity(false);
    this.physics.velocityFromRotation(angle, speed, bullet.body.velocity);
  }

  destroyEnemyBullets() {
    for (const b of this.enemyBullets.getChildren().slice()) b.destroy();
  }

  updateBoss(boss, def, dx, dy, dist, time) {
    const maxHp = boss.getData('maxHp');
    const hp = boss.getData('hp');
    const ratio = hp / maxHp;
    const phase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (phase !== boss.getData('phase')) {
      boss.setData('phase', phase);
      this.setBanner(`WARDEN // PHASE ${phase}`, 1200);
      this.cameras.main.shake(260, 0.006);
    }
    const speed = def.speed * (1 + 0.12 * (phase - 1));
    boss.setVelocity((dx / dist) * speed, (dy / dist) * speed);

    if (time >= boss.getData('nextRadial')) {
      const interval = Math.max(520, def.radialIntervalMs - (phase - 1) * 220);
      boss.setData('nextRadial', time + interval);
      const count = 8 + phase * 4;
      let spin = boss.getData('spin');
      for (let i = 0; i < count; i += 1) {
        this.fireEnemyBullet(boss.x, boss.y, spin + (i / count) * Math.PI * 2, def.bulletSpeed, time);
      }
      boss.setData('spin', spin + 0.41);
      this.sfx.enemyShoot();
    }

    if (time >= boss.getData('nextShot')) {
      boss.setData('nextShot', time + def.aimedIntervalMs);
      const base = Math.atan2(dy, dx);
      const spread = phase === 1 ? 0 : 0.17;
      const shots = phase >= 3 ? 5 : 3;
      for (let i = 0; i < shots; i += 1) {
        const offset = (i - (shots - 1) / 2) * spread;
        this.fireEnemyBullet(boss.x, boss.y, base + offset, def.bulletSpeed + 35, time);
      }
      this.sfx.enemyShoot();
    }

    if (phase >= 2 && time >= boss.getData('nextSummon')) {
      boss.setData('nextSummon', time + def.summonEveryMs);
      if (this.enemies.countActive(true) < 18) {
        this.spawnEnemy('drone', boss.x - 70, boss.y + 30);
        this.spawnEnemy('drone', boss.x + 70, boss.y + 30);
      }
    }
  }

  onBulletEnemy(a, b) {
    let bullet = a;
    let enemy = b;
    if (a.getData('damage') === undefined) { bullet = b; enemy = a; }
    if (!bullet.active || !enemy.active) return;

    const damage = bullet.getData('damage');
    bullet.destroy();
    this.spawnHit(enemy.x, enemy.y);
    enemy.setTint(0xffffff);
    this.time.delayedCall(45, () => { if (enemy.active) enemy.clearTint(); });
    const hp = enemy.getData('hp') - damage;
    enemy.setData('hp', hp);
    this.sfx.hit();
    if (hp <= 0) this.killEnemy(enemy);
  }

  killEnemy(enemy) {
    if (!enemy.active) return;
    const type = enemy.getData('type');
    const def = ENEMY_TYPES[type];
    const x = enemy.x;
    const y = enemy.y;
    this.score += def.score;
    this.kills += 1;
    this.boom(x, y, type === 'boss' ? 34 : 9);
    enemy.destroy();
    if (type === 'splitter') {
      this.spawnEnemy('shard', x - 16, y);
      this.spawnEnemy('shard', x + 16, y);
    }
    if (type === 'boss') {
      this.boss = null;
      this.victory();
    }
  }

  onPlayerEnemy(player, enemy) {
    if (this.state !== 'playing' || !enemy.active) return;
    if (this.time.now < this.invulnUntil) return;
    const def = enemy.getData('def');
    this.hurtPlayer(def.damage, enemy.x, enemy.y);
  }

  onPlayerEnemyBullet(player, bullet) {
    if (this.state !== 'playing' || !bullet.active) return;
    if (this.time.now < this.invulnUntil) {
      // During i-frames the bullet passes through untouched; keeps dash reads clean.
      return;
    }
    bullet.destroy();
    this.hurtPlayer(12, bullet.x, bullet.y);
  }

  hurtPlayer(amount, fromX, fromY) {
    if (this.state !== 'playing') return;
    this.stats.hp -= amount;
    this.invulnUntil = this.time.now + BALANCE.player.contactInvulnMs;
    this.cameras.main.shake(120, 0.0035);
    this.cameras.main.flash(90, 120, 20, 40, false);
    this.sfx.hurt();
    const angle = Math.atan2(this.player.y - fromY, this.player.x - fromX);
    this.player.setVelocity(Math.cos(angle) * 360, Math.sin(angle) * 360);
    if (this.stats.hp <= 0) {
      this.stats.hp = 0;
      this.gameOver();
    }
  }

  spawnHit(x, y) {
    const p = this.add.image(x, y, 'pellet').setDepth(12).setBlendMode('ADD');
    this.tweens.add({ targets: p, scale: 2.6, alpha: 0, duration: 130, onComplete: () => p.destroy() });
  }

  boom(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + this.rng.float() * 0.3;
      const dist = 18 + this.rng.float() * 46;
      const p = this.add.image(x, y, 'pellet').setDepth(11).setBlendMode('ADD').setTint(i % 2 ? 0xff8a4c : 0xffd166);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        scale: 0,
        alpha: 0,
        duration: 260 + this.rng.int(0, 160),
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
    this.cameras.main.shake(70, 0.0018);
    this.sfx.explode();
  }

  gameOver() {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    this.physics.world.pause();
    this.player.setVelocity(0, 0);
    this.firing = false;
    this.destroyEnemyBullets();
    this.cameras.main.shake(360, 0.007);
  }

  victory() {
    if (this.state === 'victory' || this.state === 'gameover') return;
    this.state = 'victory';
    this.physics.world.pause();
    this.player.setVelocity(0, 0);
    this.firing = false;
    this.destroyEnemyBullets();
    this.sfx.victory();
    this.cameras.main.flash(260, 90, 255, 210, false);
  }
}
