import { hash01 } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { SHADOW_EDGE_PIXEL, SHADOW_PIXEL, type Pixel } from '../Palette';

/** A picture and the pixel that lies on the water. */
export interface BoatImage extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

/** Directions a boat is drawn in; 0 = east, then clockwise. */
export const HEADINGS = 16;
/** The ground is seen at a slant: what lies on it is this much shorter from north to south. */
export const SLANT = 0.76;
/** Light from the north-west and above. */
const LX = -0.5;
const LY = -0.42;
const LZ = 0.66;
/** Sides that face the viewer are not left in the dark. */
const FILL = 0.24;

/**
 * A boat as a body in space, laid down point by point and seen from the south, so that it looks
 * right from all sides. Along the keel runs u (bow = +), across it v (starboard = +), up z; one
 * unit is one native pixel.
 */
export class Model {
  readonly pixels: Uint32Array;
  private readonly near: Float32Array;
  /** What surrounds each pixel where the shape ends. */
  private readonly rim: Uint32Array;
  private readonly cos: number;
  private readonly sin: number;
  private readonly lean: number;
  private readonly rise: number;
  /** South as the boat sees it: along the keel, and across it. */
  readonly south: readonly [number, number];

  constructor(
    readonly w: number, readonly h: number, readonly ax: number, readonly ay: number, heading: number,
    /** Picture size against native pixels; bow raised by this angle; sunk by this many pixels. */
    private readonly scale = 1, pitch = 0, private readonly sunk = 0,
  ) {
    const angle = (heading * Math.PI * 2) / HEADINGS;
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
    this.south = [this.sin, this.cos];
    this.lean = Math.cos(pitch);
    this.rise = Math.sin(pitch);
    this.pixels = new Uint32Array(w * h);
    this.near = new Float32Array(w * h).fill(-Infinity);
    this.rim = new Uint32Array(w * h);
  }

  /** How bright a surface with this normal is: a step of a ramp. */
  light(nu: number, nv: number, nz: number): number {
    const d = (nu * this.cos - nv * this.sin) * LX + (nu * this.sin + nv * this.cos) * LY + nz * LZ + FILL;
    return d < -0.18 ? 1 : d < 0.22 ? 2 : d < 0.62 ? 3 : 4;
  }

  dot(u0: number, v: number, z0: number, colors: Uint32Array, step: number, bias = 0): void {
    const u = u0 * this.lean - z0 * this.rise;
    const z = z0 * this.lean + u0 * this.rise - this.sunk;
    if (z < 0) return;
    const y = u * this.sin + v * this.cos;
    const px = this.ax + Math.round((u * this.cos - v * this.sin) * this.scale);
    const py = this.ay + Math.round((y * SLANT - z) * this.scale);
    if (px < 1 || py < 1 || px >= this.w - 1 || py >= this.h - 1) return;
    const i = py * this.w + px;
    const near = y * 0.7 + z * 0.55 + bias;
    if (near < this.near[i]) return;
    this.near[i] = near;
    this.pixels[i] = colors[Math.max(0, Math.min(4, step))];
    this.rim[i] = colors[0];
  }

  line(a: readonly [number, number, number], b: readonly [number, number, number], colors: Uint32Array, step: number, bias = 0): void {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.6) + 1;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      this.dot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, colors, step, bias);
    }
  }

  /** A block with level sides. */
  box(u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, colors: Uint32Array, top = 4): void {
    for (let u = u0; u <= u1; u += 0.5) {
      for (let v = v0; v <= v1; v += 0.5) this.dot(u, v, z1, colors, top);
      for (let z = z0; z < z1; z += 0.5) {
        this.dot(u, v0, z, colors, this.light(0, -1, 0));
        this.dot(u, v1, z, colors, this.light(0, 1, 0));
      }
    }
    for (let v = v0; v <= v1; v += 0.5) {
      for (let z = z0; z < z1; z += 0.5) {
        this.dot(u0, v, z, colors, this.light(-1, 0, 0));
        this.dot(u1, v, z, colors, this.light(1, 0, 0));
      }
    }
  }

  /** A pixel in the plane of the water, below everything else. */
  water(u: number, v: number, color: Pixel): void {
    const px = this.ax + Math.round((u * this.cos - v * this.sin) * this.scale);
    const py = this.ay + Math.round((u * this.sin + v * this.cos) * SLANT * this.scale);
    if (px >= 0 && py >= 0 && px < this.w && py < this.h && this.pixels[py * this.w + px] === 0) this.pixels[py * this.w + px] = color;
  }

  /** Draws the outline: the darkest shade of whatever it surrounds. */
  finish(): BoatImage {
    const { w, h, ax, ay, pixels, rim } = this;
    const out = pixels.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (pixels[i] !== 0) continue;
        out[i] = rim[i - w] || rim[i + w] || rim[i - 1] || rim[i + 1];
      }
    }
    return { w, h, ax, ay, pixels: out };
  }

  raw(): BoatImage {
    return { w: this.w, h: this.h, ax: this.ax, ay: this.ay, pixels: this.pixels };
  }
}

const alphaOf = (color: Pixel, alpha: number): Pixel => ((color & 0xffffff) | (Math.round(alpha * 255) << 24)) >>> 0;

/** What the water shows of a boat: its shadow, and its picture upside down, fading and torn by the waves. `parts` lie over each other. */
export function mirrorOf(parts: readonly BoatImage[], strength: number): BoatImage {
  const [{ w, h, ax, ay }] = parts;
  const [hull] = parts;
  const pixels = new Uint32Array(w * h);
  const all = new Uint32Array(w * h);
  for (const part of parts) for (let i = 0; i < all.length; i++) if (part.pixels[i] >>> 24 === 255) all[i] = part.pixels[i];
  for (let x = 1; x < w - 1; x++) {
    let low = h - 2;
    while (low > 0 && hull.pixels[low * w + x] === 0) low--;
    if (low <= 0) continue;
    for (let d = 1; low + d < h - 1 && low - d > 0; d++) {
      const color = all[(low - Math.round(d * 1.15)) * w + x] ?? 0;
      const fade = strength * (1 - d / 17);
      if (fade <= 0) break;
      // Waves cut it into strips that slip aside.
      if (d > 3 && (d + (x >> 2)) % 4 === 0) continue;
      const slip = d < 3 ? 0 : hash01(d, 7, 31) < 0.5 ? 1 : 0;
      if (color !== 0) pixels[(low + d) * w + x + slip] = alphaOf(color, fade);
    }
  }
  // The shadow falls a little to the south-east.
  for (let y = 0; y < h - 2; y++) {
    for (let x = 0; x < w - 2; x++) {
      if (hull.pixels[y * w + x] === 0 || y < ay - 5) continue;
      const i = (y + 2) * w + x + 1;
      if (pixels[i] === 0) pixels[i] = hash01(x, y, 5) < 0.8 ? SHADOW_PIXEL : SHADOW_EDGE_PIXEL;
    }
  }
  return { w, h, ax, ay, pixels };
}
