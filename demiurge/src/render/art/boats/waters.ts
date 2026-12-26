import { hash01 } from '../../../engine/Rng';
import { ramp, SHADOW_PIXEL } from '../../Palette';
import { Model, SLANT, type BoatImage } from '../shipwright';
import { BUILT, halfWidth, hullOf, layHull } from './hulls';
import type { Ramp } from '../../Palette';

/** Water around a hull: two moments of a bow wave, two of the ripples around a boat at rest. */
export const FOAMS = 4;

/** White water where the hull cuts the waves. */
export function layFoam(m: Model, kind: number, race: number, frame: number): void {
  const h = hullOf(kind, race);
  const { pixels } = ramp('foam');
  const calm = frame >= 2;
  for (let t = -0.96; t <= 1; t += 0.35 / h.long) {
    const at = Math.round(t * h.long);
    const u = t * h.long * 0.92;
    for (const side of [-1, 1]) {
      const v = side * (halfWidth(h, t) * 0.7 + 0.9);
      const roll = hash01(at, side + 1, 61 + frame);
      if (calm) {
        if (roll < 0.22) m.water(u, v + side, pixels[1]);
        continue;
      }
      // The bow throws up a crest that runs along the side and dies away.
      if (t > 0.62) m.water(u, v, pixels[4]);
      if (t > 0.5) m.water(u - 0.8, v + side * 0.9, pixels[roll < 0.6 ? 3 : 2]);
      if (t > -0.3 && roll < 0.55 * (t + 0.5)) m.water(u - 1.4, v + side * 1.3, pixels[2]);
      if (t < -0.8 && roll < 0.8) m.water(u - 1.6, v * 0.6, pixels[roll < 0.4 ? 4 : 2]);
    }
  }
}

/** Half widths of a net on the water, from the throw to the widest. */
const NETS = [3, 6, 9] as const;
export const NET_SIZES = NETS.length;

/** Corks in a ring, and the meshes under water between them. */
export function drawNet(size: number, frame: number): BoatImage {
  const r = NETS[size];
  const w = r * 2 + 5;
  const h = Math.ceil(r * 2 * SLANT) + 5;
  const pixels = new Uint32Array(w * h);
  const [cx, cy] = [w >> 1, h >> 1];
  const mesh = ((ramp('foam').pixels[1] & 0xffffff) | 0x58000000) >>> 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / r, (y - cy) / (r * SLANT));
      if (d < 0.95 && ((x + y) % 3 === 0 || (x - y + 99) % 3 === 0)) pixels[y * w + x] = mesh;
    }
  }
  const cork = [ramp('gold').pixels[3], ramp('bone').pixels[4]];
  const n = 8 + size * 4;
  for (let k = 0; k < n; k++) {
    const a = ((k + frame * 0.35) / n) * Math.PI * 2;
    const [x, y] = [cx + Math.round(Math.cos(a) * r), cy + Math.round(Math.sin(a) * r * SLANT)];
    pixels[y * w + x] = cork[k & 1];
    if (pixels[(y + 1) * w + x] === 0) pixels[(y + 1) * w + x] = SHADOW_PIXEL;
  }
  return { w, h, ax: cx, ay: cy, pixels };
}

/** The hull on its rollers beside the pier, or in the water there, with what has been planked so far. */
export function drawSlip(size: number, heading: number, kind: number, race: number, cloth: Ramp, built: number, wet: boolean): BoatImage {
  const h = hullOf(kind, race);
  if (wet) {
    const m = new Model(size, size, size >> 1, Math.round(size * 0.64), heading);
    layHull(m, kind, race, cloth, built);
    return m.finish();
  }
  const ground = new Model(size, size, size >> 1, Math.round(size * 0.64), heading);
  const logs = ramp('bark').pixels;
  for (let t = -0.75; t <= 0.8; t += 0.5) ground.box(t * h.long - 0.6, t * h.long + 0.6, -h.wide - 1.5, h.wide + 1.5, 0, 0.9, logs, 3);
  const { pixels: stand } = ground.finish();
  const boat = new Model(size, size, size >> 1, Math.round(size * 0.64), heading, 1, 0, -1.6);
  layHull(boat, kind, race, cloth, Math.min(built, BUILT.planked));
  const { pixels, ...rest } = boat.finish();
  const out = new Uint32Array(pixels.length);
  // A shadow on the sand, the rollers, the hull.
  for (let i = 0; i < out.length; i++) {
    const from = i - size * 2 - 1;
    out[i] = pixels[i] || stand[i] || (from >= 0 && (pixels[from] !== 0 || stand[from] !== 0) && i > size * (rest.ay - 6) ? SHADOW_PIXEL : 0);
  }
  return { ...rest, pixels: out };
}
