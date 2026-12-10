// Seeded randomness: the same seed string always builds the same pass,
// the same quest, the same clue and the same gear placement.

/** Hash any seed text (word, number, phrase) into a 32-bit integer. */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Final avalanche so similar seeds ("peak-1", "peak-2") diverge hard.
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}

/** A small deterministic RNG (mulberry32) with the helpers generation needs. */
export class Rng {
  constructor(seedText) {
    this.state = hashSeed(seedText) || 1;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max], both ends included. */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  chance(p) {
    return this.next() < p;
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

/** A fresh readable seed for a new run, e.g. "FALCON-4821". */
export function randomSeed() {
  const words = ['FALCON', 'SUMMIT', 'GLACIER', 'PINNACLE', 'SADDLE', 'CIRQUE', 'ARETE', 'MORAINE', 'COL', 'RIDGE'];
  const word = words[Math.floor(Math.random() * words.length)];
  return `${word}-${Math.floor(1000 + Math.random() * 9000)}`;
}
