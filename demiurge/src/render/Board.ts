import { NP_NEAR } from '../engine/config';
import type { PixelImage } from './ascii';
import type { FrameView } from './Renderer';

/** The picture grows in steps, so that a zoom does not make a new one every frame. */
const STEP = 128;
/** Full strength of a sprite. */
const FULL = 256;

/** A sprite cut into runs of pixels, so that nothing is spent on the empty ones. */
export interface Runs {
  readonly w: number;
  readonly pixels: Int32Array;
  /** Per run: row, first column, end, and 1 when all of its pixels are opaque. */
  readonly runs: Int16Array;
}

export function toRuns({ w, h, pixels }: PixelImage): Runs {
  const runs: number[] = [];
  const kind = (at: number): number => (pixels[at] === 0 ? 0 : pixels[at] >>> 24 === 255 ? 1 : 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const from = x;
      const same = kind(y * w + x);
      while (x < w && kind(y * w + x) === same) x++;
      if (same !== 0) runs.push(y, from, x, same);
    }
  }
  return { w, pixels: new Int32Array(pixels.buffer, pixels.byteOffset, pixels.length), runs: Int16Array.from(runs) };
}

/**
 * One picture of everything that stands in view, at native resolution. Calling the canvas for
 * thousands of small sprites is slow; laying their pixels here and showing the result once is not.
 */
export class Board {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  private image = new ImageData(1, 1);
  private pixels = new Int32Array(this.image.data.buffer);
  private stride = 1;
  /** Native pixel of the world in the upper left corner, and the part in use. */
  private x0 = 0;
  private y0 = 0;
  private w = 0;
  private h = 0;

  /** Starts an empty picture of the view. */
  open(view: FrameView): void {
    const s = view.ppt / NP_NEAR;
    this.x0 = Math.floor(-view.ox / s);
    this.y0 = Math.floor(-view.oy / s);
    this.w = Math.ceil(view.width / s) + 1;
    this.h = Math.ceil(view.height / s) + 1;
    const { canvas } = this;
    const wide = Math.ceil(this.w / STEP) * STEP;
    const high = Math.ceil(this.h / STEP) * STEP;
    if (canvas.width === wide && canvas.height === high) {
      this.pixels.fill(0, 0, this.h * wide);
      return;
    }
    canvas.width = this.stride = wide;
    canvas.height = high;
    this.image = new ImageData(wide, high);
    this.pixels = new Int32Array(this.image.data.buffer);
  }

  /** Lays the upper `rows` rows of a sprite with its corner on a native pixel of the world. */
  lay(sprite: Runs, left: number, top: number, rows: number, alpha: number): void {
    const { pixels, stride } = this;
    const { w, pixels: from, runs } = sprite;
    const px = left - this.x0;
    const py = top - this.y0;
    if (px >= this.w || px + w <= 0 || py >= this.h) return;
    const strength = Math.round(alpha * FULL);
    for (let n = 0; n < runs.length; n += 4) {
      const y = runs[n];
      if (y >= rows || py + y >= this.h) return;
      if (py + y < 0) continue;
      const x0 = Math.max(runs[n + 1], -px);
      const end = y * w + Math.min(runs[n + 2], this.w - px);
      let to = (py + y) * stride + px + x0;
      if (runs[n + 3] === 1 && strength === FULL) for (let k = y * w + x0; k < end; k++, to++) pixels[to] = from[k];
      else for (let k = y * w + x0; k < end; k++, to++) pixels[to] = over(from[k], strength, pixels[to]);
    }
  }

  show(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { x0, y0, w, h } = this;
    const s = view.ppt / NP_NEAR;
    this.ctx.putImageData(this.image, 0, 0, 0, 0, w, h);
    const left = Math.round(view.ox + x0 * s);
    const top = Math.round(view.oy + y0 * s);
    ctx.drawImage(this.canvas, 0, 0, w, h, left, top, Math.round(view.ox + (x0 + w) * s) - left, Math.round(view.oy + (y0 + h) * s) - top);
  }
}

/** Puts a pixel over another one that may be transparent itself. `strength` 0..256 weakens it. */
export function over(pixel: number, strength: number, under: number): number {
  const a = ((pixel >>> 24) * strength) >> 8;
  if (under === 0) return (a << 24) | (pixel & 0xffffff);
  const b = under >>> 24;
  const sum = a + Math.round((b * (255 - a)) / 255);
  if (sum === 0) return 0;
  // 256 = only the new color.
  const share = Math.round((a * 256) / sum);
  // Red and blue in one step, green in another.
  const rb = under & 0xff00ff;
  const g = under & 0x00ff00;
  const mixed = (rb + ((((pixel & 0xff00ff) - rb) * share) >> 8)) & 0xff00ff;
  return (sum << 24) | mixed | ((g + ((((pixel & 0x00ff00) - g) * share) >> 8)) & 0x00ff00);
}
