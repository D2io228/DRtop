import type { Rng } from './Rng';

/** Skew factors of 2D simplex noise: map the triangular lattice to a square one and back. */
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;
/** Brings the sum of three corner kernels with unit gradients to [-1, 1]. */
const SIMPLEX_NORM = 99.2;
const GRADIENTS = 16;

/** Offsets that decorrelate the channels of a domain warp. */
const WARP_X = 37.2;
const WARP_Y = 91.7;

/**
 * Seeded 2D simplex noise (after Perlin and Gustavson) with fractal, ridged and warped variants.
 * Every method is allocation-free, so generators can call it per tile.
 */
export class Noise {
  /** Result of the last `warp` call. */
  wx = 0;
  wy = 0;

  private readonly perm = new Uint8Array(512);
  private readonly gx = new Float32Array(256);
  private readonly gy = new Float32Array(256);

  constructor(rng: Rng) {
    const order = new Uint8Array(256);
    for (let i = 0; i < 256; i++) order[i] = i;
    // Fisher-Yates shuffle.
    for (let i = 255; i > 0; i--) {
      const j = rng.int(0, i);
      const swap = order[i];
      order[i] = order[j];
      order[j] = swap;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = order[i & 255];
    for (let i = 0; i < 256; i++) {
      const angle = ((i % GRADIENTS) / GRADIENTS) * Math.PI * 2;
      this.gx[i] = Math.cos(angle);
      this.gy[i] = Math.sin(angle);
    }
  }

  /** Smooth noise in [-1, 1] with features about one unit wide. */
  simplex(x: number, y: number): number {
    const skew = (x + y) * F2;
    const i = Math.floor(x + skew);
    const j = Math.floor(y + skew);
    const unskew = (i + j) * G2;
    const x0 = x - i + unskew;
    const y0 = y - j + unskew;
    // Which of the two triangles of the skewed cell are we in?
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const perm = this.perm;
    const ii = i & 255;
    const jj = j & 255;

    let sum = 0;
    let t = 0.5 - x0 * x0 - y0 * y0;
    if (t > 0) {
      const g = perm[ii + perm[jj]];
      t *= t;
      sum += t * t * (this.gx[g] * x0 + this.gy[g] * y0);
    }
    t = 0.5 - x1 * x1 - y1 * y1;
    if (t > 0) {
      const g = perm[ii + i1 + perm[jj + j1]];
      t *= t;
      sum += t * t * (this.gx[g] * x1 + this.gy[g] * y1);
    }
    t = 0.5 - x2 * x2 - y2 * y2;
    if (t > 0) {
      const g = perm[ii + 1 + perm[jj + 1]];
      t *= t;
      sum += t * t * (this.gx[g] * x2 + this.gy[g] * y2);
    }
    return sum * SIMPLEX_NORM;
  }

  /** Fractal Brownian motion: octaves of simplex noise, normalized to [-1, 1]. */
  fbm(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let sum = 0;
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    for (let o = 0; o < octaves; o++) {
      sum += amplitude * this.simplex(x * frequency, y * frequency);
      total += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return sum / total;
  }

  /** Ridged multifractal (after Musgrave) in [0, 1]: sharp crests for mountain ranges. */
  ridged(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let sum = 0;
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let weight = 1;
    for (let o = 0; o < octaves; o++) {
      let ridge = 1 - Math.abs(this.simplex(x * frequency, y * frequency));
      ridge *= ridge * weight;
      // Detail grows on crests and stays out of the valleys.
      weight = Math.min(1, ridge * 2);
      sum += ridge * amplitude;
      total += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return sum / total;
  }

  /** Domain warp (after Inigo Quilez): writes the displaced point to `wx`, `wy`. */
  warp(x: number, y: number, strength: number, octaves: number): void {
    this.wx = x + strength * this.fbm(x + WARP_X, y + WARP_X, octaves);
    this.wy = y + strength * this.fbm(x + WARP_Y, y - WARP_Y, octaves);
  }
}
