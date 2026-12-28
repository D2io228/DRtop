/** Seeded randomness: the only source of random numbers in the game. */

/** Finalizer from splitmix32: spreads a weak 32-bit value over all bits. */
function mix32(value: number): number {
  let h = value | 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Integer hash of a tile position: per-tile variation without consuming any random stream. */
export function hash2(x: number, y: number, salt: number): number {
  let h = Math.imul(salt | 0, 0x9e3779b1) ^ 0x5bd1e995;
  h = Math.imul((h ^ (h >>> 15)) + (x | 0), 0x85ebca6b);
  h = Math.imul((h ^ (h >>> 13)) + (y | 0), 0xc2b2ae35);
  return mix32(h);
}

/** Same hash, mapped to [0, 1). */
export function hash01(x: number, y: number, salt: number): number {
  return hash2(x, y, salt) / 4294967296;
}

export type RngState = readonly [number, number, number, number];

/** sfc32 ("small fast counting", Chris Doty-Humphrey): 128-bit state, passes PractRand. */
export class Rng {
  private a = 0;
  private b = 0;
  private c = 0;
  private d = 0;

  constructor(seed: number) {
    this.reseed(seed);
  }

  reseed(seed: number): void {
    // Weyl sequence through the finalizer gives four independent state words.
    this.a = mix32(seed + 0x9e3779b9);
    this.b = mix32(seed + 0x3c6ef372);
    this.c = mix32(seed + 0xdaa66d2b);
    this.d = 1;
    for (let i = 0; i < 12; i++) this.u32();
  }

  /** Next raw 32-bit unsigned integer. */
  u32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (((this.c << 21) | (this.c >>> 11)) + t) | 0;
    return t >>> 0;
  }

  /** [0, 1) */
  float(): number {
    return this.u32() / 4294967296;
  }

  /** [min, max) */
  range(min: number, max: number): number {
    return min + this.float() * (max - min);
  }

  /** Integer in [min, max], both ends included. */
  int(min: number, max: number): number {
    return min + Math.floor(this.float() * (max - min + 1));
  }

  chance(probability: number): boolean {
    return this.float() < probability;
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.float() * items.length)] as T;
  }

  getState(): RngState {
    return [this.a, this.b, this.c, this.d];
  }

  setState(state: RngState): void {
    [this.a, this.b, this.c, this.d] = state;
  }
}

const STREAM_SALT = { worldgen: 0x57a1d, sim: 0x51b0a, fx: 0x0fa11 } as const;

/**
 * Independent streams from one master seed. `fx` is visual-only: particles, glints and sound
 * variation draw from it, so graphics settings can never change the simulation.
 */
export class RngStreams {
  readonly worldgen = new Rng(0);
  readonly sim = new Rng(0);
  readonly fx = new Rng(0);

  constructor(seed: number) {
    this.reseed(seed);
  }

  reseed(seed: number): void {
    this.worldgen.reseed(hash2(seed, 0, STREAM_SALT.worldgen));
    this.sim.reseed(hash2(seed, 0, STREAM_SALT.sim));
    this.fx.reseed(hash2(seed, 0, STREAM_SALT.fx));
  }
}

/** A stream of its own for one part of a world, drawn from its seed. */
export const domainRng = (seed: number, domain: number): Rng => new Rng(hash2(seed, domain, 0x57a1d));
