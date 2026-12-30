import Phaser from 'phaser';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  create() {
    const params = new URLSearchParams(window.location.search);
    const seed = params.get('seed') || Date.now().toString(36).slice(-6).toUpperCase();
    this.registry.set('seed', seed);
    this.starting = false;

    this.add.tileSprite(640, 360, 1280, 720, 'floor').setAlpha(0.75);
    this.add.rectangle(640, 360, 1280, 720, 0x04070f, 0.52);

    // Decorative scan line frame.
    this.add.rectangle(640, 360, 1080, 480, 0x000000, 0).setStrokeStyle(2, 0x1f6b86, 0.55);

    const title = this.add.text(640, 238, 'SHARDLINE', {
      fontFamily: 'Georgia, "Times New Roman", serif',
      fontSize: '104px',
      color: '#e9fdff',
      stroke: '#1f8ea8',
      strokeThickness: 4,
      letterSpacing: 10,
    }).setOrigin(0.5);

    this.tweens.add({ targets: title, y: 226, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.add.text(640, 328, '裂 幕 防 线', {
      fontFamily: '"Microsoft YaHei", "Segoe UI", sans-serif',
      fontSize: '30px',
      color: '#6fe9ff',
    }).setOrigin(0.5);

    this.add.text(640, 372, 'PHASER TOP-DOWN SHOOTER  ·  HARD MODE  ·  BUILD 0.1 SLICE', {
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: '15px',
      color: '#7ea3b8',
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.add.text(640, 452, [
      'W A S D   MOVE        MOUSE   AIM        LEFT CLICK / F   FIRE',
      'SPACE   PHASE DASH        P / ESC   PAUSE        R   RESTART        M   MUTE',
    ].join('\n'), {
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: '16px',
      color: '#c5e6f2',
      align: 'center',
      lineSpacing: 12,
    }).setOrigin(0.5);

    const prompt = this.add.text(640, 572, 'PRESS ENTER OR CLICK TO DEPLOY', {
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: '22px',
      color: '#ffd166',
      letterSpacing: 2,
    }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.22, duration: 700, yoyo: true, repeat: -1 });

    this.add.text(640, 632, `SEED  ${seed}    ·    5 WAVES + WARDEN    ·    NO EXTERNAL REQUESTS AT RUNTIME`, {
      fontFamily: 'Consolas, "Courier New", monospace',
      fontSize: '13px',
      color: '#52758a',
    }).setOrigin(0.5);

    this.input.keyboard.once('keydown-ENTER', () => this.deploy(seed));
    this.input.keyboard.once('keydown-SPACE', () => this.deploy(seed));
    this.input.once('pointerdown', () => this.deploy(seed));
  }

  deploy(seed) {
    if (this.starting) return;
    this.starting = true;
    this.scene.start('GameScene', { seed });
  }
}
