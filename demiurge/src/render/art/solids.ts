import type { RampId } from '../../engine/config';
import type { PixelImage } from '../ascii';
import { ramp, SHADOW_EDGE_PIXEL, SHADOW_PIXEL } from '../Palette';
import { SLANT } from './shipwright';

/**
 * A small solid in its own body, in native pixels: `u` runs along its axis, `s` to the side, `w` up.
 * It is turned first and drawn then, so every picture of it is crisp: pixels themselves are never turned.
 */
export interface Solid {
  /** How far a point is from the surface; below 0 = inside. */
  distance(u: number, s: number, w: number): number;
  /** Ramp and step (0 = as the light falls) of a point on the surface. */
  paint(u: number, s: number, w: number): readonly [ramp: RampId, step: number];
  /** Height of its middle above the ground, and the farthest that anything reaches from there. */
  readonly rest: number;
  readonly reach: number;
  /** Surface that is lit as flat faces instead of round ones. */
  readonly hard?: boolean;
}

export interface SolidImage extends PixelImage {
  readonly ax: number;
  readonly ay: number;
}

/** The view is tilted: how much of a height is seen from the side. */
const RISE = Math.sqrt(1 - SLANT * SLANT);
/** Where the light comes from: north-west and above. */
const LIGHT = unit(-0.5, -0.3, 0.86);
/** Shadows are short, as if it were always near noon. */
const SUN = unit(-0.34, -0.12, 1);

function unit(x: number, y: number, z: number): readonly [number, number, number] {
  const far = Math.hypot(x, y, z);
  return [x / far, y / far, z / far];
}

/** The body, turned to `angle` on the ground and by `spin` around its axis: world to body. */
class Posed {
  private readonly c: number;
  private readonly n: number;
  private readonly cs: number;
  private readonly sn: number;

  constructor(private readonly solid: Solid, angle: number, spin: number) {
    this.c = Math.cos(angle);
    this.n = Math.sin(angle);
    this.cs = Math.cos(spin);
    this.sn = Math.sin(spin);
  }

  body(x: number, y: number, z: number): [number, number, number] {
    const side = y * this.c - x * this.n;
    return [x * this.c + y * this.n, side * this.cs - z * this.sn, side * this.sn + z * this.cs];
  }

  distance(x: number, y: number, z: number): number {
    const side = y * this.c - x * this.n;
    return this.solid.distance(x * this.c + y * this.n, side * this.cs - z * this.sn, side * this.sn + z * this.cs);
  }
}

/** Draws a solid that lies on the ground, seen by the camera of the game. `snow` lays white on what faces the sky. */
export function carve(solid: Solid, angle: number, spin: number, snow = false): SolidImage {
  const posed = new Posed(solid, angle, spin);
  const half = Math.ceil(solid.reach) + 2;
  const side = half * 2 + 1;
  const pixels = new Uint32Array(side * side);
  const rims = new Uint32Array(side * side);
  const white = ramp('snow').pixels;
  for (let py = 1; py < side - 1; py++) {
    for (let px = 1; px < side - 1; px++) {
      const hit = trace(posed, px - half, py - half, solid.reach);
      if (!hit) continue;
      const [x, y, z] = hit;
      const e = solid.hard ? 0.25 : 0.5;
      const [nx, ny, nz] = unit(
        posed.distance(x + e, y, z) - posed.distance(x - e, y, z),
        posed.distance(x, y + e, z) - posed.distance(x, y - e, z),
        posed.distance(x, y, z + e) - posed.distance(x, y, z - e),
      );
      const bright = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      const [id, step] = solid.paint(...posed.body(x, y, z));
      const { pixels: colors } = ramp(id);
      const lit = (bright > 0.84 ? 4 : bright > 0.48 ? 3 : bright > 0.04 ? 2 : 1) + step;
      const i = py * side + px;
      pixels[i] = snow && nz > 0.62 ? white[bright > 0.7 ? 4 : 3] : colors[Math.max(0, Math.min(4, lit))];
      rims[i] = snow && nz > 0.62 ? white[0] : colors[0];
    }
  }
  edge(pixels, rims, side);
  return { w: side, h: side, pixels, ax: half, ay: half + Math.round(solid.rest * RISE) };
}

/** Where the line of sight through a pixel meets the solid, as seen from its middle. */
function trace(posed: Posed, sx: number, sy: number, reach: number): [number, number, number] | null {
  let t = reach + 1;
  for (let n = 0; n < 40 && t > -reach - 1; n++) {
    const y = sy * SLANT + t * RISE;
    const z = -sy * RISE + t * SLANT;
    const d = posed.distance(sx, y, z);
    if (d < 0.04) return [sx, y, z];
    t -= Math.max(0.05, d * 0.85);
  }
  return null;
}

/** Each clear pixel beside an opaque one takes the darkest step of that neighbor. */
function edge(pixels: Uint32Array, rims: Uint32Array, side: number): void {
  for (let i = side; i < pixels.length - side; i++) {
    if (pixels[i] !== 0) continue;
    const rim = rims[i + side] || rims[i - 1] || rims[i + 1] || rims[i - side];
    if (rim !== 0) pixels[i] = rim;
  }
}

/** What the solid keeps the sun from, on level ground. The anchor is the point below its middle. */
export function castOf(solid: Solid, angle: number, spin: number): SolidImage {
  const posed = new Posed(solid, angle, spin);
  const half = Math.ceil(solid.reach + solid.rest * 0.6) + 2;
  const side = half * 2 + 1;
  const pixels = new Uint32Array(side * side);
  for (let py = 0; py < side; py++) {
    for (let px = 0; px < side; px++) {
      const x = px - half;
      const y = (py - half) / SLANT;
      let least = Infinity;
      for (let t = 0; t < (solid.reach + solid.rest) * 1.2 && least >= 0.35; ) {
        const d = posed.distance(x + SUN[0] * t, y + SUN[1] * t, SUN[2] * t - solid.rest);
        least = Math.min(least, d);
        t += Math.max(0.6, d * 0.8);
      }
      if (least < 0.35) pixels[py * side + px] = SHADOW_PIXEL;
      else if (least < 1) pixels[py * side + px] = SHADOW_EDGE_PIXEL;
    }
  }
  return { w: side, h: side, pixels, ax: half, ay: half };
}
