// Deterministic PRNG used by the Shardline slice. No Math.random anywhere in gameplay.

export function hashSeed(input) {
  const text = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seedText = String(seed);
    this.seed = hashSeed(this.seedText);
    this._next = mulberry32(this.seed);
  }

  float() {
    return this._next();
  }

  /** Inclusive integer range. */
  int(min, max) {
    if (max < min) [min, max] = [max, min];
    return Math.floor(this._next() * (max - min + 1)) + min;
  }

  chance(p) {
    return this._next() < p;
  }

  pick(list) {
    return list[this.int(0, list.length - 1)];
  }

  shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}
