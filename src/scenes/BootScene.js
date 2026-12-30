import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    const base = 'assets/';
    this.load.svg('player', `${base}player.svg`);
    this.load.svg('drone', `${base}drone.svg`);
    this.load.svg('gunner', `${base}gunner.svg`);
    this.load.svg('splitter', `${base}splitter.svg`);
    this.load.svg('shard', `${base}shard.svg`);
    this.load.svg('boss', `${base}boss.svg`);
    this.load.svg('bullet', `${base}bullet.svg`);
    this.load.svg('ebullet', `${base}enemy-bullet.svg`);
    this.load.svg('pellet', `${base}pellet.svg`);
    this.load.svg('floor', `${base}floor.svg`);
    this.load.svg('ring', `${base}spawn-ring.svg`);
  }

  create() {
    this.scene.start('TitleScene');
  }
}
