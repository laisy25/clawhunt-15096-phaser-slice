// Tiny WebAudio synth so the slice ships without third-party audio files.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.16;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
    return this.muted;
  }

  tone({ freq = 440, endFreq = freq, duration = 0.08, type = 'square', gain = 0.5, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  shoot() { this.tone({ freq: 820, endFreq: 380, duration: 0.055, type: 'square', gain: 0.22 }); }
  enemyShoot() { this.tone({ freq: 220, endFreq: 140, duration: 0.09, type: 'sawtooth', gain: 0.18 }); }
  hit() { this.tone({ freq: 300, endFreq: 160, duration: 0.05, type: 'triangle', gain: 0.25 }); }
  hurt() { this.tone({ freq: 130, endFreq: 55, duration: 0.22, type: 'sawtooth', gain: 0.4 }); }
  explode() { this.tone({ freq: 160, endFreq: 40, duration: 0.28, type: 'sawtooth', gain: 0.36 }); }
  dash() { this.tone({ freq: 520, endFreq: 1100, duration: 0.12, type: 'sine', gain: 0.24 }); }
  wave() { this.tone({ freq: 180, endFreq: 420, duration: 0.3, type: 'sine', gain: 0.26 }); }
  upgrade() { this.tone({ freq: 520, endFreq: 780, duration: 0.16, type: 'triangle', gain: 0.28 }); }
  victory() {
    [523, 659, 784, 1046].forEach((freq, i) => this.tone({ freq, duration: 0.22, type: 'triangle', gain: 0.25, delay: i * 0.14 }));
  }
}
