import { hash01, Rng } from '../../engine/Rng';
import type { PixelImage } from '../ascii';
import { BAYER_4 } from '../dither';
import { ramp, SNOW } from '../Palette';

export const PUFF_VARIANTS = 4;
/** Radii of the puffs a cloud is built from, in native pixels. */
export const PUFF_SIZES = [5, 8, 11] as const;

/** One round puff of a rain cloud: lit rim in the north-west, dark flat belly, ragged edge. */
export function shapePuff(size: number, variant: number): PixelImage {
  const r = PUFF_SIZES[size];
  const rng = new Rng(8101 + size * 31 + variant);
  const side = r * 2 + 3;
  const pixels = new Uint32Array(side * side);
  const colors = ramp('cloud').pixels;
  const wobble = rng.range(0, 6);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = (x - r - 1) / r;
      const dy = (y - r - 1) / (dyFlat(y - r - 1) * r);
      const angle = Math.atan2(dy, dx);
      const edge = 1 + 0.09 * Math.sin(angle * 5 + wobble) + (hash01(x, y, variant) - 0.5) * 0.08;
      const d = Math.hypot(dx, dy);
      if (d > edge) continue;
      const light = -dx * 0.5 - dy * 0.75 + (hash01(x, y, 40 + variant) - 0.5) * 0.25;
      pixels[y * side + x] = colors[light > 0.52 ? 4 : light > 0.12 ? 3 : light > -0.38 ? 2 : light > -0.7 ? 1 : 0];
    }
  }
  return { w: side, h: side, pixels };
}

/** The belly of a cloud is flatter than its top. */
const dyFlat = (dy: number): number => (dy > 0 ? 0.7 : 1);


/** How brightly clouds are lit from the north-west and from above. */
const LIGHT = [-0.46, -0.62, 0.63] as const;

/** What a cloud looks like from above: five steps from its shaded side to where the sun lies on it. */
export const cloudInks = {
  fair: (): Uint32Array => SNOW.pixels,
  rain: (): Uint32Array => ramp('cloud').pixels,
  snow: (): Uint32Array => Uint32Array.of(ramp('cloud').pixels[1], ramp('cloud').pixels[2], ramp('cloud').pixels[3], ramp('cloud').pixels[4], SNOW.pixels[2]),
  storm: (): Uint32Array => Uint32Array.of(ramp('slate').pixels[0], ramp('slate').pixels[1], ramp('cloud').pixels[0], ramp('cloud').pixels[1], ramp('cloud').pixels[2]),
  tempest: (): Uint32Array => Uint32Array.of(ramp('slate').pixels[1], ramp('cloud').pixels[0], ramp('cloud').pixels[1], ramp('cloud').pixels[2], ramp('cloud').pixels[3], ramp('cloud').pixels[4], SNOW.pixels[2]),
};

/**
 * Clouds seen from above: round tufts that grow into one another. Of all tufts over a pixel the
 * highest one shows, lit from the north-west; edges fray in a dither pattern.
 */
export class Tufts {
  readonly pixels: Uint32Array;
  private readonly heights: Float32Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.pixels = new Uint32Array(w * h);
    this.heights = new Float32Array(w * h);
  }

  clear(): void {
    this.pixels.fill(0);
    this.heights.fill(0);
  }

  /** `lift` raises a tuft above its neighbors. */
  add(cx: number, cy: number, r: number, lift: number, inks: Uint32Array): void {
    const { w, h, pixels, heights } = this;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = Math.max(0, Math.floor(cy - r)); y <= y1; y++) {
      const dy = (y - cy) / r;
      for (let x = x0, p = y * w + x0; x <= x1; x++, p++) {
        const dx = (x - cx) / r;
        const d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const grid = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
        if (d > 0.72 && (d - 0.72) / 0.28 > grid) continue;
        const up = Math.sqrt(1 - d);
        const height = up * r + lift;
        if (height <= heights[p]) continue;
        heights[p] = height;
        const step = Math.floor((dx * LIGHT[0] + dy * LIGHT[1] + up * LIGHT[2]) * 4.1 + 0.55 + grid);
        pixels[p] = inks[step < 0 ? 0 : step > 4 ? 4 : step];
      }
    }
  }
}

/** Length of the clouds of a fair day in tiles, small to large. */
export const FAIR_SIZES = [18, 27, 40, 54] as const;
export const FAIR_VARIANTS = 5;

/** A cloud of a fair day, one pixel per tile: a flat heap of tufts, highest in the middle. */
export function shapeFairCloud(size: number, variant: number): PixelImage {
  const long = FAIR_SIZES[size];
  const rng = new Rng(8641 + size * 53 + variant);
  const w = long + 6;
  const h = Math.round(long * 0.56) + 6;
  const tufts = new Tufts(w, h);
  const inks = cloudInks.fair();
  const n = 9 + Math.round(long * 0.62);
  for (let k = 0; k < n; k++) {
    const angle = rng.range(0, Math.PI * 2);
    const out = Math.sqrt(rng.float()) * 0.92;
    const r = (long * 0.085 + 2.1) * (1.35 - out * 0.7) * rng.range(0.8, 1.2);
    const x = w / 2 + Math.cos(angle) * out * (w / 2 - r - 1);
    const y = h / 2 + Math.sin(angle) * out * (h / 2 - r - 1);
    tufts.add(x, y, r, (1 - out) * 2.5, inks);
  }
  return { w, h, pixels: tufts.pixels };
}

/** The soft shadow of a picture: its outline, blurred, in one color. The result is larger by `soft` on each side. */
export function shapeShade({ w, h, pixels }: PixelImage, soft: number, color: number): PixelImage {
  const W = w + soft * 2;
  const H = h + soft * 2;
  let mask = new Float32Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[(y + soft) * W + x + soft] = pixels[y * w + x] === 0 ? 0 : 1;
  const reach = Math.max(1, Math.floor(soft / 2));
  for (let pass = 0; pass < 4; pass++) {
    const next = new Float32Array(W * H);
    const step = pass % 2 === 0 ? 1 : W;
    const side = pass % 2 === 0 ? W : H;
    for (let line = 0; line < (pass % 2 === 0 ? H : W); line++) {
      const start = pass % 2 === 0 ? line * W : line;
      for (let k = 0; k < side; k++) {
        let sum = 0;
        for (let d = -reach; d <= reach; d++) if (k + d >= 0 && k + d < side) sum += mask[start + (k + d) * step];
        next[start + k * step] = sum / (reach * 2 + 1);
      }
    }
    mask = next;
  }
  return { w: W, h: H, pixels: Uint32Array.from(mask, (v) => (v <= 0.004 ? 0 : ((Math.round(v * 255) << 24) | (color & 0xffffff)) >>> 0)) };
}

/** A low bank of fog: long flat veils, dithered from one to the next, thinner towards the edge. */
export function shapeFog(variant: number, grain: number): PixelImage {
  const rng = new Rng(8821 + variant);
  const w = Math.round(rng.range(15, 21) * grain);
  const h = Math.round(rng.range(6.5, 9) * grain);
  const pixels = new Uint32Array(w * h);
  const [shaded, plain, light] = [SNOW.pixels[1], SNOW.pixels[2], SNOW.pixels[3]];
  const veils = Array.from({ length: 5 }, () => ({ x: rng.range(0.3, 0.7), y: rng.range(0.3, 0.72), rx: rng.range(0.2, 0.34), ry: rng.range(0.14, 0.26) }));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let d = 0;
      for (const veil of veils) d += Math.max(0, 1 - ((x / w - veil.x) / veil.rx) ** 2 - ((y / h - veil.y) / veil.ry) ** 2);
      const grid = (BAYER_4[((y & 3) << 2) | (x & 3)] + 0.5) / 16 - 0.5;
      // Fog lies in layers: brightness changes from row to row a little.
      const band = Math.floor(Math.min(1, d * 0.62) * 4 + grid * 0.9 + 0.3 + Math.sin(y * 0.9 + variant) * 0.12);
      if (band <= 0) continue;
      const color = band >= 4 ? light : band >= 2 ? plain : shaded;
      pixels[y * w + x] = ((color & 0xffffff) | (Math.round([0, 0.28, 0.52, 0.74, 0.92][Math.min(4, band)] * 255) << 24)) >>> 0;
    }
  }
  return { w, h, pixels };
}
