import type { RampId } from '../../engine/config';
import type { PixelImage } from '../ascii';
import { ramp } from '../Palette';

/** A point of a figure: ahead or east, right or south, and up, in native pixels. */
export type Point = readonly [x: number, y: number, z: number];

/** How steeply the camera looks down: what is flat becomes a little shorter, what stands up is seen from above. */
const [SIN, COS] = [0.8, 0.6];
/** The light comes from the upper left, as on everything else in the world. */
const [LX, LY, LZ] = [-0.46, -0.58, 0.67];
/** Brightness from which each step of a ramp begins. */
const STEPS = [0.12, 0.42, 0.74, 0.93];
const NOTHING = -1e9;

const stepOf = (light: number): number => {
  let step = 0;
  while (step < STEPS.length && light >= STEPS[step]) step++;
  return step;
};

/** Solid shapes, seen by the camera of the world and turned into pixel art. No DOM. */
export class Figure {
  private readonly depth: Float32Array;
  private readonly pixels: Uint32Array;
  /** The darkest color of whatever is seen there, for the line around it. */
  private readonly rims: Uint32Array;

  /** `cx`, `cy` = pixel of the point 0, 0, 0; `scale` = pixels per unit; `flat` = everything lies on the ground, like a shadow. */
  constructor(readonly w: number, readonly h: number, private readonly cx: number, private readonly cy: number, private readonly scale = 1, private readonly flat = false) {
    this.depth = new Float32Array(w * h).fill(NOTHING);
    this.pixels = new Uint32Array(w * h);
    this.rims = new Uint32Array(w * h);
  }

  private sx(p: Point): number {
    return this.cx + p[0] * this.scale;
  }

  private sy(p: Point): number {
    return this.cy + (p[1] * SIN - (this.flat ? 0 : p[2] * COS)) * this.scale;
  }

  private deep(p: Point): number {
    return (p[1] * COS + p[2] * SIN) * this.scale;
  }

  private put(x: number, y: number, z: number, color: number, rim: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (z <= this.depth[i]) return;
    this.depth[i] = z;
    this.pixels[i] = color;
    this.rims[i] = rim;
  }

  ball(p: Point, radius: number, id: RampId): void {
    const { pixels } = ramp(id);
    const [cx, cy, cz] = [this.sx(p), this.sy(p), this.deep(p)];
    const r = Math.max(0.5, radius * this.scale);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const nx = (x + 0.5 - cx) / r;
        const ny = (y + 0.5 - cy) / r;
        const flat = nx * nx + ny * ny;
        if (flat > 1) continue;
        const nz = Math.sqrt(1 - flat);
        this.put(x, y, cz + nz * r, pixels[stepOf(nx * LX + ny * LY + nz * LZ)], pixels[0]);
      }
    }
  }

  /** A row of balls from one point to another, getting thicker or thinner. */
  limb(a: Point, b: Point, ra: number, rb: number, id: RampId): void {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * this.scale));
    for (let k = 0; k <= n; k++) this.ball(between(a, b, k / n), ra + (rb - ra) * (k / n), id);
  }

  /** A stretched skin between three points; `dim` makes it darker. */
  skin(a: Point, b: Point, c: Point, id: RampId, dim = 0): void {
    const { pixels } = ramp(id);
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [this.sx(a), this.sy(a), this.deep(a), this.sx(b), this.sy(b), this.deep(b), this.sx(c), this.sy(c), this.deep(c)];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 0.01) return;
    const [nx, ny, nz] = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), area];
    const length = Math.hypot(nx, ny, nz) * (nz < 0 ? -1 : 1);
    const color = pixels[stepOf((nx * LX + ny * LY + nz * LZ) / length - dim)];
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++) {
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
        const v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        this.put(x, y, az + (bz - az) * u + (cz - az) * v, color, pixels[0]);
      }
    }
  }

  /** One pixel, a little in front of what is there. */
  dot(p: Point, id: RampId, step: number, lift = 1.5): void {
    this.put(Math.floor(this.sx(p)), Math.floor(this.sy(p)), this.deep(p) + lift * this.scale, ramp(id).pixels[step], ramp(id).pixels[0]);
  }

  /** The finished picture; a dark line in the colors of its neighbors runs around it. `step` > 0 also draws one where a part lies so far in front of another. */
  bake(step = 0): PixelImage {
    const { w, h, pixels, rims, depth } = this;
    const out = pixels.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (pixels[i] !== 0) {
          const front = Math.max(y < h - 1 ? depth[i + w] : 0, x > 0 ? depth[i - 1] : 0, x < w - 1 ? depth[i + 1] : 0, y > 0 ? depth[i - w] : 0);
          if (step > 0 && front - depth[i] > step * this.scale) out[i] = rims[i];
          continue;
        }
        out[i] = (y < h - 1 && rims[i + w]) || (x > 0 && rims[i - 1]) || (x < w - 1 && rims[i + 1]) || (y > 0 && rims[i - w]) || 0;
      }
    }
    return { w, h, pixels: out };
  }

  /** The outline filled with one color: a shadow on the ground. */
  shade(color: number): PixelImage {
    return { w: this.w, h: this.h, pixels: this.pixels.map((p) => (p === 0 ? 0 : color)) };
  }
}

export const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
