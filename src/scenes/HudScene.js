import Phaser from 'phaser';

const MONO = 'Consolas, "Courier New", monospace';
const CJK = '"Microsoft YaHei", "Segoe UI", sans-serif';

export class HudScene extends Phaser.Scene {
  constructor() {
    super('HudScene');
  }

  create() {
    this.add.rectangle(20, 16, 300, 118, 0x07111f, 0.66).setOrigin(0).setStrokeStyle(1, 0x1f6b86, 0.65);
    this.add.text(32, 25, 'HULL', { fontFamily: MONO, fontSize: '14px', color: '#7ea3b8' });
    this.hpBarBg = this.add.rectangle(90, 29, 216, 12, 0x132433).setOrigin(0, 0).setStrokeStyle(1, 0x2b5670);
    this.hpBar = this.add.rectangle(90, 29, 216, 12, 0x39d8ee).setOrigin(0, 0);
    this.hpValue = this.add.text(90, 46, '', { fontFamily: MONO, fontSize: '17px', color: '#d9fbff' });
    this.dashText = this.add.text(32, 90, '', { fontFamily: MONO, fontSize: '15px', color: '#ffd166' });

    this.add.rectangle(960, 16, 300, 118, 0x07111f, 0.66).setOrigin(0).setStrokeStyle(1, 0x1f6b86, 0.65);
    this.waveText = this.add.text(1256, 20, '', {
      fontFamily: MONO, fontSize: '22px', color: '#e9fdff', align: 'right',
    }).setOrigin(1, 0);
    this.waveLabel = this.add.text(1256, 50, '', {
      fontFamily: MONO, fontSize: '15px', color: '#7ea3b8', align: 'right',
    }).setOrigin(1, 0);
    this.scoreText = this.add.text(1256, 78, '', {
      fontFamily: MONO, fontSize: '20px', color: '#ffd166', align: 'right',
    }).setOrigin(1, 0);
    this.killsText = this.add.text(1256, 106, '', {
      fontFamily: MONO, fontSize: '15px', color: '#7ea3b8', align: 'right',
    }).setOrigin(1, 0);

    this.seedText = this.add.text(24, 676, '', { fontFamily: MONO, fontSize: '12px', color: '#39617a' });

    this.bossLabel = this.add.text(640, 622, '', {
      fontFamily: MONO, fontSize: '16px', color: '#ff9fb4', letterSpacing: 2,
    }).setOrigin(0.5).setVisible(false);
    this.bossBg = this.add.rectangle(400, 650, 480, 12, 0x2a0f18).setOrigin(0, 0)
      .setStrokeStyle(1, 0x8f3148).setVisible(false);
    this.bossBar = this.add.rectangle(400, 650, 480, 12, 0xff5d7a).setOrigin(0, 0).setVisible(false);

    this.banner = this.add.text(640, 172, '', {
      fontFamily: MONO, fontSize: '38px', color: '#e9fdff', align: 'center',
      stroke: '#0b2f3d', strokeThickness: 7, letterSpacing: 2,
    }).setOrigin(0.5).setAlpha(0);

    this.overlay = this.add.rectangle(0, 0, 1280, 720, 0x02040a, 0.82).setOrigin(0).setDepth(50).setVisible(false);
    this.overlayTitle = this.add.text(640, 235, '', {
      fontFamily: CJK, fontSize: '54px', color: '#e9fdff', align: 'center',
    }).setOrigin(0.5).setDepth(51);
    this.overlayBody = this.add.text(640, 540, '', {
      fontFamily: CJK, fontSize: '22px', color: '#a9c7d7', align: 'center', lineSpacing: 12,
    }).setOrigin(0.5).setDepth(51);

    this.cards = [];
    for (let i = 0; i < 3; i += 1) {
      const cx = 240 + i * 400;
      const bg = this.add.rectangle(cx, 415, 340, 190, 0x081a2b, 0.98)
        .setStrokeStyle(2, 0x39d8ee, 0.9).setDepth(52).setVisible(false);
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        const gs = this.scene.get('GameScene');
        if (gs && gs.state === 'upgrade') gs.chooseUpgrade(i);
      });
      const title = this.add.text(cx, 362, '', {
        fontFamily: MONO, fontSize: '24px', color: '#e9fdff', align: 'center',
      }).setOrigin(0.5).setDepth(53).setVisible(false);
      const desc = this.add.text(cx, 425, '', {
        fontFamily: CJK, fontSize: '17px', color: '#8fb3c7', align: 'center',
        wordWrap: { width: 290 },
      }).setOrigin(0.5).setDepth(53).setVisible(false);
      const key = this.add.text(cx, 478, '', {
        fontFamily: MONO, fontSize: '18px', color: '#ffd166',
      }).setOrigin(0.5).setDepth(53).setVisible(false);
      this.cards.push({ bg, title, desc, key });
    }
  }

  hideAll() {
    this.overlay.setVisible(false);
    for (const card of this.cards) {
      card.bg.setVisible(false);
      card.title.setVisible(false);
      card.desc.setVisible(false);
      card.key.setVisible(false);
    }
  }

  update() {
    const gs = this.scene.get('GameScene');
    if (!gs || !gs.getSnapshot || !this.scene.isActive('GameScene')) {
      this.hideAll();
      return;
    }
    const s = gs.getSnapshot();
    const now = s.timeMs;

    const hpRatio = Math.max(0, s.player.hp / s.player.maxHp);
    this.hpBar.setDisplaySize(Math.max(1, 216 * hpRatio), 12);
    this.hpBar.setFillStyle(hpRatio < 0.3 ? 0xff5d7a : hpRatio < 0.55 ? 0xffd166 : 0x39d8ee);
    this.hpValue.setText(`${s.player.hp} / ${s.player.maxHp}`);
    this.dashText.setText(s.player.dashReady ? 'DASH  READY' : 'DASH  CHARGING');
    this.dashText.setColor(s.player.dashReady ? '#39d8ee' : '#ffd166');

    this.waveText.setText(s.wave > 0
      ? `WAVE ${String(s.wave).padStart(2, '0')} / ${String(s.totalWaves).padStart(2, '0')}`
      : 'WAVE -- / --');
    this.waveLabel.setText(s.waveLabel || 'STANDBY');
    this.scoreText.setText(`SCORE ${String(s.score).padStart(5, '0')}`);
    this.killsText.setText(`KILLS ${String(s.kills).padStart(3, '0')}`);
    this.seedText.setText(`SEED ${s.seed}   ·   PHASER ${Phaser.VERSION}   ·   SLICE 0.1`);

    const bannerLeft = s.bannerUntil - now;
    if (bannerLeft > 0) {
      this.banner.setText(s.banner).setAlpha(Math.min(1, bannerLeft / 300));
    } else {
      this.banner.setAlpha(0);
    }

    const showBoss = Boolean(s.boss);
    this.bossLabel.setVisible(showBoss);
    this.bossBg.setVisible(showBoss);
    this.bossBar.setVisible(showBoss);
    if (s.boss) {
      const ratio = Math.max(0, s.boss.hp / s.boss.maxHp);
      this.bossLabel.setText(`WARDEN  //  PHASE ${s.boss.phase}`);
      this.bossBar.setDisplaySize(Math.max(1, 480 * ratio), 12);
    }

    const inOverlay = s.state !== 'playing';
    this.overlay.setVisible(inOverlay);
    const showCards = s.state === 'upgrade';
    for (let i = 0; i < this.cards.length; i += 1) {
      const card = this.cards[i];
      const choice = s.upgradeChoices[i];
      const visible = showCards && Boolean(choice);
      card.bg.setVisible(visible);
      card.title.setVisible(visible);
      card.desc.setVisible(visible);
      card.key.setVisible(visible);
      if (visible) {
        card.title.setText(choice.name);
        card.desc.setText(choice.desc);
        card.key.setText(`[ ${i + 1} ]`);
      }
    }

    if (!inOverlay) {
      this.overlayTitle.setText('');
      this.overlayBody.setText('');
      return;
    }

    if (s.state === 'paused') {
      this.overlayTitle.setText('PAUSED').setColor('#ffd166');
      this.overlayBody.setText('P / ESC  继续    ·    M  静音    ·    R  仅结算后重开');
    } else if (s.state === 'upgrade') {
      this.overlayTitle.setText('CHOOSE AN UPGRADE').setColor('#e9fdff');
      this.overlayBody.setText('按 1 / 2 / 3 选择    ·    选择后立即恢复战斗');
    } else if (s.state === 'gameover') {
      this.overlayTitle.setText('SIGNAL LOST').setColor('#ff5d7a');
      this.overlayBody.setText(
        `SCORE ${s.score}    ·    WAVE ${Math.max(1, s.wave)} / ${s.totalWaves}\n按 R 重新部署`,
      );
    } else if (s.state === 'victory') {
      this.overlayTitle.setText('SECTOR CLEARED').setColor('#39d8ee');
      this.overlayBody.setText(
        `SCORE ${s.score}    ·    TIME ${(s.elapsedMs / 1000).toFixed(1)}s\n按 R 重新部署`,
      );
    }
  }
}
