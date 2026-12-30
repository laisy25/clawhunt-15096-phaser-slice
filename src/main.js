import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { GameScene } from './scenes/GameScene.js';
import { HudScene } from './scenes/HudScene.js';
import './style.css';

const config = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 1280,
  height: 720,
  backgroundColor: '#05080f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false, gravity: { x: 0, y: 0 } },
  },
  render: { antialias: true },
  scene: [BootScene, TitleScene, GameScene, HudScene],
};

const game = new Phaser.Game(config);

// Read-only inspection hook for the acceptance tests and the agent playtest.
// It never mutates game state and is available without query flags.
window.__SLICE__ = {
  version: '0.1.0',
  game,
  snapshot() {
    const active = game.scene.getScenes(true).map((scene) => scene.scene.key);
    const gameScene = active.includes('GameScene')
      ? game.scene.getScene('GameScene')
      : null;
    if (gameScene && typeof gameScene.getSnapshot === 'function') {
      return gameScene.getSnapshot();
    }
    return { scene: active[0] || 'none', activeScenes: active, version: '0.1.0' };
  },
};
