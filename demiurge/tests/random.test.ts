import { describe, expect, it } from 'vitest';
import { Noise } from '../src/engine/Noise';
import { hash01, hash2, Rng, RngStreams } from '../src/engine/Rng';
import { parseSeed } from '../src/engine/Seed';

const take = (rng: Rng, n: number): number[] => Array.from({ length: n }, () => rng.u32());

describe('Rng', () => {
  it('matches the reference sfc32 recurrence', () => {
    // Independent BigInt implementation of PractRand's sfc32.
    const rng = new Rng(1234);
    let [a, b, c, d] = rng.getState().map((v) => BigInt(v >>> 0));
    const mask = 0xffffffffn;
    const expected = Array.from({ length: 200 }, () => {
      const t = (a + b + d) & mask;
      d = (d + 1n) & mask;
      a = b ^ (b >> 9n);
      b = (c + (c << 3n)) & mask;
      c = ((((c << 21n) | (c >> 11n)) & mask) + t) & mask;
      return Number(t);
    });
    expect(take(rng, 200)).toEqual(expected);
  });

  it('repeats for the same seed and differs for neighbors', () => {
    expect(take(new Rng(7), 50)).toEqual(take(new Rng(7), 50));
    expect(take(new Rng(7), 50)).not.toEqual(take(new Rng(8), 50));
  });

  it('resumes from a saved state', () => {
    const rng = new Rng(5);
    take(rng, 10);
    const state = rng.getState();
    const ahead = take(rng, 10);
    rng.setState(state);
    expect(take(rng, 10)).toEqual(ahead);
  });

  it('is uniform and respects inclusive integer bounds', () => {
    const rng = new Rng(99);
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[rng.int(1, 6) - 1]++;
    for (const count of counts) expect(Math.abs(count - 10_000)).toBeLessThan(500);
  });

  it('keeps streams independent: drawing fx never moves sim', () => {
    const quiet = new RngStreams(42);
    const busy = new RngStreams(42);
    take(busy.fx, 1000);
    expect(take(busy.sim, 20)).toEqual(take(quiet.sim, 20));
    expect(take(quiet.worldgen, 20)).not.toEqual(take(quiet.fx, 20));
  });
});

describe('hash2', () => {
  it('has no visible structure along rows, columns or diagonals', () => {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let sum = 0;
      let product = 0;
      const n = 20_000;
      for (let i = 0; i < n; i++) {
        const x = i % 200;
        const y = Math.floor(i / 200);
        const v = hash01(x, y, 3);
        sum += v;
        product += (v - 0.5) * (hash01(x + dx, y + dy, 3) - 0.5);
      }
      expect(Math.abs(sum / n - 0.5)).toBeLessThan(0.01);
      expect(Math.abs(product / n) * 12).toBeLessThan(0.03);
    }
  });

  it('depends on the salt and accepts negative tiles', () => {
    expect(hash2(4, 5, 1)).not.toBe(hash2(4, 5, 2));
    expect(hash2(-4, 5, 1)).not.toBe(hash2(4, -5, 1));
    expect(hash2(-4, 5, 1)).toBeGreaterThanOrEqual(0);
  });
});

describe('Noise', () => {
  const noise = new Noise(new Rng(11));

  it('stays in range, uses most of it and is smooth', () => {
    let min = 1;
    let max = -1;
    for (let i = 0; i < 40_000; i++) {
      const x = (i % 200) * 0.173 - 15;
      const y = Math.floor(i / 200) * 0.191 - 15;
      const v = noise.simplex(x, y);
      min = Math.min(min, v);
      max = Math.max(max, v);
      expect(Math.abs(noise.simplex(x + 1e-4, y) - v)).toBeLessThan(0.002);
    }
    expect(min).toBeGreaterThanOrEqual(-1);
    expect(max).toBeLessThanOrEqual(1);
    expect(max - min).toBeGreaterThan(1.8);
  });

  it('keeps the fractal variants in range and depends on the seed only', () => {
    const twin = new Noise(new Rng(11));
    for (let i = 0; i < 2000; i++) {
      const x = i * 0.37;
      const y = i * -0.21;
      expect(Math.abs(noise.fbm(x, y, 6))).toBeLessThanOrEqual(1);
      const ridge = noise.ridged(x, y, 5);
      expect(ridge).toBeGreaterThanOrEqual(0);
      expect(ridge).toBeLessThanOrEqual(1);
      expect(twin.fbm(x, y, 6)).toBe(noise.fbm(x, y, 6));
    }
    noise.warp(1, 2, 0.5, 3);
    expect(Math.hypot(noise.wx - 1, noise.wy - 2)).toBeLessThan(0.75);
  });
});

describe('parseSeed', () => {
  it('uses numbers as they are and hashes words', () => {
    expect(parseSeed(' 0042 ')).toEqual({ label: '42', value: 42 });
    expect(parseSeed('4294967295')?.value).toBe(0xffffffff);
    expect(parseSeed('4294967296')?.label).toBe('4294967296');
    expect(parseSeed('Велмора')?.value).toBe(parseSeed('велмора')?.value);
    expect(parseSeed('Velmora')?.value).not.toBe(parseSeed('Velmorb')?.value);
    expect(parseSeed('   ')).toBeNull();
  });
});
